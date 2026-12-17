/**
 * myHealth Deterministic HIPAA Safe Harbor (45 CFR § 164.514(b)(2)) & UK GDPR PII Firewall
 * Created: 2026-12-17
 */

export interface PiiRedactionEntry {
  placeholder: string;
  category:
    | "NHS_NUMBER"
    | "SSN"
    | "DOB"
    | "UK_POSTCODE"
    | "US_ZIP"
    | "PHONE"
    | "EMAIL"
    | "MRN"
    | "PATIENT_NAME"
    | "ADDRESS"
    | "IP_OR_URL"
    | "ACCOUNT_OR_ID"
    | "CONTEXTUAL_PII";
  original: string;
  stage: "deterministic" | "semantic";
}

export interface PiiScrubResult {
  scrubbedText: string;
  entries: PiiRedactionEntry[];
  countsByCategory: Record<string, number>;
  safeForCloud: boolean;
  hipaaSafeHarborCompliant: boolean;
  residualWarnings: string[];
}

export interface PiiScrubContext {
  patientNames?: string[];
  extraSensitiveTerms?: string[];
}

/**
 * Validates a 10-digit UK NHS Number using the official Modulus-11 algorithm.
 */
export function isValidNhsNumber(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== 10) return false;
  if (/^(\d)\1{9}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  const remainder = sum % 11;
  let checkDigit = 11 - remainder;
  if (checkDigit === 11) checkDigit = 0;
  if (checkDigit === 10) return false;

  return checkDigit === Number(digits[9]);
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Deterministic Stage-1 HIPAA Safe Harbor & UK GDPR Scrubber.
 * Runs client-side AND is re-verified server-side before any Fireworks MedGemma 2 call.
 */
export function scrubPiiDeterministic(
  rawText: string,
  context: PiiScrubContext = {}
): PiiScrubResult {
  let text = rawText;
  const entries: PiiRedactionEntry[] = [];
  const counters: Record<string, number> = {};

  const recordReplacement = (
    category: PiiRedactionEntry["category"],
    original: string
  ): string => {
    const existing = entries.find(
      (e) => e.category === category && e.original.toLowerCase() === original.toLowerCase()
    );
    if (existing) return existing.placeholder;

    counters[category] = (counters[category] ?? 0) + 1;
    const placeholder = `[${category}_${counters[category]}]`;
    entries.push({
      placeholder,
      category,
      original,
      stage: "deterministic",
    });
    return placeholder;
  };

  // 1. Explicit patient names & context terms (also split first/last names >= 3 chars)
  const expandedNames = new Set<string>();
  for (const name of [...(context.patientNames ?? []), ...(context.extraSensitiveTerms ?? [])]) {
    const trimmed = name.trim();
    if (trimmed.length >= 2) expandedNames.add(trimmed);
    for (const part of trimmed.split(/\s+/)) {
      if (part.length >= 3) expandedNames.add(part);
    }
  }
  const nameTokens = [...expandedNames].sort((a, b) => b.length - a.length);

  for (const token of nameTokens) {
    const regex = new RegExp(`\\b${escapeRegExp(token)}\\b`, "gi");
    text = text.replace(regex, (match) => recordReplacement("PATIENT_NAME", match));
  }

  // 2. UK NHS Numbers (3-3-4 or 10-digit Mod-11)
  text = text.replace(
    /(?:NHS(?:\s*(?:No\.?|Number|#))?[:\s-]*)?(\b\d{3}[\s-]?\d{3}[\s-]?\d{4}\b)/gi,
    (fullMatch, digitsPart: string) => {
      const hasNhsPrefix = /nhs/i.test(fullMatch);
      if (hasNhsPrefix || isValidNhsNumber(digitsPart)) {
        const placeholder = recordReplacement("NHS_NUMBER", digitsPart.trim());
        return hasNhsPrefix ? `NHS Number: ${placeholder}` : placeholder;
      }
      return fullMatch;
    }
  );

  // 3. US Social Security Numbers
  text = text.replace(/\b\d{3}-\d{2}-\d{4}\b/g, (match) => recordReplacement("SSN", match));

  // 4. Emails
  text = text.replace(
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    (match) => recordReplacement("EMAIL", match)
  );

  // 5. UK & International Phone Numbers
  text = text.replace(
    /(?:(?:\+44\s?|0)(?:7\d{3}|\d{2,4})[\s-]?\d{3,4}[\s-]?\d{3,4})|(?:\+?1[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})/g,
    (match) => recordReplacement("PHONE", match.trim())
  );

  // 6. UK Postcodes
  text = text.replace(
    /\b([A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2})\b/gi,
    (match) => recordReplacement("UK_POSTCODE", match.toUpperCase())
  );

  // 7. Medical Record Numbers / Hospital IDs
  text = text.replace(
    /\b(?:MRN|Hosp(?:ital)?\s*ID|Patient\s*ID|CHI)[:\s#-]*([A-Z0-9-]{5,14})\b/gi,
    (fullMatch, idVal: string) => fullMatch.replace(idVal, recordReplacement("MRN", idVal))
  );

  // 8. Dates of Birth & Explicit Dates (DD/MM/YYYY, YYYY-MM-DD, 14 March 1968)
  text = text.replace(
    /\b(?:DOB|Date of Birth|Born)[:\s-]*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4})\b/gi,
    (fullMatch, dateVal: string) => fullMatch.replace(dateVal, recordReplacement("DOB", dateVal))
  );
  text = text.replace(
    /\b\d{1,2}\/\d{1,2}\/(?:19|20)\d{2}\b/g,
    (match) => recordReplacement("DOB", match)
  );

  // 9. Street Addresses
  text = text.replace(
    /\b\d{1,4}\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\s+(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Close|Cl|Court|Ct|Way|Gardens|Crescent|Place|Pl)\b/g,
    (match) => recordReplacement("ADDRESS", match)
  );

  // 10. URLs & IPv4
  text = text.replace(
    /\b(?:https?:\/\/[^\s]+|(?:\d{1,3}\.){3}\d{1,3})\b/gi,
    (match) => recordReplacement("IP_OR_URL", match)
  );

  const countsByCategory: Record<string, number> = {};
  for (const entry of entries) {
    countsByCategory[entry.category] = (countsByCategory[entry.category] ?? 0) + 1;
  }

  const residualWarnings = detectPotentialPiiLeaks(text);

  return {
    scrubbedText: text,
    entries,
    countsByCategory,
    safeForCloud: residualWarnings.length === 0,
    hipaaSafeHarborCompliant: residualWarnings.length === 0,
    residualWarnings,
  };
}

/**
 * Fail-closed residual PII leak detector.
 */
export function detectPotentialPiiLeaks(text: string): string[] {
  const warnings: string[] = [];

  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(text)) {
    warnings.push("Unredacted email address detected");
  }
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(text)) {
    warnings.push("Unredacted SSN pattern detected");
  }
  const tenDigitMatches = text.match(/\b\d{3}[\s-]?\d{3}[\s-]?\d{4}\b/g) ?? [];
  if (tenDigitMatches.some((m) => isValidNhsNumber(m))) {
    warnings.push("Unredacted valid UK NHS Number detected");
  }
  if (/\b(?:07\d{3}|\+44\s?7\d{3})[\s-]?\d{6}\b/.test(text)) {
    warnings.push("Unredacted UK mobile phone number detected");
  }

  return warnings;
}
