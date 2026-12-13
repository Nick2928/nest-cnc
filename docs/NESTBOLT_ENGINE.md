# Nestbolt integration

## Pinned engine

- Project: [skulitom/Nestbolt](https://github.com/skulitom/Nestbolt)
- Release: `v0.3.0` (2026-12-11)
- Commit: `d0220a474004586d8bb7a9daef9a7f23db79c74c`
- Rust toolchain: `1.98.1`
- wasm-bindgen CLI: `0.2.129`

The build compiles the pinned upstream Rust source to WebAssembly. It keeps a sparse checkout of the Rust workspace and the `examples/` directory required by the upstream regression tests; the benchmark corpus is not downloaded. NEST CNC then applies `patches/nestbolt-hole-best-fit.patch`, a small, tested customization that processes the tightest host holes before roomy holes.

## Browser API flow

`public/engine/nestbolt-worker.js` initializes the generated WASM module inside a local module Worker:

- `inspect`: decode DXF/SVG bytes and return structured import diagnostics.
- `nest`: import selected drawings, build a fixed-sheet request, run local nesting and return the independently validated layout.
- `export`: export a selected sheet from the original imported library as SVG or DXF.

The v0.3.0 WASM exports retain the `nest` and `export_sheet` call signatures already used by the Worker. Request JSON now also supports `keep` (an existing layout whose placements must remain fixed) and `placement_anchor` (`bottom-left` or `bottom-right`). These options are passed as ordinary request fields; the engine rejects incompatible keep-plus-anchor requests.

`lib/nesting/engine-client.ts` transfers file ArrayBuffers into the module Worker. Original CAD files, imported geometry and layouts remain on the user's device; no upload endpoint is involved.

## Current UI surface

- DXF Doctor shows per-file importer diagnostics, open contour counts, detected units, gap-repair details and cleanup counts.
- Nesting exposes sheet size, part gap, edge margin, rotation policy and search budget.
- **Keep existing placements** reuses the last successful Nestbolt layout as the v0.3.0 `keep` request field. The user can add a drawing or increase quantities and nest the additional copies around the retained placements. Removing an input drawing clears the saved layout so the request cannot refer to missing part IDs.
- **Placement anchor** can move a completed rectangular-sheet layout toward the bottom-left or bottom-right after the search. Imported outlines and sheets with defects remain where they are; the engine reports when an anchor move is not applicable.
- Nestbolt v0.3.0 carries supported SVG colours, score lines, engraving, text and embedded artwork with placements into SVG exports, and imports rational DXF SPLINE entities. The current preview displays cut contours; the SVG export is authoritative for carried artwork.
- The independent layout validator still gates SVG/DXF downloads.

SVGnest remains an experimental comparison engine, not the default. Its polygon-only adapter does not carry v0.3.0 artwork metadata, and it remains limited to 250 requested copies, SVG-only output, and unsupported rigid multi-component parts.

## Limitations to test

The upstream v1.1 real-shop import acceptance gate remains open. Treat v0.3.0 as a stronger engine integration, not a guarantee that every CAD file imports exactly or every layout is globally optimal. Check importer diagnostics and review exports in the target CAM application before cutting. An engine validator passing means the returned placement geometry passes its independent geometric checks; it does not validate machine-specific toolpaths, kerf compensation, machine limits, lead-ins, holding tabs, or cut order.

The v0.3.0 upstream release also documents that some SVG/DXF imports can differ from v0.2.0: rational splines are now read, open SVG paths lying on parts may become artwork, and parts with artwork are not mirrored. Saved layouts and customer drawings should be regression-tested before production use.

## Build and test

```bash
npm run build:engine
npm run test:engine
npm run test:svgnest
```

The build script runs the tight-hole-first Rust regression test before compiling WASM, then copies upstream notices and the applicable license texts into `public/engine/`.
