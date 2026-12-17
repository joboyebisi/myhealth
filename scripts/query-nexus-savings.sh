#!/usr/bin/env bash
# myHealth — Query Fireworks Nexus Usage & Estimated Savings (macOS / Linux)
# Created: 2026-12-17
set -euo pipefail

START_YEAR="${1:-2026}"
START_MONTH="${2:-12}"
START_DAY="${3:-17}"
END_YEAR="${4:-2026}"
END_MONTH="${5:-12}"
END_DAY="${6:-18}"
GROUP_BY="${7:-MODEL}"
SCOPE="${8:-SELF}"

case "$SCOPE:$GROUP_BY" in
  SELF:DAY|ACCOUNT:DAY) GROUPING='"timeDimension": "DAY"' ;;
  SELF:MODEL|ACCOUNT:MODEL|ACCOUNT:USER) GROUPING="\"groupBy\": [\"$GROUP_BY\"]" ;;
  *) echo "Error: use MODEL or DAY with SELF, or MODEL, DAY, or USER with ACCOUNT." >&2; exit 1 ;;
esac

if [[ -z "${FIREWORKS_NEXUS_ACCOUNT_ID:-}" || -z "${FIREWORKS_NEXUS_API_KEY:-}" ]]; then
  echo "Error: Export FIREWORKS_NEXUS_ACCOUNT_ID and FIREWORKS_NEXUS_API_KEY before running." >&2
  exit 1
fi

curl --fail-with-body -sS -X POST "https://api.fireworks.ai/v1/accounts/${FIREWORKS_NEXUS_ACCOUNT_ID}/usageSavings:query" \
  -H "Authorization: Bearer ${FIREWORKS_NEXUS_API_KEY}" \
  -H "Content-Type: application/json" \
  -d "{
    \"startDate\": {\"year\": ${START_YEAR}, \"month\": ${START_MONTH}, \"day\": ${START_DAY}},
    \"endDate\": {\"year\": ${END_YEAR}, \"month\": ${END_MONTH}, \"day\": ${END_DAY}},
    \"scope\": \"${SCOPE}\",
    ${GROUPING}
  }"
