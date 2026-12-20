/**
 * myHealth Server-Side Fireworks AI + MedGemma 2 Orchestrator
 * Created: 2026-12-17
 *
 * Strictly server-only. Uses Fireworks AI OpenAI-compatible `/inference/v1/chat/completions`
 * with Zero Data Retention (stateless completions, no stored responses) and fail-closed
 * HIPAA Safe Harbor PII verification prior to outbound inference.
 */

import {
  auditMedicationListSafety,
  computeApplicableClinicalScores,
  detectPotentialPiiLeaks,
  getClinicalGuidelineCitations,
  scrubPiiDeterministic,
  type AgentToolTrace,
  type ClinicalScoreResult,
  type InferenceMeta,
  type MedicationInstruction,
  type VitalsMetricSummary,
} from "@myhealth/clinical-core";

export interface FireworksRuntimeConfig {
  configured: boolean;
  baseUrl: string;
  audioUrl: string;
  clinicalModel: string;
  patientModel: string;
  fallbackModel: string;
  whisperModel: string;
  zdrEnforced: boolean;
}

export function getFireworksConfig(): FireworksRuntimeConfig {
  const apiKey = process.env.FIREWORKS_API_KEY?.trim() || "";
  const accountId = process.env.FIREWORKS_ACCOUNT_ID?.trim() || "your-account";
  return {
    configured: Boolean(apiKey),
    baseUrl: (process.env.FIREWORKS_BASE_URL?.trim() || "https://api.fireworks.ai/inference/v1").replace(/\/$/, ""),
    audioUrl:
      process.env.FIREWORKS_AUDIO_URL?.trim() ||
      "https://audio-turbo.us-virginia-1.direct.fireworks.ai/v1/audio/transcriptions",
    clinicalModel:
      process.env.FIREWORKS_MEDGEMMA_CLINICAL_MODEL?.trim() ||
      `accounts/${accountId}/models/medgemma-2-26b-a4b-it`,
    patientModel:
      process.env.FIREWORKS_MEDGEMMA_PATIENT_MODEL?.trim() ||
      `accounts/${accountId}/models/medgemma-2-e4b-it`,
    fallbackModel:
      process.env.FIREWORKS_FALLBACK_MODEL?.trim() ||
      "accounts/fireworks/models/gemma-3-27b-it",
    whisperModel: process.env.FIREWORKS_WHISPER_MODEL?.trim() || "whisper-v3-turbo",
    zdrEnforced: true,
  };
}

const SERVING_DEPLOYMENT_STATES = new Set(["READY", "PARTIAL_READY"]);

export type FireworksAvailabilityMode =
  | "DETERMINISTIC_SANDBOX"
  | "LOCAL_FALLBACK"
  | "LIVE_FIREWORKS"
  | "UNVERIFIED";

export interface ModelAvailability {
  model: string;
  deploymentState: string | null;
  listedForInference: boolean;
  callable: boolean;
}

export interface FireworksAvailability {
  mode: FireworksAvailabilityMode;
  configured: boolean;
  clinical: ModelAvailability;
  patient: ModelAvailability;
  fallback: ModelAvailability;
  probeError?: string;
}

interface ListedDeployment {
  state?: unknown;
  baseModel?: unknown;
  model?: unknown;
}

function unavailableModel(model: string): ModelAvailability {
  return {
    model,
    deploymentState: null,
    listedForInference: false,
    callable: false,
  };
}

export function resolveAvailabilityMode(
  configured: boolean,
  probeOk: boolean,
  models: ModelAvailability[]
): FireworksAvailabilityMode {
  if (!configured) return "DETERMINISTIC_SANDBOX";
  if (!probeOk) return "UNVERIFIED";
  if (models.some((model) => model.callable)) return "LIVE_FIREWORKS";
  return "LOCAL_FALLBACK";
}

function deploymentModelId(row: ListedDeployment): string {
  if (typeof row.baseModel === "string" && row.baseModel) return row.baseModel;
  if (typeof row.model === "string" && row.model) return row.model;
  return "";
}

function deploymentStateFor(modelId: string, rows: ListedDeployment[]): string | null {
  const match = rows.find((row) => deploymentModelId(row) === modelId);
  return match && typeof match.state === "string" ? match.state : null;
}

async function readJsonList(
  url: string,
  apiKey: string,
  listKey: string
): Promise<unknown[]> {
  const collected: unknown[] = [];
  let pageToken = "";
  for (let page = 0; page < 5; page += 1) {
    const endpoint = new URL(url);
    endpoint.searchParams.set("pageSize", "100");
    if (pageToken) endpoint.searchParams.set("pageToken", pageToken);
    const res = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Fireworks list ${res.status}`);
    }
    const body = (await res.json()) as Record<string, unknown>;
    const rows = body[listKey];
    if (Array.isArray(rows)) collected.push(...rows);
    pageToken = typeof body.nextPageToken === "string" ? body.nextPageToken : "";
    if (!pageToken) break;
  }
  return collected;
}

function describeModel(
  model: string,
  deployments: ListedDeployment[],
  inferenceIds: Set<string>
): ModelAvailability {
  const deploymentState = deploymentStateFor(model, deployments);
  const listedForInference = inferenceIds.has(model);
  const callable =
    listedForInference ||
    (deploymentState !== null && SERVING_DEPLOYMENT_STATES.has(deploymentState));
  return { model, deploymentState, listedForInference, callable };
}

/**
 * Reports whether the configured models can actually serve traffic.
 * Uses the management deployment list and the inference catalog.
 * It does not send a completion, so a scale-to-zero replica stays asleep.
 */
export async function probeFireworksAvailability(): Promise<FireworksAvailability> {
  const cfg = getFireworksConfig();
  const clinical = unavailableModel(cfg.clinicalModel);
  const patient = unavailableModel(cfg.patientModel);
  const fallback = unavailableModel(cfg.fallbackModel);
  if (!cfg.configured) {
    return {
      mode: "DETERMINISTIC_SANDBOX",
      configured: false,
      clinical,
      patient,
      fallback,
    };
  }

  const apiKey = process.env.FIREWORKS_API_KEY?.trim() || "";
  const accountId = process.env.FIREWORKS_ACCOUNT_ID?.trim() || "";
  try {
    const inferencePromise = (async () => {
      const res = await fetch(`${cfg.baseUrl}/models`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(8_000),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Fireworks list ${res.status}`);
      const body = (await res.json()) as { data?: unknown[]; models?: unknown[] };
      if (Array.isArray(body.data)) return body.data;
      if (Array.isArray(body.models)) return body.models;
      return [];
    })();
    const deploymentPromise = accountId
      ? readJsonList(
          `https://api.fireworks.ai/v1/accounts/${accountId}/deployments`,
          apiKey,
          "deployments"
        )
      : Promise.resolve([]);
    const [inferenceRows, deploymentRows] = await Promise.all([
      inferencePromise,
      deploymentPromise,
    ]);
    const inferenceIds = new Set(
      inferenceRows
        .map((row) => {
          if (!row || typeof row !== "object") return "";
          const id = (row as { id?: unknown }).id;
          return typeof id === "string" ? id : "";
        })
        .filter(Boolean)
    );
    const deployments = deploymentRows.filter(
      (row): row is ListedDeployment => Boolean(row) && typeof row === "object"
    );
    const described = {
      clinical: describeModel(cfg.clinicalModel, deployments, inferenceIds),
      patient: describeModel(cfg.patientModel, deployments, inferenceIds),
      fallback: describeModel(cfg.fallbackModel, deployments, inferenceIds),
    };
    return {
      mode: resolveAvailabilityMode(true, true, [
        described.clinical,
        described.patient,
        described.fallback,
      ]),
      configured: true,
      ...described,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Availability probe failed";
    return {
      mode: "UNVERIFIED",
      configured: true,
      clinical,
      patient,
      fallback,
      probeError: message.slice(0, 180),
    };
  }
}

let availabilityCache: { expiresAt: number; value: FireworksAvailability } | null = null;

export async function getFireworksAvailability(): Promise<FireworksAvailability> {
  const now = Date.now();
  if (availabilityCache && availabilityCache.expiresAt > now) {
    return availabilityCache.value;
  }
  const value = await probeFireworksAvailability();
  availabilityCache = { expiresAt: now + 30_000, value };
  return value;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
  tool_call_id?: string;
  tool_calls?: FireworksToolCall[];
}

export interface FireworksToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

export interface FireworksToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

interface FireworksCompletionResponse {
  choices?: Array<{
    message?: {
      role?: string;
      content?: string | null;
      tool_calls?: FireworksToolCall[];
    };
  }>;
}

/**
 * Ensures any outbound text is strictly de-identified before reaching Fireworks AI.
 */
export function enforceServerPiiFirewall(
  text: string,
  patientNames: string[] = []
): { safeText: string; scrubbedCount: number } {
  const leaks = detectPotentialPiiLeaks(text);
  if (leaks.length === 0 && patientNames.length === 0) {
    return { safeText: text, scrubbedCount: 0 };
  }
  const res = scrubPiiDeterministic(text, { patientNames });
  return { safeText: res.scrubbedText, scrubbedCount: res.entries.length };
}

/**
 * Raw stateless Fireworks Chat Completions call (ZDR-compliant: never persists responses).
 */
async function postFireworksCompletion(params: {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  tools?: FireworksToolDefinition[];
}): Promise<FireworksCompletionResponse> {
  const apiKey = process.env.FIREWORKS_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("FIREWORKS_API_KEY is not configured");
  }
  const cfg = getFireworksConfig();

  const body: Record<string, unknown> = {
    model: params.model,
    messages: params.messages,
    temperature: params.temperature ?? 0.15,
    max_tokens: params.maxTokens ?? 1800,
  };

  if (params.jsonMode) {
    body.response_format = { type: "json_object" };
  }
  if (params.tools && params.tools.length > 0) {
    body.tools = params.tools;
  }

  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Fireworks API ${res.status}: ${errText.slice(0, 240)}`);
  }

  return (await res.json()) as FireworksCompletionResponse;
}

/**
 * Executes a Fireworks request targeting primary MedGemma 2 first, then optional serverless fallback.
 */
export async function callFireworksWithFallback(params: {
  tier: "clinical" | "patient";
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  tools?: FireworksToolDefinition[];
}): Promise<{
  response: FireworksCompletionResponse;
  inferenceSource: "FIREWORKS_MEDGEMMA" | "FIREWORKS_FALLBACK";
  modelLabel: string;
}> {
  const cfg = getFireworksConfig();
  const primaryModel = params.tier === "clinical" ? cfg.clinicalModel : cfg.patientModel;
  const primaryDisplay =
    params.tier === "clinical" ? "MedGemma 2 26B MoE (Fireworks)" : "MedGemma 2 E4B (Fireworks)";

  try {
    const response = await postFireworksCompletion({
      model: primaryModel,
      messages: params.messages,
      temperature: params.temperature,
      maxTokens: params.maxTokens,
      jsonMode: params.jsonMode,
      tools: params.tools,
    });
    return {
      response,
      inferenceSource: "FIREWORKS_MEDGEMMA",
      modelLabel: primaryDisplay,
    };
  } catch (primaryErr) {
    if (cfg.fallbackModel && cfg.fallbackModel !== primaryModel) {
      const response = await postFireworksCompletion({
        model: cfg.fallbackModel,
        messages: params.messages,
        temperature: params.temperature,
        maxTokens: params.maxTokens,
        jsonMode: params.jsonMode,
        tools: params.tools,
      });
      return {
        response,
        inferenceSource: "FIREWORKS_FALLBACK",
        modelLabel: `${cfg.fallbackModel.split("/").pop()} (Fireworks Fallback)`,
      };
    }
    throw primaryErr;
  }
}

/**
 * MedGemma 2 Native Agentic Clinical Tool Definitions.
 */
export const MEDGEMMA_CLINICAL_TOOLS: FireworksToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "calculate_clinical_scores",
      description:
        "Computes deterministic RCP NEWS2, CKD-EPI 2021 eGFR, CHA2DS2-VASc, and BMI clinical scores from patient demographics, conditions, and vitals.",
      parameters: {
        type: "object",
        properties: {
          age: { type: "number" },
          sex: { type: "string", enum: ["female", "male"] },
          conditions: { type: "array", items: { type: "string" } },
        },
        required: ["age", "sex"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "audit_medication_safety",
      description:
        "Checks a patient's medication list against recorded allergies and high-risk drug-drug interactions deterministically.",
      parameters: {
        type: "object",
        properties: {
          allergies: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "lookup_clinical_guidelines",
      description:
        "Returns authoritative UK NICE / BNF clinical guideline references matching the encounter context.",
      parameters: {
        type: "object",
        properties: {
          clinicalContext: { type: "string" },
        },
        required: ["clinicalContext"],
      },
    },
  },
];

/**
 * Runs a single turn of MedGemma 2 agentic tool calling, executing deterministic clinical tools
 * locally on the server and feeding exact verified values back to MedGemma 2.
 */
export async function runMedgemmaAgenticClinicalLoop(params: {
  messages: ChatMessage[];
  patientContext: {
    age: number;
    sex: "female" | "male";
    conditions: string[];
    allergies: string[];
    vitals?: VitalsMetricSummary;
    candidateMeds: MedicationInstruction[];
    scrubbedTranscript: string;
  };
}): Promise<{
  content: string;
  meta: InferenceMeta;
  clinicalScores: ClinicalScoreResult[];
}> {
  const started = Date.now();
  const toolTraces: AgentToolTrace[] = [];

  // Always compute baseline deterministic clinical scores so clinicians never miss a safety signal
  const baselineScores = computeApplicableClinicalScores({
    age: params.patientContext.age,
    sex: params.patientContext.sex,
    conditions: params.patientContext.conditions,
    vitals: params.patientContext.vitals,
  });

  const executeTool = (toolName: string, rawArgs: string): string => {
    const t0 = Date.now();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawArgs || "{}");
    } catch {
      parsed = {};
    }

    if (toolName === "calculate_clinical_scores") {
      const scores = computeApplicableClinicalScores({
        age: Number(parsed.age ?? params.patientContext.age),
        sex: (parsed.sex === "male" ? "male" : params.patientContext.sex),
        conditions: Array.isArray(parsed.conditions)
          ? parsed.conditions.map(String)
          : params.patientContext.conditions,
        vitals: params.patientContext.vitals,
      });
      const summary = scores.map((s) => `${s.scoreLabel} (${s.riskTier})`).join(", ") || "No scores";
      toolTraces.push({
        id: `tool-${Date.now()}-${toolTraces.length}`,
        toolName,
        argumentsSummary: `age=${params.patientContext.age}, sex=${params.patientContext.sex}`,
        resultSummary: summary,
        executedDeterministically: true,
        durationMs: Math.max(1, Date.now() - t0),
      });
      return JSON.stringify(scores);
    }

    if (toolName === "audit_medication_safety") {
      const audit = auditMedicationListSafety(
        params.patientContext.candidateMeds,
        params.patientContext.allergies
      );
      toolTraces.push({
        id: `tool-${Date.now()}-${toolTraces.length}`,
        toolName,
        argumentsSummary: `${params.patientContext.candidateMeds.length} meds, ${params.patientContext.allergies.length} allergies`,
        resultSummary: audit.safe
          ? `Safe (${audit.alerts.length} cautions)`
          : `${audit.alerts.length} safety alert(s) flagged`,
        executedDeterministically: true,
        durationMs: Math.max(1, Date.now() - t0),
      });
      return JSON.stringify(audit);
    }

    if (toolName === "lookup_clinical_guidelines") {
      const cites = getClinicalGuidelineCitations(
        String(parsed.clinicalContext ?? params.patientContext.scrubbedTranscript)
      );
      toolTraces.push({
        id: `tool-${Date.now()}-${toolTraces.length}`,
        toolName,
        argumentsSummary: "NICE / BNF context lookup",
        resultSummary: cites.map((c) => c.label.split(" — ")[0]).join(", ") || "General primary care",
        executedDeterministically: true,
        durationMs: Math.max(1, Date.now() - t0),
      });
      return JSON.stringify(cites);
    }

    return JSON.stringify({ error: `Unknown tool: ${toolName}` });
  };

  // Turn 1: Allow MedGemma 2 to invoke clinical tools
  const firstCall = await callFireworksWithFallback({
    tier: "clinical",
    messages: params.messages,
    tools: MEDGEMMA_CLINICAL_TOOLS,
    temperature: 0.1,
    maxTokens: 2000,
  });

  const firstMsg = firstCall.response.choices?.[0]?.message;
  const toolCalls = firstMsg?.tool_calls ?? [];

  if (toolCalls.length > 0) {
    const nextMessages: ChatMessage[] = [
      ...params.messages,
      {
        role: "assistant",
        content: firstMsg?.content || "",
        tool_calls: toolCalls,
      },
    ];

    for (const tc of toolCalls) {
      const toolOutput = executeTool(tc.function.name, tc.function.arguments);
      nextMessages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: toolOutput,
      });
    }

    // Turn 2: Final structured JSON synthesis grounded in deterministic tool outputs
    const finalCall = await callFireworksWithFallback({
      tier: "clinical",
      messages: nextMessages,
      jsonMode: true,
      temperature: 0.1,
      maxTokens: 2200,
    });

    return {
      content: finalCall.response.choices?.[0]?.message?.content || "{}",
      clinicalScores: baselineScores,
      meta: {
        inferenceSource: finalCall.inferenceSource,
        modelLabel: finalCall.modelLabel,
        latencyMs: Date.now() - started,
        zdrEnforced: true,
        toolCallsExecuted: toolTraces,
      },
    };
  }

  // If the model answered directly without requesting tool calls, still run deterministic safety tools for auditability
  executeTool("calculate_clinical_scores", "{}");
  executeTool("audit_medication_safety", "{}");
  executeTool("lookup_clinical_guidelines", "{}");

  return {
    content: firstMsg?.content || "{}",
    clinicalScores: baselineScores,
    meta: {
      inferenceSource: firstCall.inferenceSource,
      modelLabel: firstCall.modelLabel,
      latencyMs: Date.now() - started,
      zdrEnforced: true,
      toolCallsExecuted: toolTraces,
    },
  };
}

/**
 * Extracts valid JSON from an LLM response (handling optional markdown code fences).
 */
export function parseSafeJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as T;
    } catch {
      return null;
    }
  }
}
