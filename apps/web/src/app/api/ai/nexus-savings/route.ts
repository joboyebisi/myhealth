import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

function canReadSavings(request: Request) {
  const token = process.env.NEXUS_SAVINGS_ACCESS_TOKEN?.trim();
  if (!token) return false;

  const expected = Buffer.from(`Bearer ${token}`);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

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
  if (!canReadSavings(request)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const startDate = parseIsoDate(searchParams.get("start"), { year: 2026, month: 12, day: 17 });
  const endDate = parseIsoDate(searchParams.get("end"), { year: 2026, month: 12, day: 18 });
  const groupParam = (searchParams.get("groupBy") || "MODEL").toUpperCase();
  const scope = searchParams.get("scope")?.toUpperCase() ?? "SELF";
  if (scope !== "SELF" && scope !== "ACCOUNT") {
    return NextResponse.json({ error: "scope must be SELF or ACCOUNT" }, { status: 400 });
  }
  if (scope === "SELF" && groupParam === "USER") {
    return NextResponse.json({ error: "USER grouping requires ACCOUNT scope" }, { status: 400 });
  }

  const grouping = groupParam === "DAY"
    ? { timeDimension: "DAY" }
    : { groupBy: [groupParam === "USER" ? "USER" : "MODEL"] };
  const query = { startDate, endDate, scope, ...grouping };

  const apiKey = process.env.FIREWORKS_NEXUS_API_KEY?.trim();
  const accountId = process.env.FIREWORKS_NEXUS_ACCOUNT_ID?.trim();

  if (!apiKey || !accountId) {
    return NextResponse.json({
      configured: false,
      endpoint: "https://api.fireworks.ai/v1/accounts/{ACCOUNT_ID}/usageSavings:query",
      query,
      message:
        "Set FIREWORKS_NEXUS_API_KEY and FIREWORKS_NEXUS_ACCOUNT_ID to query Nexus usage and estimated savings.",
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
        body: JSON.stringify(query),
        signal: AbortSignal.timeout(15_000),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        {
          configured: true,
          error: `Fireworks usageSavings API returned ${res.status}`,
        },
        { status: 502 }
      );
    }

    const data = await res.json();
    return NextResponse.json(
      { configured: true, query, data },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to query Fireworks Nexus savings" },
      { status: 502 }
    );
  }
}
