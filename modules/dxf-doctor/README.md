# DXF Doctor

DXF Doctor runs the Nestbolt importer/inspection routines locally in a browser Web Worker.

It currently:
- Reads DXF and SVG file bytes locally.
- Reports import diagnostics and structured warning entries.
- Shows open contours, detected units, automatically closed gaps and duplicate-segment cleanup counts.
- Attempts a strict parts import and reports when the drawing cannot be used for nesting.

This is an import/geometry diagnostic, not a complete CAM verifier. It does not inspect machine-specific kerf, lead-ins, tabs, cut order, feeds, speeds or controller settings. Review final toolpaths in the CAM application before cutting.
