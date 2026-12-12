#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../walter"
if [ ! -x node_modules/.bin/vite ]; then npm ci; fi
npm run build
exec python3 server.py "${1:-5194}"
