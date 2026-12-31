#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if command -v uvicorn >/dev/null 2>&1; then
    exec uvicorn backend.main:app --host 0.0.0.0 --port "${PORT:-8000}"
else
    exec python3 -m uvicorn backend.main:app --host 0.0.0.0 --port "${PORT:-8000}"
fi
