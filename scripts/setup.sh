#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PYTHONPATH="$ROOT_DIR"
export HARDHAT_DISABLE_TELEMETRY_PROMPT=true

echo "=== PhishGuard Complete Environment Setup ==="

for cmd in python3 node npm; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Error: Required command '$cmd' not found in PATH." >&2
    exit 1
  fi
done

cd "$ROOT_DIR"
[[ -f .env ]] || cp .env.example .env
[[ -f backend/.env ]] || cp backend/.env.example backend/.env
[[ -f frontend/.env ]] || cp frontend/.env.example frontend/.env

echo "1. Setting up Python virtual environment (.venv)..."
if [[ ! -d .venv ]]; then
  if command -v uv >/dev/null 2>&1; then
    uv venv .venv --python 3.12 || uv venv .venv
  else
    python3 -m venv .venv
  fi
fi

if command -v uv >/dev/null 2>&1; then
  uv pip install --python .venv/bin/python -r backend/requirements.txt
else
  .venv/bin/python -m pip install --upgrade pip
  .venv/bin/pip install -r backend/requirements.txt
fi

echo "2. Initializing SQLite database tables..."
.venv/bin/python -m backend.app.cli init-db

if [[ ! -f ml/models/active_model.joblib || ! -f ml/metrics.json ]]; then
  echo "3. Training Machine Learning models on UCI PhiUSIIL dataset..."
  .venv/bin/python -m ml.train
  .venv/bin/python -m ml.evaluate
else
  echo "3. Pre-trained ML artifacts found in ml/models/ (run '.venv/bin/python -m ml.train' to retrain)."
fi

echo "4. Installing Hardhat smart contract dependencies & compiling Solidity..."
(cd "$ROOT_DIR/blockchain" && npm install && npx hardhat compile)

echo "5. Installing frontend React + Vite dependencies..."
(cd "$ROOT_DIR/frontend" && npm install)

echo "=== Setup complete! ==="
echo "Optional: Create an administrator account:"
echo "  PYTHONPATH=. .venv/bin/python -m backend.app.cli create-admin --email admin@phishguard.local --name 'Security Admin'"
echo "Start the full local stack:"
echo "  ./scripts/start_local.sh"
