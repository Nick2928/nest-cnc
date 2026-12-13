export type EngineAction = "inspect" | "nest" | "export";

export interface EngineProgress {
  elapsedSeconds: number;
  material: number;
  layout?: NestLayout;
}

export interface NestPoint {
  x: number;
  y: number;
}

export interface NestPolygon {
  outer: [number, number][];
  holes?: [number, number][][];
}

export interface NestLibraryPart {
  id: string;
  source: string;
  area_mm2: number;
  bounds_mm: [number, number, number, number];
  polygon: NestPolygon;
  components?: NestPolygon[];
  artwork?: Record<string, unknown>;
}

export interface NestLibrary {
  parts: NestLibraryPart[];
  warnings: string[];
  imports?: FileImportReport[];
}

export interface FileImportReport {
  file: string;
  report: {
    entries?: Array<Record<string, unknown>>;
    open_contours?: Array<{source: string; start_mm: number[]; end_mm: number[]; end_gap_mm: number; suggested_close_gaps_mm?: number | null}>;
    closed_gaps?: Array<{source: string; size_mm: number}>;
    layers?: Array<{name: string; geometry_entities: number; open_entities?: number}>;
    colors?: Array<{name: string; geometry_entities: number}>;
    units?: {declared: boolean; mm_per_unit: number; possible_inches: boolean} | null;
    cleanup?: {duplicate_segments_removed?: number; zero_length_segments_removed?: number; overlapping_segments_merged?: number};
    [key: string]: unknown;
  };
}

export interface NestLayout {
  sheets: Array<{id: string; stock_id: string}>;
  placements: Array<{
    part_id: string;
    copy_index: number;
    sheet_id: string;
    transform: {translation: [number, number]; rotation_radians: number; mirrored: boolean};
  }>;
}

export interface NestResult {
  layout: NestLayout;
  validation: {
    valid: boolean;
    violation_count: number;
    violations: Array<{code: string; message: string}>;
    metrics: {
      sheets_used: number;
      requested_parts: number;
      placed_parts: number;
      utilization: number;
      material_area: number;
      full_stock_area: number;
    } | null;
  };
  repeatable: boolean;
  elapsed_seconds: number;
  parts_in_holes: number;
  placement_anchor?: Array<{sheet_id: string; moved: boolean; dx_mm: number; dy_mm: number; reason?: string}>;
}

export interface NestJobOptions {
  width_mm: number;
  height_mm: number;
  margin_mm: number;
  spacing_mm: number;
  edge_spacing_mm: number;
  seconds: number;
  rotation: "quarter" | "step15" | "free" | "fixed";
  quantities?: Record<string, number>;
  part_quantities?: Record<string, number>;
  keep?: NestLayout;
  placement_anchor?: "bottom-left" | "bottom-right";
}

export interface NestResponse {
  reports: FileImportReport[];
  library: NestLibrary | null;
  importError: string | null;
  request?: Record<string, unknown>;
  result?: NestResult;
}

export async function runNestbolt<T>(
  action: EngineAction,
  files: File[] = [],
  options: Record<string, unknown> = {},
  onProgress?: (progress: EngineProgress) => void
): Promise<T> {
  const worker = new Worker("/engine/nestbolt-worker.js", { type: "module" });

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      callback();
    };

    worker.onmessage = (event: MessageEvent) => {
      const message = event.data as {
        type: "progress" | "done" | "error";
        result?: T;
        message?: string;
        progress?: EngineProgress;
      };
      if (message.type === "progress") {
        onProgress?.(message.progress ?? { elapsedSeconds: 0, material: 0 });
      } else if (message.type === "done") {
        finish(() => resolve(message.result as T));
      } else if (message.type === "error") {
        finish(() => reject(new Error(message.message ?? "Nesting engine failed.")));
      }
    };

    worker.onerror = (event) => {
      finish(() => reject(new Error(event.message || "Unable to load the local CAD engine.")));
    };

    void Promise.all(files.map(async (file) => ({
      name: file.name,
      bytes: await file.arrayBuffer()
    }))).then((payload) => {
      if (settled) return;
      worker.postMessage({ action, files: payload, options }, payload.map((file) => file.bytes));
    }).catch((error: unknown) => {
      finish(() => reject(error instanceof Error ? error : new Error(String(error))));
    });
  });
}
