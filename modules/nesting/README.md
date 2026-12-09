# Nesting module

The Nesting UI must depend on a typed engine boundary, not on a specific engine implementation.

Planned responsibilities:
- Parse DXF/SVG locally in a Web Worker.
- Normalize geometry into a typed internal representation.
- Run nesting off the main thread.
- Render previews locally.
- Export DXF/SVG/PDF from the browser.

Do not send source drawings, raw entities, polygons, or nesting geometry to cloud APIs.
