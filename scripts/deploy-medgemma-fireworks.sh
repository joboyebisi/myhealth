#!/usr/bin/env bash
# myHealth — Deploy MedGemma 2 to Fireworks AI (macOS / Linux / Git Bash)
# Created: 2026-12-17
# GPU billing starts when a replica reaches PARTIAL_READY, including while a
# scale-to-zero deployment is awake. Pass --deploy only after that spend is accepted.
set -euo pipefail

VARIANT="${1:-26b}"
if [[ $# -gt 0 ]]; then
  shift
fi

SKIP_DOWNLOAD=0
SKIP_UPLOAD=0
VALIDATE_ONLY=0
DEPLOY=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-download) SKIP_DOWNLOAD=1 ;;
    --skip-upload) SKIP_UPLOAD=1 ;;
    --validate-only) VALIDATE_ONLY=1 ;;
    --deploy) DEPLOY=1 ;;
    *)
      echo "Unknown argument: $1" >&2
      echo "Usage: $0 [26b|e4b] [--skip-download] [--skip-upload] [--validate-only|--deploy]" >&2
      exit 1
      ;;
  esac
  shift
done

if [[ "$VALIDATE_ONLY" -eq 1 && "$DEPLOY" -eq 1 ]]; then
  echo "Pass either --validate-only or --deploy, not both." >&2
  exit 1
fi

if [[ -z "${FIREWORKS_ACCOUNT_ID:-}" ]]; then
  echo "Set FIREWORKS_ACCOUNT_ID before running." >&2
  exit 1
fi

if [[ "$SKIP_DOWNLOAD" -eq 0 && -z "${HF_TOKEN:-}" ]]; then
  echo "Set HF_TOKEN before downloading. Accept the HAI-DEF license on both Hugging Face repos first." >&2
  exit 1
fi

if [[ ( "$SKIP_UPLOAD" -eq 0 || "$VALIDATE_ONLY" -eq 1 || "$DEPLOY" -eq 1 ) && -z "${FIREWORKS_API_KEY:-}" ]]; then
  echo "Set FIREWORKS_API_KEY before uploading or deploying." >&2
  exit 1
fi

case "$VARIANT" in
  26b)
    HF_REPO="google/medgemma-2-26B-A4B-it"
    MODEL_SLUG="medgemma-2-26b-a4b-it"
    ACCELERATOR="NVIDIA_H100_80GB"
    DISPLAY_NAME="MedGemma 2 26B A4B IT"
    ;;
  e4b)
    HF_REPO="google/medgemma-2-E4B-it"
    MODEL_SLUG="medgemma-2-e4b-it"
    ACCELERATOR="NVIDIA_A100_80GB"
    DISPLAY_NAME="MedGemma 2 E4B IT"
    ;;
  *)
    echo "Usage: $0 [26b|e4b] [--skip-download] [--skip-upload] [--validate-only|--deploy]" >&2
    exit 1
    ;;
esac

LOCAL_DIR="./weights/${MODEL_SLUG}"
MODEL_ID="accounts/${FIREWORKS_ACCOUNT_ID}/models/${MODEL_SLUG}"

if [[ -x "./tools/firectl" ]]; then
  FIRECTL=(./tools/firectl)
elif [[ -x "./tools/firectl.exe" ]]; then
  FIRECTL=(./tools/firectl.exe)
elif command -v firectl >/dev/null 2>&1; then
  FIRECTL=(firectl)
else
  echo "firectl was not found at ./tools/firectl or on PATH." >&2
  exit 1
fi

run_firectl() {
  "${FIRECTL[@]}" --api-key "${FIREWORKS_API_KEY}" -a "${FIREWORKS_ACCOUNT_ID}" "$@"
}

if [[ "$SKIP_DOWNLOAD" -eq 0 ]]; then
  echo "1/3 Downloading ${HF_REPO} into ${LOCAL_DIR}"
  mkdir -p "${LOCAL_DIR}"
  HF_REPO="${HF_REPO}" LOCAL_DIR="${LOCAL_DIR}" node --input-type=module -e '
    const repo = process.env.HF_REPO;
    const dest = process.env.LOCAL_DIR;
    const token = process.env.HF_TOKEN;
    const tree = await fetch(`https://huggingface.co/api/models/${repo}/tree/main`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!tree.ok) {
      console.error(`Hugging Face tree request failed (${tree.status})`);
      process.exit(1);
    }
    const files = await tree.json();
    for (const item of files) {
      if (!item.path || item.type === "directory") continue;
      const out = `${dest}/${item.path}`.replaceAll("\\", "/");
      process.stdout.write(`${item.path}\t${item.size ?? 0}\t${out}\n`);
    }
  ' | while IFS=$'\t' read -r name expected out; do
    if [[ -f "$out" && "$expected" != "0" && "$(wc -c < "$out" | tr -d " ")" == "$expected" ]]; then
      echo "  skip ${name} (${expected} bytes)"
      continue
    fi
    mkdir -p "$(dirname "$out")"
    echo "  get ${name}"
    resume=()
    if [[ -f "$out" ]]; then
      resume=(-C -)
    fi
    curl -L --fail --retry 8 --retry-delay 3 --retry-all-errors -sS "${resume[@]}" \
      -H "Authorization: Bearer ${HF_TOKEN}" \
      -o "$out" \
      "https://huggingface.co/${HF_REPO}/resolve/main/${name}"
    if [[ "$expected" != "0" ]]; then
      actual="$(wc -c < "$out" | tr -d " ")"
      if [[ "$actual" != "$expected" ]]; then
        echo "Size mismatch for ${name} (got ${actual}, expected ${expected})" >&2
        exit 1
      fi
    fi
  done
fi

if [[ ! -d "$LOCAL_DIR" ]]; then
  echo "Weights directory is missing: ${LOCAL_DIR}" >&2
  exit 1
fi

find "$LOCAL_DIR" -type f -name '*.log' -exec mv {} "$(dirname "$LOCAL_DIR")/" \;

if [[ "$SKIP_UPLOAD" -eq 0 ]]; then
  echo "2/3 Uploading ${MODEL_ID}"
  run_firectl model create "${MODEL_SLUG}" "${LOCAL_DIR}" \
    --hugging-face-url "https://huggingface.co/${HF_REPO}" \
    --display-name "${DISPLAY_NAME}" \
    --supports-image-input \
    --supports-tools
fi

DEPLOY_FLAGS=(
  deployment create "${MODEL_ID}"
  --accelerator-type "${ACCELERATOR}"
  --accelerator-count 1
  --min-replica-count 0
  --max-replica-count 2
  --scale-down-window 15m
  --scale-to-zero-window 1h
)

if [[ "$VALIDATE_ONLY" -eq 1 ]]; then
  echo "3/3 Validating deployment shape (no GPU will be created)"
  run_firectl "${DEPLOY_FLAGS[@]}" --validate-only
  echo "Validation finished. Re-run with --deploy to create the deployment."
  exit 0
fi

if [[ "$DEPLOY" -eq 0 ]]; then
  echo "Weights are registered. Re-run with --deploy to create the GPU deployment (${ACCELERATOR}, min 0 / max 2). That starts billing once a replica wakes."
  exit 0
fi

echo "3/3 Creating scale-to-zero deployment on ${ACCELERATOR}"
run_firectl "${DEPLOY_FLAGS[@]}" --wait
echo "Done. App model id: ${MODEL_ID}"
