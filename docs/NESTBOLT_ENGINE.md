# Nestbolt integration

## Pinned engine

- Project: [skulitom/Nestbolt](https://github.com/skulitom/Nestbolt)
- Release: `v0.2.0`
- Commit: `1c2a354ce6279005bf544276b306207e8ae1c18f`
- Rust toolchain: `1.98.1`
- wasm-bindgen CLI: `0.2.129`

The engine is compiled from the upstream source during build. The source tree is cloned with a sparse checkout so the multi-gigabyte benchmark corpus is not downloaded. Only the Rust workspace crates needed for `nestbolt-wasm` are checked out.

## Browser API flow

`public/engine/nestbolt-worker.js` imports the generated wasm-bindgen bindings and initializes the WASM module. It supports three operations:

- `inspect`: decode local DXF/SVG bytes, run structured file inspection, then attempt a strict parts import.
- `nest`: import the selected drawings, construct a fixed-sheet request, run the Nestbolt search, and return its validation result.
- `export`: export a selected layout sheet as SVG or DXF from the original imported library.

`lib/nesting/engine-client.ts` transfers file ArrayBuffers into a module Worker. No upload endpoint is involved.

## Current UI surface

- DXF Doctor shows per-file importer diagnostics, open contour counts, detected units, gap repair details and cleanup counts.
- Nesting lets users set sheet size, margins, part spacing, edge spacing, rotation policy and search budget. It displays a sheet preview and can download SVG/DXF output.
- The first UI release creates one copy of each imported part. Quantity editing, multiple stock presets, sheet defects, remnants, common-line cutting, cost estimation, and saved projects remain follow-up work.

## Limitations to test

The upstream v0.2.0 status document leaves its H2 real-shop import acceptance gate open. Treat the engine as an advanced first integration, not a guarantee that every CAD file is importable or every layout is optimal. Extend our own acceptance corpus with customer-like DXF/SVG drawings before a production launch. An engine validator passing means the returned placement geometry passes its own checks; it does not validate CAM settings, kerf compensation, machine limits, lead-ins, holding tabs, or cut order.

## Build and test

```bash
npm run build:engine
npm run test:engine
```

The build script also copies upstream notices and the applicable license texts into `public/engine/`.
