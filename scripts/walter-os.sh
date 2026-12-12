#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
case "${OSTYPE:-}" in
  msys*|cygwin*) python_command=(py -3.12); backend_python=backend/.venv/Scripts/python.exe ;;
  *) python_command=(python3); backend_python=backend/.venv/bin/python ;;
esac

if [ ! -f walter/node_modules/.bin/vite ]; then npm ci --prefix walter; fi
npm run build --prefix walter

if ! curl --max-time 2 -fs http://127.0.0.1:8017/api/health >/dev/null; then
  if [ ! -x "$backend_python" ]; then "${python_command[@]}" -m venv backend/.venv; fi
  if ! "$backend_python" -c 'from backend.app.studio import app' >/dev/null 2>&1; then
    "$backend_python" -m pip install -r backend/requirements.txt
  fi
  if [ -f .env ]; then
    set -a
    # shellcheck disable=SC1091
    source .env
    set +a
  fi
  if [ "${MOCK_MODE:-true}" = "false" ] || [ "${CHASER_SEND:-false}" = "true" ]; then
    REPLAY_DB_PATH='' DB_PATH=backend/data/workspace.db \
      "$backend_python" -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8017 &
  else
    REPLAY_DB_PATH='' DB_PATH=backend/data/workspace.db \
      "$backend_python" -m backend.app.studio &
  fi
  api_pid=$!
  trap 'kill "$api_pid" 2>/dev/null || true' EXIT
  until curl --max-time 2 -fs http://127.0.0.1:8017/api/health >/dev/null; do
    kill -0 "$api_pid" || exit 1
    sleep 1
  done
fi

"${python_command[@]}" walter/server.py "${1:-5177}"
