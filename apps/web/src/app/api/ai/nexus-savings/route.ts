import { NextResponse } from "next/server";

function parseIsoDate(raw: string | null, fallback: { year: number; month: number; day: number }) {
  if (!raw) return fallback;
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return fallback;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/**
 * Server-side proxy for Fireworks Nexus Usage & Estimated Savings API
 * (`POST https://api.fireworks.ai/v1/accounts/$ACCOUNT_ID/usageSavings:query`).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const startDate = parseIsoDate(searchParams.get("start"), { year: 2026, month: 12, day: 17 });
  const endDate = parseIsoDate(searchParams.get("end"), { year: 2026, month: 12, day: 18 });
  const groupParam = (searchParams.get("groupBy") || "MODEL").toUpperCase();
  const groupBy = ["MODEL", "DAY", "USER"].includes(groupParam) ? [groupParam] : ["MODEL"];

  const apiKey = process.env.FIREWORKS_API_KEY?.trim();
  const accountId = process.env.FIREWORKS_ACCOUNT_ID?.trim();

  if (!apiKey || !accountId) {
    return NextResponse.json({
      configured: false,
      endpoint: "https://api.fireworks.ai/v1/accounts/{ACCOUNT_ID}/usageSavings:query",
      query: { startDate, endDate, groupBy },
      message:
        "Set FIREWORKS_API_KEY and FIREWORKS_ACCOUNT_ID in apps/web/.env.local to pull live Fireworks Nexus usage and estimated savings.",
    });
  }

  try {
    const res = await fetch(
      `https://api.fireworks.ai/v1/accounts/${encodeURIComponent(accountId)}/usageSavings:query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ startDate, endDate, groupBy }),
        signal: AbortSignal.timeout(15_000),
      }
    );

    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      return NextResponse.json(
        {
          configured: true,
          error: `Fireworks usageSavings API returned ${res.status}`,
          detail: detail.slice(0, 240),
        },
        { status: 502 }
      );
    }

    const data = await res.json();
    return NextResponse.json({
      configured: true,
      query: { startDate, endDate, groupBy },
      data,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to query Fireworks Nexus savings" },
      { status: 500 }
    );
  }
}
