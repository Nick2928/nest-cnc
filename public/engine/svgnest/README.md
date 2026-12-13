# SVGnest experimental engine adapter

This folder contains the original Jack000/SVGnest browser-based nesting engine, pinned to upstream commit 1248dc21efd3f90d1aa52ba5785e27e5217ed2c9, with small NEST CNC integration patches.

## Runtime

SVGnest's SVG parser and controller use browser DOM APIs, so the controller runs in a same-origin hidden iframe. Its No-Fit Polygon calculations run in nested browser Web Workers. CAD files are converted to polygon-only SVG locally before the iframe receives them. Nothing is uploaded.

## NEST CNC patches

- Separate part-to-part spacing from sheet-edge margin.
- Enforce the configured maximum number of sheets.
- Expose an in-flight flag so the host waits for a current NFP calculation before returning the best result.
- Guard setImmediate for browsers without that API.

The original engine uses a genetic algorithm and NFP placement. Its useHoles and exploreConcave options are preserved. Concave exploration is off by default because upstream documents a performance/robustness trade-off.

## Limitations

- Experimental comparison engine only; Nestbolt remains the default.
- Rigid multi-component parts are rejected rather than split into independently placeable pieces.
- Rotation search is discrete: 4-way, 15-degree and 5-degree sampling (the UI's "Free" label means 5-degree samples, not continuous rotation).
- Output is SVG only; direct DXF export is not implemented.
- The experiment is capped at 250 requested part copies per run to limit browser resource use.
- Real production files and layouts must be checked before cutting.

## Third-party notices

- SVGnest: MIT. See LICENSE.txt.
- Clipper 6.1.3a: Boost Software License 1.0. See CLIPPER-BSL-1.0.txt. The copyright and license notice remains in util/clipper.js.
- The bundled JSBN code: Tom Wu permissive license. See JSBN-LICENSE.txt. Its original attribution remains in util/clipper.js.
