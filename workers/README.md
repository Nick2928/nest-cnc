# Web Workers

The local CAD worker is `public/engine/nestbolt-worker.js`. The build script compiles the pinned Nestbolt source into the adjacent wasm-bindgen module and WebAssembly binary.

File decoding, CAD inspection/import, nesting, layout validation, and export preparation run in the browser worker. Do not post source geometry, file bytes, or layout data to remote APIs.
