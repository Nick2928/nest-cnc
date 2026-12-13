#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUST_TOOLCHAIN="1.98.1"
WASM_BINDGEN_VERSION="0.2.129"
NESTBOLT_TAG="v0.3.0"
NESTBOLT_COMMIT="d0220a474004586d8bb7a9daef9a7f23db79c74c"
SOURCE_DIR="${NESTBOLT_SOURCE_DIR:-${RUNNER_TEMP:-${TMPDIR:-/tmp}}/nestbolt-${NESTBOLT_TAG}}"
OUT_DIR="$ROOT/public/engine"

if ! command -v git >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
  echo "The Nestbolt build requires git and curl." >&2
  exit 1
fi

if ! command -v rustup >/dev/null 2>&1; then
  echo "Installing Rust toolchain manager..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --no-modify-path
fi
export PATH="$HOME/.cargo/bin:$PATH"

rustup toolchain install "$RUST_TOOLCHAIN" --profile minimal --target wasm32-unknown-unknown
rustup default "$RUST_TOOLCHAIN"

if ! command -v wasm-bindgen >/dev/null 2>&1 || ! wasm-bindgen --version | grep -q "$WASM_BINDGEN_VERSION"; then
  echo "Installing wasm-bindgen CLI $WASM_BINDGEN_VERSION..."
  cargo +"$RUST_TOOLCHAIN" install wasm-bindgen-cli --version "$WASM_BINDGEN_VERSION" --locked
fi

if [ ! -f "$SOURCE_DIR/Cargo.toml" ] || [ "$(git -C "$SOURCE_DIR" rev-parse HEAD 2>/dev/null || true)" != "$NESTBOLT_COMMIT" ]; then
  rm -rf "$SOURCE_DIR"
  mkdir -p "$(dirname "$SOURCE_DIR")"
  git clone --filter=blob:none --depth 1 --no-checkout --branch "$NESTBOLT_TAG" --single-branch \
    https://github.com/skulitom/Nestbolt.git "$SOURCE_DIR"
  git -C "$SOURCE_DIR" sparse-checkout init --cone
  git -C "$SOURCE_DIR" sparse-checkout set crates/core crates/wasm crates/validator crates/cli crates/mcp examples
  git -C "$SOURCE_DIR" checkout --detach "$NESTBOLT_COMMIT"
fi

ACTUAL_COMMIT="$(git -C "$SOURCE_DIR" rev-parse HEAD)"
if [ "$ACTUAL_COMMIT" != "$NESTBOLT_COMMIT" ]; then
  echo "Unexpected Nestbolt revision: $ACTUAL_COMMIT" >&2
  exit 1
fi

# Apply our small upstream customization after the pinned checkout. The marker
# makes this safe when CI restores a cached, already-patched source directory.
PATCH_FILE="$ROOT/patches/nestbolt-hole-best-fit.patch"
PATCH_MARKER="fn tight_holes_are_filled_before_roomy_openings"
if [ ! -s "$PATCH_FILE" ]; then
  echo "The NEST CNC Nestbolt patch is missing: $PATCH_FILE" >&2
  exit 1
fi
if grep -Fq "$PATCH_MARKER" "$SOURCE_DIR/crates/core/src/holes.rs"; then
  echo "NEST CNC best-fit hole nesting patch is already applied."
else
  git -C "$SOURCE_DIR" apply --check "$PATCH_FILE"
  git -C "$SOURCE_DIR" apply "$PATCH_FILE"
fi

echo "Running the tight-hole-first regression test..."
(cd "$SOURCE_DIR" && cargo +"$RUST_TOOLCHAIN" test --locked -p nestbolt-core --lib holes::tests::tight_holes_are_filled_before_roomy_openings)

echo "Building Nestbolt $NESTBOLT_TAG ($NESTBOLT_COMMIT) for WebAssembly..."
(
  cd "$SOURCE_DIR"
  cargo +"$RUST_TOOLCHAIN" build --locked --release -p nestbolt-wasm --target wasm32-unknown-unknown
)

mkdir -p "$OUT_DIR"
rm -f "$OUT_DIR/nestbolt_wasm.js" "$OUT_DIR/nestbolt_wasm.mjs" "$OUT_DIR/nestbolt_wasm.d.ts" "$OUT_DIR/nestbolt_wasm_bg.wasm"
wasm-bindgen --target web --out-dir "$OUT_DIR" \
  "$SOURCE_DIR/target/wasm32-unknown-unknown/release/nestbolt_wasm.wasm"
# Use .mjs so Node-based engine smoke tests and browser module Workers both
# interpret the generated wasm-bindgen glue as native ECMAScript modules.
mv "$OUT_DIR/nestbolt_wasm.js" "$OUT_DIR/nestbolt_wasm.mjs"

if [ ! -s "$OUT_DIR/nestbolt_wasm.mjs" ] || [ ! -s "$OUT_DIR/nestbolt_wasm_bg.wasm" ]; then
  echo "WebAssembly output is missing." >&2
  exit 1
fi

cp "$ROOT/third-party-licenses/NESTBOLT-MIT.txt" "$OUT_DIR/NESTBOLT-LICENSE.txt"
cp "$ROOT/third-party-licenses/SPARROW-MIT.txt" "$OUT_DIR/SPARROW-LICENSE.txt"
cp "$ROOT/third-party-licenses/JAGUA-RS-MPL-2.0.txt" "$OUT_DIR/JAGUA-RS-LICENSE.txt"
cp "$ROOT/third-party-licenses/CLIPPER2-RUST-BSL-1.0.txt" "$OUT_DIR/CLIPPER2-RUST-LICENSE.txt"
cp "$SOURCE_DIR/THIRD_PARTY_NOTICES" "$OUT_DIR/THIRD_PARTY_NOTICES.txt"
cat > "$OUT_DIR/ENGINE-VERSION.txt" <<EOF
Engine: Nestbolt $NESTBOLT_TAG
Commit: $NESTBOLT_COMMIT
wasm-bindgen: $WASM_BINDGEN_VERSION
Execution: browser Web Worker (local device)
EOF

echo "Nestbolt WebAssembly engine is ready in public/engine."
