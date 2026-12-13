# DXF Viewer

The DXF Viewer uses the local Nestbolt v0.3.0 importer in a browser Web Worker.

Current capabilities:
- Load ASCII DXF files and switch between files in the current workspace.
- Detect closed parts and internal holes using the same geometry importer used by nesting.
- Display an SVG preview, part thumbnails, bounding dimensions, area and estimated contour cut length.
- Select/deselect parts, focus a part, zoom, fit/reset the view and measure a distance.
- Switch displayed dimensions between millimeters and inches.
- Open DXF Doctor to inspect open contours and importer diagnostics.

The imported polygons are used for the preview and the cut-length estimate is calculated from those contours. This is not a CAM verification; check geometry and toolpaths in your CAM software before production. Source files and imported geometry remain in the browser.
