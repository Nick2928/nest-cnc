export interface SvgNestOptions {
  widthMm: number;
  heightMm: number;
  partSpacingMm: number;
  edgeSpacingMm: number;
  maxSheets: number;
  seconds: number;
  rotations: "quarter" | "step15" | "free" | "fixed";
  quantities: Record<string, number>;
  partQuantities?: Record<string, number>;
  useHoles?: boolean;
  exploreConcave?: boolean;
}

export interface SvgNestProgress {
  elapsedSeconds: number;
  progress: number;
  placed?: number;
  total?: number;
  sheets?: number;
  efficiency?: number;
}

export interface SvgNestResult {
  sheets: string[];
  efficiency: number;
  placed: number;
  total: number;
  elapsedSeconds: number;
  timedOutWhileFinishing: boolean;
  searchTimeLimitSeconds: number;
}

interface NestPolygon {
  outer: Array<[number, number]>;
  holes?: Array<Array<[number, number]>>;
}

interface NestLibraryPart {
  id: string;
  source: string;
  polygon: NestPolygon;
  components?: NestPolygon[];
}

interface NestLibrary {
  parts: NestLibraryPart[];
}

function finiteNumber(value: number): string {
  if (!Number.isFinite(value)) throw new Error("The drawing contains non-finite coordinates.");
  return String(Number(value.toFixed(6)));
}

function toPoints(points: Array<[number, number]>): string {
  return points.map(([x, y]) => finiteNumber(x) + "," + finiteNumber(y)).join(" ");
}

export function buildSvgNestDocument(
  library: NestLibrary,
  files: File[],
  options: SvgNestOptions
): { svg: string; totalCopies: number } {
  const fileForPart = (source: string): string | undefined =>
    files.find((file) => source === file.name || source.startsWith(file.name + "#"))?.name;

  const shapes: string[] = [];
  let totalCopies = 0;
  let shapeIndex = 0;

  for (const part of library.parts) {
    if (part.components && part.components.length > 0) {
      throw new Error(
        'SVGnest cannot safely preserve rigid multi-component part "' + part.id +
        '". Use Nestbolt for this drawing until composite-part support is added.'
      );
    }

    const polygon = part.polygon;
    if (!polygon?.outer || polygon.outer.length < 3) {
      throw new Error('Part "' + part.id + '" has no valid closed outer contour.');
    }

    const sourceFile = fileForPart(part.source);
    const requested = Number(options.partQuantities?.[part.id] ?? (sourceFile ? options.quantities[sourceFile] ?? 1 : 1));
    const quantity = Number.isFinite(requested)
      ? Math.max(1, Math.min(1000, Math.floor(requested)))
      : 1;
    totalCopies += quantity;

    for (let copy = 0; copy < quantity; copy += 1) {
      const id = "nest-part-" + shapeIndex++;
      shapes.push('<polygon id="' + id + '" points="' + toPoints(polygon.outer) + '"/>');

      (polygon.holes ?? []).forEach((hole, holeIndex) => {
        if (hole.length >= 3) {
          shapes.push('<polygon id="' + id + '-hole-' + holeIndex + '" points="' + toPoints(hole) + '"/>');
        }
      });
    }
  }

  if (totalCopies === 0) throw new Error("No closed parts were found to nest.");
  if (totalCopies > 250) {
    throw new Error(
      "SVGnest experimental mode is limited to 250 requested part copies per run to protect browser responsiveness. Use Nestbolt for larger jobs."
    );
  }

  const width = finiteNumber(options.widthMm);
  const height = finiteNumber(options.heightMm);
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + 'mm" height="' + height +
    'mm" viewBox="0 0 ' + width + " " + height + '">' +
    '<rect id="nest-bin" x="0" y="0" width="' + width + '" height="' + height + '"/>' +
    shapes.join("") +
    "</svg>";

  return { svg, totalCopies };
}

export async function runSvgNest(
  svg: string,
  options: SvgNestOptions,
  onProgress?: (progress: SvgNestProgress) => void
): Promise<SvgNestResult> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("SVGnest must run in a browser.");
  }

  const iframe = document.createElement("iframe");
  iframe.title = "SVGnest experimental calculation host";
  iframe.setAttribute("aria-hidden", "true");
  iframe.tabIndex = -1;
  Object.assign(iframe.style, {
    position: "absolute",
    width: "1px",
    height: "1px",
    opacity: "0",
    pointerEvents: "none",
    left: "-10000px",
    border: "0"
  });
  iframe.src = "/engine/svgnest/runner.html";

  const jobId = "svgnest-" + Date.now() + "-" + Math.random().toString(36).slice(2);
  const timeoutMs = (Math.min(300, Math.max(1, options.seconds)) + 75) * 1000;

  return new Promise<SvgNestResult>((resolve, reject) => {
    let settled = false;
    let ready = false;
    const timer: { id?: number } = {};

    const cleanup = () => {
      if (timer.id !== undefined) window.clearTimeout(timer.id);
      window.removeEventListener("message", handleMessage);
      iframe.remove();
    };

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback();
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== iframe.contentWindow) return;
      const message = event.data;
      if (!message || message.source !== "nest-cnc-svgnest") return;

      if (message.type === "ready" && !ready) {
        ready = true;
        iframe.contentWindow?.postMessage({
          source: "nest-cnc",
          type: "run",
          jobId,
          svg,
          settings: {
            widthMm: options.widthMm,
            heightMm: options.heightMm,
            partSpacing: options.partSpacingMm,
            edgeSpacing: options.edgeSpacingMm,
            maxSheets: options.maxSheets,
            seconds: options.seconds,
            rotations: options.rotations === "fixed" ? 1
              : options.rotations === "step15" ? 24
              : options.rotations === "free" ? 72 : 4,
            useHoles: options.useHoles !== false,
            exploreConcave: options.exploreConcave === true
          }
        }, window.location.origin);
        return;
      }

      if (message.jobId !== jobId) return;
      if (message.type === "progress") {
        onProgress?.({
          elapsedSeconds: Number(message.elapsedSeconds) || 0,
          progress: Math.max(0, Math.min(1, Number(message.progress) || 0))
        });
      } else if (message.type === "best") {
        onProgress?.({
          elapsedSeconds: Number(message.elapsedSeconds) || 0,
          progress: 1,
          placed: Number(message.placed) || 0,
          total: Number(message.total) || 0,
          sheets: Number(message.sheets) || 0,
          efficiency: Number(message.efficiency) || 0
        });
      } else if (message.type === "done") {
        finish(() => resolve(message.result as SvgNestResult));
      } else if (message.type === "error") {
        finish(() => reject(new Error(message.message || "SVGnest calculation failed.")));
      }
    };

    window.addEventListener("message", handleMessage);
    timer.id = window.setTimeout(() => {
      finish(() => reject(new Error("SVGnest exceeded its safety timeout. Try fewer parts or a shorter search time.")));
    }, timeoutMs);

    iframe.addEventListener("error", () => {
      finish(() => reject(new Error("Unable to load the local SVGnest engine assets.")));
    }, { once: true });

    document.body.appendChild(iframe);
  });
}
