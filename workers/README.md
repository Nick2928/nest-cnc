# Web Workers

CAD parsing, geometry normalization, diagnostics, nesting, and export preparation should run in browser workers. Keep heavy computation away from the React main thread. Never post CAD payloads to a remote endpoint.
