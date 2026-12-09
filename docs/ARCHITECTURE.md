# NEST CNC architecture

## Product layers

1. Application shell: navigation, workspace context, dashboard.
2. Local CAD layer: browser file input, parser, geometry model, Web Workers, preview, nesting, validation, and export.
3. Cloud business layer: authentication, workspace, customers, quotes, orders, materials metadata, and operational analytics.
4. Billing layer: subscription and entitlements (later phase).

## Local CAD engine

The Nesting and DXF Doctor workspaces use the pinned Nestbolt v0.2.0 Rust/WebAssembly engine. The source is fetched at a fixed commit and compiled into `public/engine/` during the application build. The browser loads the WASM inside a module Web Worker.

- File bytes are decoded in the Worker.
- DXF/SVG inspection and import happen in WASM.
- Nesting search and layout validation happen in WASM.
- Sheet previews are rendered by the browser from the returned local layout.
- SVG/DXF exports are generated in the Worker and downloaded by the browser.

The Next.js application does not upload CAD files, raw entities, polygons, import reports, or layout JSON to a cloud API.

## Trust boundary

CAD files are untrusted local inputs. The engine validates import structure and nesting layouts, but DXF Doctor is not a full CAM verifier. Always review machine-specific toolpaths in the CAM application before cutting.

Cloud APIs must accept typed business metadata only. Do not add source drawings or derived geometry to cloud storage, logs, analytics, or error reporting.

## Deployment

Cloudflare Workers serves the Next.js application and static engine assets. The Rust/WASM compilation runs in the build environment before `next build`; the nesting workload runs in each user's browser, not in the Cloudflare Worker.

## Upgrade policy

The engine source is pinned to Nestbolt v0.2.0, commit `1c2a354ce6279005bf544276b306207e8ae1c18f`. Upgrade only after running the local smoke tests plus a representative DXF/SVG shop-file corpus covering curves, blocks, units, holes, open contours, duplicates, large files, and exports.
