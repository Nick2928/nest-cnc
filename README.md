# NEST CNC

A local-first CNC workflow platform for nesting, DXF diagnostics, quoting, and shop operations.

## Product principles

- DXF/SVG source files and derived geometry stay on the user's device.
- CAD parsing, diagnostics, nesting, validation, previews, and exports run in browser Web Workers.
- Cloud services are reserved for account, order, quote, material-catalog, and operational metadata.
- Never send original CAD files or nesting geometry to cloud APIs.

## Stack

- Next.js App Router, React, TypeScript, Tailwind CSS
- Cloudflare Workers + OpenNext
- Nestbolt v0.3.0 Rust/WebAssembly nesting engine
- Browser Web Workers for local CAD work

## Current capabilities

- **Nesting:** import DXF/SVG, configure sheet dimensions, part spacing, edge spacing, rotation rules and search time; run local nesting; validate the result; keep existing placements while adding parts; anchor a finished layout; preview the sheet; export SVG/DXF. Nestbolt v0.3.0 also preserves supported SVG artwork in exported sheets.
- **DXF Viewer:** open DXF files locally, detect closed parts and holes, inspect dimensions and area, switch mm/in, zoom, fit the drawing, and measure distances. Export individual parts as SVG or send selected detected geometry to Nesting.
- **DXF Doctor:** inspect DXF/SVG importability, open contours, unit declarations, importer warnings, repaired gaps and duplicate-segment cleanup.
- Other SaaS modules are still UI foundations. Authentication, account persistence, order APIs, billing, and cloud business data are not wired yet.

## Local development

Requirements: Node.js 22, Git, curl, and Rust 1.98.1 (the build script installs the Rust toolchain and `wasm32-unknown-unknown` target when required).

```bash
npm install
npm run dev
```

The first engine build downloads the pinned Nestbolt source tag and compiles its WebAssembly module. Generated files are placed in `public/engine/` and are ignored by Git.

Useful commands:

```bash
npm run build:engine
npm run test:engine
npm run test:svgnest
npm run build
```

Run `npm run test:engine` after building the engine. It smoke-tests decoding, inspection, import, nesting, independent validation, and SVG export.

## Nesting engine

NEST CNC pins [Nestbolt v0.3.0](https://github.com/skulitom/Nestbolt/tree/v0.3.0) at commit `d0220a474004586d8bb7a9daef9a7f23db79c74c`. The integration uses its corrected part/edge spacing, rational DXF SPLINE import, artwork-preserving SVG export, fixed-placement nesting and placement anchors. The build applies the NEST CNC tight-hole-first regression patch on top of the pinned upstream source.

The WASM build is generated with wasm-bindgen 0.2.129. The browser loads it from `/engine/` and executes it inside `public/engine/nestbolt-worker.js`. See [Nestbolt integration notes](docs/NESTBOLT_ENGINE.md).

SVGnest is also vendored as an **experimental comparison engine** under `public/engine/svgnest/`. Its original browser controller runs in a same-origin iframe and its NFP calculations use nested Web Workers. SVGnest is not the default solver; it is limited to 250 requested part copies, SVG export only, and rejects rigid multi-component parts. See [SVGnest experiment notes](docs/SVGNEST_EXPERIMENT.md).

## Privacy boundary

The browser reads local file bytes and transfers them only to a same-origin Web Worker. The Worker calls the local WASM module. No CAD file, geometry, layout, or import report is sent to a server. Cloudflare serves the application and static engine assets; it does not run nesting jobs.

## Deploy to Cloudflare Workers

This repository is configured for **Cloudflare Workers + OpenNext**.

1. In Cloudflare, open the `nest-cnc` Worker → **Settings → Builds**.
2. Connect this GitHub repository and select the `main` production branch.
3. Set the root directory to `/`.
4. Set **Build command** to `npm run build:engine && npx @opennextjs/cloudflare build`.
5. Set **Deploy command** to `npx @opennextjs/cloudflare deploy`.
6. Set **Preview command** to `npx @opennextjs/cloudflare preview`.
7. Use Node.js 22 in the build environment and retry the deployment.

The Cloudflare build command first compiles the pinned Nestbolt WASM engine, then OpenNext generates the Cloudflare bundle. The engine is a static asset, not part of a Cloudflare server-side CAD API.

## Licensing

See [third-party notices](THIRD_PARTY_NOTICES.md) and the full license texts in `third-party-licenses/`.
