#!/usr/bin/env bash
# Run the private local workspace from a clean checkout. No supplier or cloud calls.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
if [[ ! -x backend/.venv/bin/python ]]; then
  if command -v uv >/dev/null; then
    uv venv --python 3.12 backend/.venv
  else
    python3 -m venv backend/.venv
  fi
fi
if command -v uv >/dev/null; then
  uv pip install --python backend/.venv/bin/python -r backend/requirements.txt
else
  backend/.venv/bin/python -m pip install -r backend/requirements.txt
fi
if [[ ! -d frontend/node_modules/world-atlas || ! -d frontend/node_modules/topojson-client ]]; then npm ci --prefix frontend; fi
if [[ "$(uname -s)" == Darwin ]] && command -v swiftc >/dev/null && [[ backend/core/LocalOCR.swift -nt backend/data/vision ]]; then
  mkdir -p backend/data
  swiftc backend/core/LocalOCR.swift -o backend/data/vision || echo "Vision unavailable. Scans will be flagged for review."
fi
if [[ "$(uname -s)" == Darwin ]] && command -v swiftc >/dev/null && [[ backend/core/Walter.swift -nt backend/data/walter-intake ]]; then
  mkdir -p backend/data
  swiftc -parse-as-library backend/core/Walter.swift -o backend/data/walter-intake || echo "On-device model unavailable. Using local matching."
fi
export MOCK_MODE=true CHASER_SEND=false REPLAY_DB_PATH="" DB_PATH=backend/data/workspace.db
backend/.venv/bin/python -m backend.app.studio &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
until curl -sf http://127.0.0.1:8017/api/health >/dev/null; do
  kill -0 "$server" || exit 1
  sleep 1
done
npm --prefix frontend run dev
