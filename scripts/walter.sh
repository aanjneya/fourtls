#!/usr/bin/env bash
# Keep the original entrypoint available for existing team checkouts.
exec "$(dirname "$0")/lineguard.sh" "$@"
