#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../walter"
if [ ! -f node_modules/.bin/vite ]; then npm ci; fi
npm run build
case "${OSTYPE:-}" in
  msys*|cygwin*) exec python server.py "${1:-5177}" ;;
  *) exec python3 server.py "${1:-5177}" ;;
esac
