import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const wasm = await readFile(new URL("public/engine/nestbolt_wasm_bg.wasm", root));
const glue = await import(new URL("public/engine/nestbolt_wasm.mjs", root).href);

await glue.default({ module_or_path: wasm });

const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="200mm" height="150mm" viewBox="0 0 200 150">
  <rect x="0" y="0" width="60" height="30"/>
  <circle cx="140" cy="80" r="25"/>
</svg>`;
const decoded = glue.decode_drawing("smoke-test.svg", new TextEncoder().encode(drawing));
assert.equal(decoded, drawing, "WASM drawing decoder should preserve SVG text");

const files = [{ name: "smoke-test.svg", text: decoded }];
const reports = JSON.parse(glue.inspect_files(JSON.stringify(files), "{}"));
assert.equal(reports.length, 1, "DXF Doctor inspection should return one file report");

const library = JSON.parse(glue.import_files_with_options(JSON.stringify(files), "{}"));
assert.equal(library.parts.length, 2, "the sample SVG should produce two closed parts");

const request = {
  parts: library.parts.map((part) => ({
    id: part.id,
    quantity: 2,
    rotations: { kind: "list", degrees: [0, 90, 180, 270] }
  })),
  sheets: [{
    width_mm: 200,
    height_mm: 150,
    count: 1,
    margins_mm: { left: 5, right: 5, top: 5, bottom: 5 }
  }],
  spacing_mm: 1,
  edge_spacing_mm: 1,
  mode: "all"
};

const nested = JSON.parse(glue.nest(
  JSON.stringify(library),
  JSON.stringify(request),
  1,
  1,
  false,
  0,
  () => {}
));

assert.equal(nested.validation.valid, true, "nesting result must pass the independent validator");
assert.equal(nested.validation.metrics.requested_parts, 4, "quantity should request two copies of each imported part");
assert.equal(nested.layout.placements.length, 4, "both test parts should be placed twice");
assert.ok(nested.layout.sheets.length >= 1, "the layout should contain a used sheet");

const svg = glue.export_sheet(
  JSON.stringify(library),
  JSON.stringify(request),
  JSON.stringify(nested.layout),
  nested.layout.sheets[0].id,
  "svg",
  true
);
assert.match(svg, /<svg/i, "SVG export should return an SVG document");

console.log("Nestbolt WASM smoke test passed: decode, inspect, import, nest, validate, export.");
