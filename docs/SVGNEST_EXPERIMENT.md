# SVGnest experiment

## Purpose

NEST CNC includes SVGnest as a second, experimental local nesting engine so the same imported DXF/SVG parts can be compared with Nestbolt. It is not the default solver and does not replace Nestbolt.

## Implementation

- Pinned upstream source: Jack000/SVGnest, commit 1248dc21efd3f90d1aa52ba5785e27e5217ed2c9 (2019-04-11).
- Upstream license: MIT; the full notice is included in public/engine/svgnest/LICENSE.txt.
- The local Nestbolt WASM importer decodes DXF/SVG and returns polygon contours. It does not do the experimental placement.
- A same-origin hidden iframe hosts the SVGnest DOM parser/controller. Its NFP placement calculations run in nested browser Web Workers.
- Part gap and edge margin are separate in the NEST CNC patch.
- Hole nesting is enabled by default. Concave-area exploration is optional and off by default due to the upstream performance/robustness trade-off.
- Rotation is discrete: the UI maps 4-way, 15-degree and 5-degree rotation sampling to 4, 24 and 72 samples respectively.

## Safety and limitations

- CAD files and geometry are not uploaded to Cloudflare or any server.
- Rigid multi-component parts are refused rather than split into independent pieces.
- Experimental mode is capped at 250 requested copies per job.
- SVGnest returns SVG. Direct DXF export is not implemented.
- This old upstream engine must be tested against a representative production corpus before use for cutting.

## Comparison protocol

Run the same source files and quantities with Nestbolt and SVGnest using identical sheet dimensions, part gap, edge margin, rotation settings and maximum sheets. Record requested/placed copies, sheets used, material utilization, runtime, skipped shapes and independent collision-validation results. Keep Nestbolt as the default until SVGnest demonstrates better results on the corpus.

## Third-party licenses

The SVGnest controller is MIT-licensed. Its bundled Clipper.js code is under Boost Software License 1.0, and the embedded JSBN code carries Tom Wu's separate permissive notice. Full texts are retained beside the engine assets: `public/engine/svgnest/LICENSE.txt`, `CLIPPER-BSL-1.0.txt`, and `JSBN-LICENSE.txt`. Preserve all three notices when redistributing the experimental engine.
