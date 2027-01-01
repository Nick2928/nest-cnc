import init, {
  decode_drawing,
  export_sheet,
  import_files_with_options,
  inspect_files,
  nest
} from "./nestbolt_wasm.mjs";

let initialization;

function ready() {
  initialization ??= init().catch((error) => {
    initialization = undefined;
    throw error;
  });
  return initialization;
}

function decodeFiles(files) {
  return files.map(({ name, bytes }) => ({
    name,
    text: decode_drawing(name, new Uint8Array(bytes))
  }));
}

function inspectAndImport(files) {
  const filesJson = JSON.stringify(files);
  const reports = JSON.parse(inspect_files(filesJson, "{}"));
  try {
    const library = JSON.parse(import_files_with_options(filesJson, "{}"));
    return { reports, library, importError: null };
  } catch (error) {
    return { reports, library: null, importError: String(error) };
  }
}

self.onmessage = async (event) => {
  const { action, files = [], options = {} } = event.data ?? {};
  try {
    await ready();

    if (action === "inspect") {
      const decoded = decodeFiles(files);
      self.postMessage({ type: "done", result: inspectAndImport(decoded) });
      return;
    }

    if (action === "nest") {
      const decoded = decodeFiles(files);
      const imported = inspectAndImport(decoded);
      if (!imported.library) {
        self.postMessage({ type: "done", result: imported });
        return;
      }

      const rotations = options.rotation === "fixed"
        ? { kind: "list", degrees: [0] }
        : options.rotation === "free"
          ? { kind: "free" }
          : options.rotation === "step15"
            ? { kind: "step", degrees: 15 }
            : { kind: "list", degrees: [0, 90, 180, 270] };

      const margin = Number(options.margin_mm ?? 5);
      const request = {
        name: "NEST CNC job",
        parts: imported.library.parts.map((part) => {
          const sourceFile = files.find(({ name }) => part.source.startsWith(`${name}#`))?.name;
          const requested = Number(options.part_quantities?.[part.id] ?? (sourceFile ? options.quantities?.[sourceFile] ?? 1 : 1));
          const quantity = Number.isFinite(requested)
            ? Math.min(1000, Math.max(1, Math.floor(requested)))
            : 1;
          return {
            id: part.id,
            quantity,
            rotations
          };
        }),
        sheets: [{
          width_mm: Number(options.width_mm ?? 600),
          height_mm: Number(options.height_mm ?? 400),
          count: Math.min(100, Math.max(1, Math.floor(Number(options.max_sheets ?? 10)))),
          margins_mm: { left: margin, right: margin, bottom: margin, top: margin }
        }],
        spacing_mm: Number(options.spacing_mm ?? 1),
        edge_spacing_mm: Number(options.edge_spacing_mm ?? 1),
        mode: "all",
        ...(options.keep ? { keep: options.keep } : {}),
        ...(options.placement_anchor ? { placement_anchor: options.placement_anchor } : {})
      };

      const result = JSON.parse(nest(
        JSON.stringify(imported.library),
        JSON.stringify(request),
        Number(options.seconds ?? 10),
        1,
        false,
        1,
        (elapsedSeconds, material, layoutJson) => {
          self.postMessage({
            type: "progress",
            progress: {
              elapsedSeconds,
              material,
              ...(layoutJson ? { layout: JSON.parse(layoutJson) } : {})
            }
          });
        }
      ));

      self.postMessage({
        type: "done",
        result: { ...imported, request, result }
      });
      return;
    }

    if (action === "export") {
      const { library, request, layout, sheetId, format } = options;
      const result = export_sheet(
        JSON.stringify(library),
        JSON.stringify(request),
        JSON.stringify(layout),
        sheetId,
        format,
        true
      );
      self.postMessage({ type: "done", result });
      return;
    }

    throw new Error("Unknown local engine operation.");
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : String(error)
    });
  }
};
