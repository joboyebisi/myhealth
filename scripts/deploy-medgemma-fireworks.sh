#!/usr/bin/env bash
# myHealth — Deploy MedGemma 2 to Fireworks AI (macOS / Linux)
# Created: 2026-12-17
set -euo pipefail

VARIANT="${1:-26b}"

if [[ -z "${FIREWORKS_ACCOUNT_ID:-}" ]]; then
  echo "Error: Please export FIREWORKS_ACCOUNT_ID before running." >&2
  exit 1
fi

if [[ "$VARIANT" == "26b" ]]; then
  HF_REPO="google/medgemma-2-26B-A4B-it"
  MODEL_SLUG="medgemma-2-26b-a4b-it"
  ACCELERATOR="NVIDIA_H100_80GB"
elif [[ "$VARIANT" == "e4b" ]]; then
  HF_REPO="google/medgemma-2-E4B-it"
  MODEL_SLUG="medgemma-2-e4b-it"
  ACCELERATOR="NVIDIA_A100_80GB"
else
  echo "Usage: $0 [26b|e4b]" >&2
  exit 1
fi

LOCAL_DIR="./weights/${MODEL_SLUG}"
MODEL_ID="accounts/${FIREWORKS_ACCOUNT_ID}/models/${MODEL_SLUG}"

echo "1/3 Downloading ${HF_REPO} from Hugging Face..."
huggingface-cli download "${HF_REPO}" --local-dir "${LOCAL_DIR}"

echo "2/3 Uploading & registering ${MODEL_ID} on Fireworks AI..."
firectl model create "${MODEL_ID}" "${LOCAL_DIR}" \
  --hugging-face-url "https://huggingface.co/${HF_REPO}"

echo "3/3 Creating HIPAA/ZDR scale-to-zero on-demand deployment..."
firectl deployment create "${MODEL_ID}" \
  --accelerator-type "${ACCELERATOR}" \
  --accelerator-count 1 \
  --min-replica-count 0 \
  --max-replica-count 2 \
  --scale-down-window 15m

echo "Done! Add ${MODEL_ID} to apps/web/.env.local"
