#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WASM="$ROOT/public/engine/nestbolt_wasm_bg.wasm"
GLUE="$ROOT/public/engine/nestbolt_wasm.mjs"

if [ ! -s "$WASM" ] || [ ! -s "$GLUE" ]; then
  echo "Nestbolt WebAssembly build is missing. Run npm run build:engine first." >&2
  exit 1
fi

node "$ROOT/scripts/test-nestbolt-engine.mjs"
