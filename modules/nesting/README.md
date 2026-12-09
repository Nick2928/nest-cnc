# Nesting module

The Nesting workspace uses the pinned Nestbolt v0.2.0 Rust/WebAssembly engine.

Current first-pass workflow:
- Read DXF/SVG files locally and transfer their bytes to a browser Web Worker.
- Decode/import drawings and create a Nestbolt parts library.
- Configure fixed sheet dimensions, margins, part spacing, edge spacing, search time and rotation policy.
- Run local nesting search and use the engine's independent layout validator.
- Preview the first used sheet and export that sheet as SVG or DXF.

The engine and source files stay on the user's device. The Cloudflare Worker only serves application assets; it does not receive a nesting job.

Not yet in the first-pass UI: quantities, multiple material presets in one request, defects, remnant/offcut libraries, common-line cutting, kerf-specific costing, and project persistence. See [NESTBOLT_ENGINE.md](../../docs/NESTBOLT_ENGINE.md).
