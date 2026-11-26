#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PYTHONPATH="$ROOT_DIR"
export HARDHAT_DISABLE_TELEMETRY_PROMPT=true

echo "1. Ensuring backend & frontend .env defaults exist..."
[[ -f "$ROOT_DIR/.env" ]] || cp "$ROOT_DIR/.env.example" "$ROOT_DIR/.env"
[[ -f "$ROOT_DIR/backend/.env" ]] || cp "$ROOT_DIR/backend/.env.example" "$ROOT_DIR/backend/.env"
[[ -f "$ROOT_DIR/frontend/.env" ]] || cp "$ROOT_DIR/frontend/.env.example" "$ROOT_DIR/frontend/.env"

echo "2. Initializing SQLite schema..."
"$ROOT_DIR/.venv/bin/python" -m backend.app.cli init-db

echo "3. Starting Hardhat local Ethereum node on 127.0.0.1:8545..."
(cd "$ROOT_DIR/blockchain" && npx hardhat node --hostname 127.0.0.1 --port 8545 > /tmp/phishguard_hardhat.log 2>&1) &
HARDHAT_PID=$!

cleanup() {
  echo ""
  echo "Shutting down PhishGuard local services..."
  kill "${BACKEND_PID:-}" >/dev/null 2>&1 || true
  kill "$HARDHAT_PID" >/dev/null 2>&1 || true
}
trap cleanup EXIT

for _ in $(seq 1 30); do
  if curl -s -X POST -H "Content-Type: application/json" \
    --data '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' \
    http://127.0.0.1:8545 >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

echo "4. Deploying PhishGuardRegistry.sol to Hardhat localhost..."
(cd "$ROOT_DIR/blockchain" && npx hardhat run scripts/deploy.ts --network localhost)

echo "5. Starting FastAPI backend on http://127.0.0.1:8000..."
"$ROOT_DIR/.venv/bin/uvicorn" backend.app.main:app --host 127.0.0.1 --port 8000 > /tmp/phishguard_backend.log 2>&1 &
BACKEND_PID=$!

for _ in $(seq 1 30); do
  if curl -sf http://127.0.0.1:8000/api/health >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

echo "6. Starting Vite React frontend on http://localhost:5173..."
cd "$ROOT_DIR/frontend"
npm run dev -- --port 5173
