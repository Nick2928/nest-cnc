"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, CheckCircle2, Circle, FileText, FileUp, Layers3, LoaderCircle, Maximize2, Minimize2, Minus, Play, Plus, RotateCw, Search, ShieldCheck, SlidersHorizontal, TriangleAlert, X, ZoomIn, ZoomOut } from "lucide-react";
import { runNestbolt, type EngineProgress, type NestLayout, type NestLibraryPart, type NestResponse } from "@/lib/nesting/engine-client";
import { buildSvgNestDocument, runSvgNest, type SvgNestProgress, type SvgNestResult } from "@/lib/nesting/svg-nest-client";

const palette = ["#e7a34f", "#6e9dbf", "#8db88a", "#c58eb6", "#d68f72", "#8e9bd0", "#b5a16f", "#75aaa8"];
const MAX_PART_QUANTITY = 1000;
const MAX_SHEETS = 100;

function fileKey(file: File) {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

function partPath(part: NestLibraryPart) {
  const polygons = part.components?.length ? part.components : [part.polygon];
  return polygons.flatMap((polygon) => [polygon.outer, ...(polygon.holes ?? [])])
    .map((ring) => ring.map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x} ${y}`).join(" ") + " Z")
    .join(" ");
}

function partHoleCount(part: NestLibraryPart) {
  const polygons = part.components?.length ? part.components : [part.polygon];
  return polygons.reduce((total, polygon) => total + (polygon.holes?.length ?? 0), 0);
}

function escapeHtml(value: string) {
  const replacements: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };
  return value.replace(/[&<>"']/g, (character) => replacements[character] ?? character);
}

function SheetPreview({
  parts,
  layout,
  sheetId,
  width,
  height,
  edgeMargin,
  imported,
  selectedPartId
}: {
  parts: NestLibraryPart[];
  layout: NestLayout | null;
  sheetId: string | null;
  width: number;
  height: number;
  edgeMargin: number;
  imported: boolean;
  selectedPartId: string | null;
}) {
  const byId = useMemo(() => new Map(parts.map((part, index) => [part.id, { part, color: palette[index % palette.length] }])), [parts]);
  const placements = layout && sheetId
    ? layout.placements.filter((placement) => placement.sheet_id === sheetId)
    : [];
  const [viewMode, setViewMode] = useState<"parts" | "sheet">("parts");
  const [zoom, setZoom] = useState(1);

  const placementBounds = placements.reduce<[number, number, number, number]>((bounds, placement) => {
    const entry = byId.get(placement.part_id);
    if (!entry) return bounds;
    const [minX, minY, maxX, maxY] = entry.part.bounds_mm;
    const [offsetX, offsetY] = placement.transform.translation;
    const angle = placement.transform.rotation_radians;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const corners: [number, number][] = [
      [minX, minY], [minX, maxY], [maxX, minY], [maxX, maxY]
    ];
    const transformed = corners.map(([x, y]) => {
      const mirroredX = placement.transform.mirrored ? -x : x;
      return [
        mirroredX * cos - y * sin + offsetX,
        mirroredX * sin + y * cos + offsetY
      ] as [number, number];
    });
    return [
      Math.min(bounds[0], ...transformed.map((point) => point[0])),
      Math.min(bounds[1], ...transformed.map((point) => point[1])),
      Math.max(bounds[2], ...transformed.map((point) => point[0])),
      Math.max(bounds[3], ...transformed.map((point) => point[1]))
    ];
  }, [Infinity, Infinity, -Infinity, -Infinity]);

  const canFitParts = Number.isFinite(placementBounds[0]);
  const focusBounds = viewMode === "parts" && canFitParts
    ? placementBounds
    : [0, 0, width, height] as [number, number, number, number];
  const focusWidth = Math.max(1, focusBounds[2] - focusBounds[0]);
  const focusHeight = Math.max(1, focusBounds[3] - focusBounds[1]);
  const focusPadding = Math.max(focusWidth, focusHeight) * (viewMode === "parts" && canFitParts ? 0.10 : 0.035);
  const viewWidth = (focusWidth + focusPadding * 2) / zoom;
  const viewHeight = (focusHeight + focusPadding * 2) / zoom;
  const viewCenterX = (focusBounds[0] + focusBounds[2]) / 2;
  const viewCenterY = (focusBounds[1] + focusBounds[3]) / 2;
  const sheetViewBox = [
    viewCenterX - viewWidth / 2,
    viewCenterY - viewHeight / 2,
    viewWidth,
    viewHeight
  ].join(" ");

  return <div className="relative flex min-h-[360px] min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-[#eef2f6] p-4 sm:p-7">
    <div className="pointer-events-none absolute inset-0 opacity-70" style={{ backgroundImage: "radial-gradient(#cbd5e1 0.8px, transparent 0.8px)", backgroundSize: "14px 14px" }}/>
    <div className="pointer-events-none absolute left-1/2 top-3 z-[1] -translate-x-1/2 rounded-full bg-white/80 px-3 py-1 text-[11px] font-medium tabular-nums text-slate-500">{width.toLocaleString("en-US")} mm</div>
    <div className="absolute right-3 top-3 z-10 flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm">
      <button type="button" onClick={() => { setViewMode("parts"); setZoom(1); }} disabled={!canFitParts} title="Zoom to placed parts" className={"rounded-lg px-2.5 py-2 text-[12px] font-semibold transition " + (viewMode === "parts" && canFitParts ? "bg-orange-50 text-orange-800" : "text-slate-600 hover:bg-slate-100 disabled:opacity-40")}>Fit parts</button>
      <button type="button" onClick={() => { setViewMode("sheet"); setZoom(1); }} title="Show the whole material sheet" className={"rounded-lg px-2.5 py-2 text-[12px] font-semibold transition " + (viewMode === "sheet" || !canFitParts ? "bg-orange-50 text-orange-800" : "text-slate-600 hover:bg-slate-100")}>Fit sheet</button>
      <span className="mx-1 h-5 w-px bg-slate-200"/>
      <button type="button" onClick={() => setZoom((value) => Math.max(0.5, value / 1.25))} title="Zoom out" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><ZoomOut size={15}/></button>
      <span className="w-10 text-center text-[11px] tabular-nums text-slate-600">{Math.round(zoom * 100)}%</span>
      <button type="button" onClick={() => setZoom((value) => Math.min(8, value * 1.25))} title="Zoom in" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><ZoomIn size={15}/></button>
    </div>
    <div className="absolute inset-4 flex min-h-0 min-w-0 items-center justify-center sm:inset-7">
      <svg width="100%" height="100%" viewBox={sheetViewBox} role="img" aria-label={(viewMode === "parts" && canFitParts ? "Placed parts on sheet" : "Full sheet layout") + " · " + width + " by " + height + " millimetres"} className="block h-full w-full min-h-0 min-w-0" preserveAspectRatio="xMidYMid meet">
      <rect x="0" y="0" width={width} height={height} fill="#fff" stroke="#cbd5e1" strokeWidth={Math.max(width, height) / 1000}/>
      {edgeMargin > 0 && edgeMargin * 2 < width && edgeMargin * 2 < height && <rect
        x={edgeMargin}
        y={edgeMargin}
        width={width - edgeMargin * 2}
        height={height - edgeMargin * 2}
        fill="none"
        stroke="#d69a53"
        strokeWidth={Math.max(width, height) / 1400}
        strokeDasharray={(Math.max(width, height) / 100) + " " + (Math.max(width, height) / 140)}
      />}
      <g transform={"translate(0 " + height + ") scale(1 -1)"}>
        {placements.map((placement, index) => {
          const entry = byId.get(placement.part_id);
          if (!entry) return null;
          const [x, y] = placement.transform.translation;
          const degrees = placement.transform.rotation_radians * 180 / Math.PI;
          return <g key={placement.part_id + "-" + placement.copy_index + "-" + index} transform={"translate(" + x + " " + y + ") rotate(" + degrees + ") " + (placement.transform.mirrored ? "scale(-1 1)" : "")}>
            <path d={partPath(entry.part)} fill={entry.color} fillOpacity="0.82" fillRule="evenodd" stroke={placement.part_id === selectedPartId ? "#f97316" : "#344255"} strokeWidth={placement.part_id === selectedPartId ? Math.max(width, height) / 900 : Math.max(width, height) / 1800} vectorEffect="non-scaling-stroke"/>
          </g>;
        })}
      </g>
      </svg>
    </div>
    {placements.length === 0 && <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
      <div className={"max-w-[560px] rounded-2xl px-5 py-4 text-center shadow-sm backdrop-blur-sm " + (parts.length ? "bg-white/95" : "bg-white/90")}>
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><Layers3 size={22}/></span>
        {parts.length > 0 ? <>
          <p className="mt-3 text-[18px] font-semibold text-slate-800">{parts.length} part shape(s) detected</p>
          <p className="mt-1 text-[14px] leading-relaxed text-slate-600">DXF geometry is loaded. Review the detected shapes, then run Nestbolt to place them on the sheet.</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {parts.slice(0, 6).map((part) => {
              const [minX, minY, maxX, maxY] = part.bounds_mm;
              const thumbWidth = Math.max(1, maxX - minX);
              const thumbHeight = Math.max(1, maxY - minY);
              return <div key={part.id} className="flex h-[58px] w-[72px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-1.5">
                <svg viewBox={minX + " " + (-maxY) + " " + thumbWidth + " " + thumbHeight} className="h-full w-full" preserveAspectRatio="xMidYMid meet">
                  <g transform="scale(1 -1)"><path d={partPath(part)} fill="#9bbce8" fillRule="evenodd" stroke="#52769f" strokeWidth={Math.max(thumbWidth, thumbHeight) * 0.008}/></g>
                </svg>
              </div>;
            })}
            {parts.length > 6 && <span className="self-center text-[12px] text-slate-500">+{parts.length - 6} more</span>}
          </div>
        </> : imported ? <>
          <p className="mt-3 text-[18px] font-semibold text-slate-700">No closed parts detected</p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-slate-600">The file was read, but no closed cut contours were found. Check open contours and layers in DXF Doctor.</p>
        </> : <>
          <p className="mt-3 text-[18px] font-semibold text-slate-700">Room for your next project</p>
          <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">Add drawings above to inspect geometry, then arrange parts on a sheet.</p>
        </>}
      </div>
    </div>}
    {placements.length > 0 && <div className="absolute bottom-4 left-4 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[13px] font-semibold text-slate-600 shadow-sm">
      {placements.length} placed on this sheet
    </div>}
  </div>;
}

function Field({
  label,
  value,
  onChange,
  min = 0,
  max = 100000,
  step = 1,
  suffix = "mm"
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  return <label className="block min-w-0 text-[14px] font-medium text-slate-600">
    {label}
    <span className="relative mt-1.5 block">
      <input type="number" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 pr-10 text-[16px] font-medium text-slate-800 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100"/>
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-medium text-slate-600">{suffix}</span>
    </span>
  </label>;
}

export default function NestingWorkspace({ initialFiles = [] }: { initialFiles?: File[] }) {
  const [files, setFiles] = useState<File[]>(() => [...initialFiles]);
  const [quantities, setQuantities] = useState<Record<string, number>>(() => Object.fromEntries(initialFiles.map((file) => [fileKey(file), 1])));
  const [partQuantities, setPartQuantities] = useState<Record<string, number>>({});
  const [importReport, setImportReport] = useState<NestResponse | null>(null);
  const [importing, setImporting] = useState(initialFiles.length > 0);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const importGenerationRef = useRef(0);
  const [width, setWidth] = useState(600);
  const [height, setHeight] = useState(600);
  const [maxSheets, setMaxSheets] = useState(10);
  const [spacing, setSpacing] = useState(1);
  const [edgeSpacing, setEdgeSpacing] = useState(1);
  const [seconds, setSeconds] = useState(10);
  const [rotation, setRotation] = useState<"quarter" | "step15" | "free" | "fixed">("quarter");
  const [engineMode, setEngineMode] = useState<"nestbolt" | "svgnest">("nestbolt");
  const [response, setResponse] = useState<NestResponse | null>(null);
  const [savedLayout, setSavedLayout] = useState<NestLayout | null>(null);
  const [keepExistingPlacements, setKeepExistingPlacements] = useState(false);
  const [placementAnchor, setPlacementAnchor] = useState<"none" | "bottom-left" | "bottom-right">("none");
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [svgNestResult, setSvgNestResult] = useState<SvgNestResult | null>(null);
  const [svgNestProgress, setSvgNestProgress] = useState<SvgNestProgress | null>(null);
  const [svgNestSheetIndex, setSvgNestSheetIndex] = useState(0);
  const [svgNestPreviewUrl, setSvgNestPreviewUrl] = useState<string | null>(null);
  const [useHoles, setUseHoles] = useState(true);
  const [exploreConcave, setExploreConcave] = useState(false);
  const [currentSheetId, setCurrentSheetId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [partSearch, setPartSearch] = useState("");
  const [partFilter, setPartFilter] = useState<"all" | "holes" | "no-holes">("all");
  const [activePartId, setActivePartId] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickPartType, setQuickPartType] = useState<"rectangle" | "circle" | "l-bracket" | "u-channel" | "i-beam">("rectangle");
  const [quickWidth, setQuickWidth] = useState(120);
  const [quickHeight, setQuickHeight] = useState(80);
  const [quickThickness, setQuickThickness] = useState(8);
  const [quickQuantity, setQuickQuantity] = useState(1);
  const quickPartCounterRef = useRef(0);
  const [progressSamples, setProgressSamples] = useState<Array<{elapsed: number; placed: number; sheets: number}>>([]);

  function clearResults(preserveLayout = true) {
    if (preserveLayout && response?.result?.layout) {
      setSavedLayout(response.result.layout);
    }
    setResponse(null);
    setProgress(null);
    setProgressSamples([]);
    setCurrentSheetId(null);
    setSvgNestResult(null);
    updateSvgNestPreview(undefined);
    setSvgNestProgress(null);
    setSvgNestSheetIndex(0);
  }

  function updateSvgNestPreview(svg: string | undefined) {
    setSvgNestPreviewUrl(svg
      ? URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }))
      : null);
  }

  useEffect(() => {
    return () => {
      if (svgNestPreviewUrl) URL.revokeObjectURL(svgNestPreviewUrl);
    };
  }, [svgNestPreviewUrl]);

  async function inspectDrawings(nextFiles: File[]) {
    const generation = ++importGenerationRef.current;
    if (nextFiles.length === 0) {
      setImportReport(null);
      setImporting(false);
      return;
    }

    setImporting(true);
    setImportReport(null);
    setError("");
    try {
      const inspected = await runNestbolt<NestResponse>("inspect", nextFiles);
      if (generation !== importGenerationRef.current) return;
      setImportReport(inspected);
      if (inspected.importError) setError(inspected.importError);
    } catch (cause) {
      if (generation !== importGenerationRef.current) return;
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (generation === importGenerationRef.current) setImporting(false);
    }
  }

  useEffect(() => {
    if (initialFiles.length === 0) return;
    const generation = ++importGenerationRef.current;
    void runNestbolt<NestResponse>("inspect", initialFiles)
      .then((inspected) => {
        if (generation !== importGenerationRef.current) return;
        setImportReport(inspected);
        if (inspected.importError) setError(inspected.importError);
      })
      .catch((cause: unknown) => {
        if (generation !== importGenerationRef.current) return;
        setError(cause instanceof Error ? cause.message : String(cause));
      })
      .finally(() => {
        if (generation === importGenerationRef.current) setImporting(false);
      });
    return () => {
      if (generation === importGenerationRef.current) importGenerationRef.current += 1;
    };
  }, [initialFiles]);

  function addFiles(incoming: FileList | File[]) {
    const candidates = Array.from(incoming).filter((file) => /\.(dxf|svg)$/i.test(file.name));
    const accepted = candidates.filter((file) => file.size <= 10 * 1024 * 1024);
    if (accepted.length !== candidates.length) {
      setError("Each DXF or SVG file must be 10 MB or smaller.");
      if (accepted.length === 0) return;
    }
    if (accepted.length === 0) {
      setError("Choose a DXF or SVG drawing to continue.");
      return;
    }

    const nextFiles = [...files];
    for (const file of accepted) {
      if (!nextFiles.some((item) => fileKey(item) === fileKey(file))) nextFiles.push(file);
    }
    if (nextFiles.length === files.length) return;

    setFiles(nextFiles);
    setQuantities((current) => {
      const next = { ...current };
      for (const file of accepted) next[fileKey(file)] ??= 1;
      return next;
    });
    clearResults();
    void inspectDrawings(nextFiles);
  }

  function removeFile(file: File) {
    const removedPartIds = (importReport?.library?.parts ?? []).filter((part) => part.source.startsWith(`${file.name}#`)).map((part) => part.id);
    setPartQuantities((current) => {
      const next = { ...current };
      for (const id of removedPartIds) delete next[id];
      return next;
    });
    const nextFiles = files.filter((item) => fileKey(item) !== fileKey(file));
    setFiles(nextFiles);
    setQuantities((current) => {
      const next = { ...current };
      delete next[fileKey(file)];
      return next;
    });
    clearResults(false);
    setSavedLayout(null);
    setKeepExistingPlacements(false);
    void inspectDrawings(nextFiles);
  }
  function addQuickPart() {
    const widthMm = Math.max(10, Math.min(5000, quickWidth));
    const heightMm = Math.max(10, Math.min(5000, quickHeight));
    const thicknessMm = Math.max(1, Math.min(Math.min(widthMm, heightMm) / 2, quickThickness));
    let geometry = "";

    if (quickPartType === "circle") {
      geometry = `<circle cx="${widthMm / 2}" cy="${widthMm / 2}" r="${widthMm / 2}"/>`;
    } else {
      let points: [number, number][];
      if (quickPartType === "rectangle") {
        points = [[0, 0], [widthMm, 0], [widthMm, heightMm], [0, heightMm]];
      } else if (quickPartType === "l-bracket") {
        points = [[0, 0], [widthMm, 0], [widthMm, thicknessMm], [thicknessMm, thicknessMm], [thicknessMm, heightMm], [0, heightMm]];
      } else if (quickPartType === "u-channel") {
        points = [[0, 0], [widthMm, 0], [widthMm, heightMm], [0, heightMm], [0, heightMm - thicknessMm], [widthMm - thicknessMm, heightMm - thicknessMm], [widthMm - thicknessMm, thicknessMm], [0, thicknessMm]];
      } else {
        const webLeft = (widthMm - thicknessMm) / 2;
        const webRight = webLeft + thicknessMm;
        points = [[0, 0], [widthMm, 0], [widthMm, thicknessMm], [webRight, thicknessMm], [webRight, heightMm - thicknessMm], [widthMm, heightMm - thicknessMm], [widthMm, heightMm], [0, heightMm], [0, heightMm - thicknessMm], [webLeft, heightMm - thicknessMm], [webLeft, thicknessMm], [0, thicknessMm]];
      }
      geometry = `<path d="M ${points.map(([x, y]) => `${x} ${y}`).join(" L ")} Z"/>`;
    }

    const drawingWidth = quickPartType === "circle" ? widthMm : widthMm;
    const drawingHeight = quickPartType === "circle" ? widthMm : heightMm;
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${drawingWidth}mm" height="${drawingHeight}mm" viewBox="0 0 ${drawingWidth} ${drawingHeight}">
  ${geometry}
</svg>`;
    quickPartCounterRef.current += 1;
    const file = new File([svg], `quick-${quickPartType}-${quickPartCounterRef.current}.svg`, { type: "image/svg+xml" });
    addFiles([file]);
    setQuantities((current) => ({ ...current, [fileKey(file)]: Math.max(1, Math.min(MAX_PART_QUANTITY, Math.floor(quickQuantity || 1))) }));
    setQuickAddOpen(false);
  }

  function clearFiles() {
    importGenerationRef.current += 1;
    setFiles([]);
    setQuantities({});
    setPartQuantities({});
    setImportReport(null);
    setImporting(false);
    clearResults(false);
    setSavedLayout(null);
    setKeepExistingPlacements(false);
    setError("");
  }

  async function run() {
    if (!files.length || busy) return;
    const keepLayout = engineMode === "nestbolt" && keepExistingPlacements
      ? savedLayout ?? response?.result?.layout ?? null
      : null;
    setBusy(true);
    setError("");
    try {
      if (engineMode === "nestbolt") {
        setResponse(null);
        setProgress(null);
        setProgressSamples([]);
        const result = await runNestbolt<NestResponse>("nest", files, {
          width_mm: width,
          height_mm: height,
          margin_mm: 0,
          max_sheets: maxSheets,
          spacing_mm: spacing,
          edge_spacing_mm: edgeSpacing,
          seconds,
          rotation,
          quantities: Object.fromEntries(files.map((file) => [file.name, quantities[fileKey(file)] ?? 1])),
          part_quantities: partQuantities,
          ...(keepLayout ? { keep: keepLayout } : {}),
          ...(placementAnchor !== "none" && !keepLayout ? { placement_anchor: placementAnchor } : {})
        }, (nextProgress) => {
          setProgress(nextProgress);
          setProgressSamples((current) => {
            const previous = current[current.length - 1];
            const placed = nextProgress.layout?.placements.length ?? previous?.placed ?? 0;
            const sheets = nextProgress.layout?.sheets.length ?? previous?.sheets ?? 0;
            if (previous && nextProgress.elapsedSeconds - previous.elapsed < 0.35 && previous.placed === placed && previous.sheets === sheets) return current;
            return [...current, { elapsed: nextProgress.elapsedSeconds, placed, sheets }].slice(-32);
          });
        });
        setResponse(result);
        if (result.result?.layout) setSavedLayout(result.result.layout);
        setCurrentSheetId(result.result?.layout.sheets[0]?.id ?? null);
        if (result.importError) setError(result.importError);
      } else {
        setSvgNestResult(null);
        updateSvgNestPreview(undefined);
        setSvgNestProgress(null);
        setSvgNestSheetIndex(0);

        // Reuse the local importer only to normalize DXF/SVG into closed polygons.
        // SVGnest receives polygon-only SVG and performs its own NFP/GA placement.
        const inspected = await runNestbolt<NestResponse>("inspect", files);
        if (!inspected.library || inspected.importError) {
          throw new Error(inspected.importError || "The local importer did not return a usable parts library.");
        }

        const prepared = buildSvgNestDocument(inspected.library, files, {
          widthMm: width,
          heightMm: height,
          partSpacingMm: spacing,
          edgeSpacingMm: edgeSpacing,
          maxSheets,
          seconds,
          rotations: rotation,
          quantities: Object.fromEntries(files.map((file) => [file.name, quantities[fileKey(file)] ?? 1])),
          partQuantities,
          useHoles,
          exploreConcave
        });

        const result = await runSvgNest(prepared.svg, {
          widthMm: width,
          heightMm: height,
          partSpacingMm: spacing,
          edgeSpacingMm: edgeSpacing,
          maxSheets,
          seconds,
          rotations: rotation,
          quantities: Object.fromEntries(files.map((file) => [file.name, quantities[fileKey(file)] ?? 1])),
          partQuantities,
          useHoles,
          exploreConcave
        }, setSvgNestProgress);

        setSvgNestResult(result);
        updateSvgNestPreview(result.sheets[0]);
        if (result.placed < result.total) {
          setError("SVGnest placed " + result.placed + " of " + result.total + " requested copies. The remaining parts did not fit within the configured sheet limit.");
        }
        if (result.timedOutWhileFinishing) {
          setError("SVGnest returned its best available layout, but its final worker calculation exceeded the drain window. Treat this result as provisional.");
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function exportSvgNestSheet() {
    const svg = svgNestResult?.sheets[svgNestSheetIndex];
    if (!svg) return;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nest-cnc-svgnest-sheet-" + (svgNestSheetIndex + 1) + ".svg";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function exportFile(format: "svg" | "dxf") {
    if (!response?.library || !response.request || !response.result) return;
    const sheetId = currentSheetId ?? response.result.layout.sheets[0]?.id;
    if (!sheetId) return;
    try {
      const drawing = await runNestbolt<string>("export", [], {
        library: response.library,
        request: response.request,
        layout: response.result.layout,
        sheetId,
        format
      });
      const blob = new Blob([drawing], { type: format === "svg" ? "image/svg+xml" : "application/dxf" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const sheetIndex = response.result.layout.sheets.findIndex((sheet) => sheet.id === sheetId);
      link.download = `nest-cnc-sheet-${Math.max(1, sheetIndex + 1)}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  function exportPdfReport() {
    if (!response?.library || !response.result) return;
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) {
      setError("Allow pop-ups to open the printable PDF report.");
      return;
    }

    const layout = response.result.layout;
    const library = response.library;
    const metrics = response.result.validation.metrics;
    const sheetsMarkup = layout.sheets.map((sheet, index) => {
      const placements = layout.placements.filter((placement) => placement.sheet_id === sheet.id);
      const placedMarkup = placements.map((placement) => {
        const part = library.parts.find((item) => item.id === placement.part_id);
        if (!part) return "";
        const [x, y] = placement.transform.translation;
        const degrees = placement.transform.rotation_radians * 180 / Math.PI;
        const mirror = placement.transform.mirrored ? " scale(-1 1)" : "";
        const color = palette[library.parts.findIndex((item) => item.id === part.id) % palette.length];
        return `<g transform="translate(${x} ${y}) rotate(${degrees})${mirror}"><path d="${partPath(part)}" fill="${color}" fill-opacity=".82" fill-rule="evenodd" stroke="#344255" stroke-width="1.2"/></g>`;
      }).join("");
      const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ${width} ${height}" role="img" aria-label="Sheet ${index + 1}"><rect width="${width}" height="${height}" fill="white" stroke="#cbd5e1" stroke-width="2"/><rect x="${edgeSpacing}" y="${edgeSpacing}" width="${Math.max(0, width - edgeSpacing * 2)}" height="${Math.max(0, height - edgeSpacing * 2)}" fill="none" stroke="#d69a53" stroke-width="1.2" stroke-dasharray="8 5"/><g transform="translate(0 ${height}) scale(1 -1)">${placedMarkup}</g></svg>`;
      return `<section class="sheet-page"><div class="sheet-heading"><h2>Sheet ${index + 1}</h2><span>${placements.length} parts placed</span></div><div class="sheet-drawing">${drawing}</div></section>`;
    }).join("");
    const partsMarkup = library.parts.map((part, index) => {
      const [minX, minY, maxX, maxY] = part.bounds_mm;
      const placed = layout.placements.filter((placement) => placement.part_id === part.id).length;
      return `<tr><td>Part ${index + 1}</td><td>${escapeHtml(part.source)}</td><td>${(maxX - minX).toFixed(1)} × ${(maxY - minY).toFixed(1)} mm</td><td>${Math.round(part.area_mm2).toLocaleString("en-US")} mm²</td><td>${partHoleCount(part)}</td><td>${placed}</td></tr>`;
    }).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>NEST CNC Nesting Report</title><style>
      *{box-sizing:border-box}body{font:14px Arial,sans-serif;color:#1f2937;margin:24px}h1{font-size:26px;margin:0 0 6px}h2{font-size:18px;margin:0}.muted{color:#64748b}.brand{color:#ea580c;font-weight:700;letter-spacing:2px;font-size:11px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:22px 0}.metric{border:1px solid #e2e8f0;border-radius:9px;padding:12px}.metric b{display:block;font-size:21px;margin-top:5px}table{width:100%;border-collapse:collapse;margin:18px 0 24px;font-size:12px}th,td{border:1px solid #e2e8f0;padding:8px;text-align:left}th{background:#f8fafc}.sheet-page{page-break-before:always;margin-top:24px}.sheet-heading{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.sheet-drawing{width:100%;border:1px solid #cbd5e1;padding:12px;background:#f8fafc}.sheet-drawing svg{max-height:240mm;object-fit:contain}.footer{border-top:1px solid #e2e8f0;padding-top:12px;color:#64748b;font-size:11px}@page{size:A4 landscape;margin:12mm}@media print{body{margin:0}.sheet-page{break-before:page}}
    </style></head><body>
      <div class="brand">NEST.CNC · PRODUCTION WORKSPACE</div><h1>Nesting job report</h1><div class="muted">${new Date().toLocaleString()} · ${width} × ${height} mm stock · ${response.result.elapsed_seconds.toFixed(2)} s search</div>
      <div class="metrics"><div class="metric">Requested parts<b>${metrics?.requested_parts ?? layout.placements.length}</b></div><div class="metric">Placed parts<b>${metrics?.placed_parts ?? layout.placements.length}</b></div><div class="metric">Sheets used<b>${metrics?.sheets_used ?? layout.sheets.length}</b></div><div class="metric">Material utilization<b>${metrics ? (metrics.utilization * 100).toFixed(1) + "%" : "—"}</b></div></div>
      <h2>Parts summary</h2><table><thead><tr><th>Part</th><th>Source file</th><th>Size</th><th>Area</th><th>Holes</th><th>Placed</th></tr></thead><tbody>${partsMarkup}</tbody></table>
      ${sheetsMarkup}
      <div class="footer">Generated locally by NEST.CNC. Verify CAM toolpaths, kerf and machine settings before cutting.</div>
    </body></html>`;
    reportWindow.document.open();
    reportWindow.document.write(html);
    reportWindow.document.close();
    reportWindow.focus();
    window.setTimeout(() => reportWindow.print(), 350);
  }

  const finalResult = response?.result;
  const nestboltLayout = finalResult?.layout ?? progress?.layout ?? null;
  const previewLayout = engineMode === "nestbolt" ? nestboltLayout : null;
  const previewSheet = currentSheetId ?? previewLayout?.sheets[0]?.id ?? null;
  const metrics = finalResult?.validation.metrics;
  const valid = finalResult?.validation.valid === true;
  const detectedParts = response?.library?.parts ?? importReport?.library?.parts ?? [];
  const selectedPartId = selectedPartId && detectedParts.some((part) => part.id === selectedPartId) ? activePartId : detectedParts[0]?.id ?? null;
  const requestedCopies = detectedParts.reduce((sum, part) => {
    const sourceFile = files.find((file) => part.source.startsWith(`${file.name}#`));
    const defaultQuantity = sourceFile ? quantities[fileKey(sourceFile)] ?? 1 : 1;
    return sum + (partQuantities[part.id] ?? defaultQuantity);
  }, 0);
  const filteredParts = detectedParts.filter((part) => {
    const holes = partHoleCount(part);
    const matchesFilter = partFilter === "all" || (partFilter === "holes" ? holes > 0 : holes === 0);
    const query = partSearch.trim().toLowerCase();
    return matchesFilter && (!query || part.id.toLowerCase().includes(query) || part.source.toLowerCase().includes(query));
  });
  const invalidQuantities = files.some((file) => {
    const quantity = quantities[fileKey(file)] ?? 1;
    return !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_PART_QUANTITY;
  }) || Object.values(partQuantities).some((quantity) => !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_PART_QUANTITY);
  const workspaceClass = expanded
    ? "fixed inset-3 z-50 grid h-auto min-h-0 grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl xl:grid-cols-[minmax(330px,23%)_minmax(0,1fr)_minmax(380px,26%)]"
    : "relative grid min-h-[680px] grid-cols-1 overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-sm xl:h-[calc(100vh-225px)] xl:min-h-[620px] xl:grid-cols-[minmax(330px,23%)_minmax(0,1fr)_minmax(380px,26%)]";

  const progressGraphPoints = useMemo(() => {
    if (progressSamples.length < 2) return "";
    const maxPlaced = Math.max(1, ...progressSamples.map((sample) => sample.placed));
    return progressSamples.map((sample, index) => {
      const x = (index / Math.max(1, progressSamples.length - 1)) * 280;
      const y = 42 - (sample.placed / maxPlaced) * 34;
      return `${x},${y}`;
    }).join(" ");
  }, [progressSamples]);
  const inProgressPlaced = progress?.layout?.placements.length ?? progressSamples[progressSamples.length - 1]?.placed ?? 0;
  const inProgressSheets = progress?.layout?.sheets.length ?? progressSamples[progressSamples.length - 1]?.sheets ?? 0;

  return <>
    {quickAddOpen && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setQuickAddOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="quick-add-title" className="w-full max-w-[460px] rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[12px] font-bold uppercase tracking-wider text-orange-600">Parts library</div>
            <h2 id="quick-add-title" className="mt-1 text-[21px] font-semibold text-slate-800">Quick Add Part</h2>
            <p className="mt-1 text-[13px] text-slate-500">Create a simple parametric profile and add it to this nesting job.</p>
          </div>
          <button type="button" onClick={() => setQuickAddOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close"><X size={17}/></button>
        </div>
        <label className="mt-5 block text-[13px] font-semibold text-slate-600">Part type
          <select value={quickPartType} onChange={(event) => setQuickPartType(event.target.value as typeof quickPartType)} className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] font-medium text-slate-800 outline-none focus:border-orange-400">
            <option value="rectangle">Rectangle plate</option>
            <option value="circle">Circle / disc</option>
            <option value="l-bracket">L bracket</option>
            <option value="u-channel">U channel</option>
            <option value="i-beam">I beam profile</option>
          </select>
        </label>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Field label={quickPartType === "circle" ? "Diameter" : "Width"} value={quickWidth} onChange={setQuickWidth} min={10} max={5000} step={1}/>
          {quickPartType !== "circle" && <Field label="Height" value={quickHeight} onChange={setQuickHeight} min={10} max={5000} step={1}/>}
          {quickPartType !== "rectangle" && quickPartType !== "circle" && <Field label="Wall / flange thickness" value={quickThickness} onChange={setQuickThickness} min={1} max={1000} step={0.5}/>}
          <label className="block text-[13px] font-medium text-slate-600">Copies
            <input type="number" min={1} max={MAX_PART_QUANTITY} value={quickQuantity} onChange={(event) => setQuickQuantity(Math.min(MAX_PART_QUANTITY, Math.max(1, Math.floor(Number(event.target.value) || 1))))} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[15px] font-medium text-slate-800 outline-none focus:border-orange-400"/>
          </label>
        </div>
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
          <div className="flex h-14 w-20 items-center justify-center rounded-lg border border-slate-200 bg-white">
            {quickPartType === "circle" ? <svg viewBox="0 0 100 100" className="h-12 w-12"><circle cx="50" cy="50" r="44" fill="#9bbce8" stroke="#52677f" strokeWidth="2"/></svg> :
              <svg viewBox="0 0 120 80" className="h-12 w-16" preserveAspectRatio="xMidYMid meet">
                {quickPartType === "rectangle" ? <rect x="3" y="3" width="114" height="74" fill="#9bbce8" stroke="#52677f" strokeWidth="2"/> :
                  quickPartType === "l-bracket" ? <path d="M3 3 H117 V20 H20 V77 H3 Z" fill="#9bbce8" stroke="#52677f" strokeWidth="2"/> :
                  quickPartType === "u-channel" ? <path d="M3 3 H117 V77 H3 V60 H100 V20 H3 Z" fill="#9bbce8" stroke="#52677f" strokeWidth="2"/> :
                  <path d="M3 3 H117 V18 H70 V62 H117 V77 H3 V62 H50 V18 H3 Z" fill="#9bbce8" stroke="#52677f" strokeWidth="2"/>}
              </svg>}
          </div>
          <div className="min-w-0 text-[12px] text-slate-600">
            <div className="font-semibold text-slate-800">Local SVG geometry</div>
            <p className="mt-0.5">Created in millimetres and added to the same parts list as imported files.</p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setQuickAddOpen(false)} className="h-10 rounded-lg border border-slate-200 px-4 text-[13px] font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
          <button type="button" onClick={addQuickPart} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-[13px] font-semibold text-white hover:bg-orange-600"><Plus size={15}/> Add part</button>
        </div>
      </section>
    </div>}
    <div className={workspaceClass}>
    <aside
      className={"flex min-h-[320px] min-w-0 flex-col border-b border-slate-200 bg-white transition xl:min-h-0 xl:border-b-0 xl:border-r " + (draggingFiles ? "bg-orange-50/30" : "")}
      onDragOver={(event) => { event.preventDefault(); setDraggingFiles(true); }}
      onDragLeave={(event) => { if (event.currentTarget === event.target) setDraggingFiles(false); }}
      onDrop={(event) => { event.preventDefault(); setDraggingFiles(false); addFiles(event.dataTransfer.files); }}
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[18px] font-semibold text-slate-800">Parts</h2>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[12px] font-semibold tabular-nums text-slate-600">{detectedParts.length}</span>
        </div>
        <label title="Add DXF or SVG files" className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition hover:bg-orange-50 hover:text-orange-700">
          <input className="sr-only" type="file" accept=".dxf,.svg" multiple onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }}/>
          <FileUp size={19}/>
        </label>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <label className={"flex min-h-[112px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-3 text-center transition " + (draggingFiles ? "border-orange-400 bg-orange-50" : "border-slate-300 bg-slate-50/40 hover:border-orange-300 hover:bg-orange-50/30")}>
          <input className="sr-only" type="file" accept=".dxf,.svg" multiple onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }}/>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-700"><FileUp size={21}/></span>
          <strong className="mt-2 text-[16px] font-semibold text-slate-800">{files.length ? "Add more DXF or SVG" : "Add DXF or SVG"}</strong>
          <span className="mt-0.5 text-[14px] text-slate-500">Drop files here · DXF or SVG</span>
          <span className="mt-1.5 text-[12px] text-slate-400">Multiple files · up to 10 MB each</span>
        </label>

        <button type="button" onClick={() => {
          const sampleSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="220mm" height="140mm" viewBox="0 0 220 140"><rect x="8" y="8" width="76" height="54" rx="7"/><path d="M105 12 H167 V68 H105 Z"/><circle cx="190" cy="40" r="24"/></svg>';
          addFiles([new File([sampleSvg], "nest-cnc-sample.svg", { type: "image/svg+xml" })]);
        }} className="flex w-full items-center justify-center gap-2 rounded-lg py-2 text-[13px] font-medium text-slate-500 transition hover:bg-slate-50 hover:text-orange-700">
          <Layers3 size={15}/> Open sample
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setQuickAddOpen(true)} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-orange-200 bg-orange-50 px-2 text-[13px] font-semibold text-orange-800 transition hover:bg-orange-100">
            <Plus size={15}/> Quick Add Part
          </button>
          <button type="button" onClick={() => { setPartSearch(""); setPartFilter("all"); setActivePartId(detectedParts[0]?.id ?? null); }} disabled={detectedParts.length === 0} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-2 text-[13px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40">
            <Circle size={14}/> Reset filters
          </button>
        </div>

        {(files.length > 0 || detectedParts.length > 0) && <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[15px] font-bold text-slate-800">Drawings & parts</div>
              <div className="mt-0.5 text-[12px] text-slate-500">{files.length} file(s) · {detectedParts.length} shape(s)</div>
            </div>
            <button type="button" onClick={clearFiles} disabled={files.length === 0} className="text-[13px] font-semibold text-slate-500 hover:text-rose-600 disabled:opacity-40">Clear all</button>
          </div>

          <label className="relative block">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
            <input value={partSearch} onChange={(event) => setPartSearch(event.target.value)} placeholder="Search parts or file name" className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-[14px] text-slate-700 outline-none focus:border-orange-300 focus:ring-2 focus:ring-orange-100"/>
          </label>
          <div className="flex flex-wrap gap-2">
            {([{value:"all",label:"All parts"},{value:"holes",label:"With holes"},{value:"no-holes",label:"No holes"}] as const).map((filter) => <button key={filter.value} type="button" onClick={() => setPartFilter(filter.value)} className={"rounded-lg border px-3 py-2 text-[12px] font-semibold transition " + (partFilter === filter.value ? "border-orange-200 bg-orange-50 text-orange-800" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}>{filter.label}</button>)}
          </div>

          {files.map((file) => {
            const key = fileKey(file);
            const quantity = quantities[key] ?? 1;
            const fileParts = filteredParts.filter((part) => part.source.startsWith(`${file.name}#`));
            const fileHasSearchMatch = !partSearch.trim() || file.name.toLowerCase().includes(partSearch.trim().toLowerCase());
            if (fileParts.length === 0 && !fileHasSearchMatch) return null;
            return <section key={key} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/80 px-3.5 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 shadow-sm"><FileUp size={18}/></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-bold text-slate-800" title={file.name}>{file.name}</div>
                  <div className="mt-0.5 text-[12px] text-slate-500">{(file.size / 1024).toFixed(1)} KB · {detectedParts.filter((part) => part.source.startsWith(`${file.name}#`)).length} part(s)</div>
                </div>
                <button type="button" aria-label={"Remove " + file.name} onClick={() => removeFile(file)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"><X size={18}/></button>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3.5 py-2.5">
                <label className="text-[12px] font-semibold text-slate-500">Default copies
                  <input type="text" inputMode="numeric" pattern="[0-9]*" aria-label={"Default quantity for " + file.name} value={quantity} onFocus={(event) => event.currentTarget.select()} onChange={(event) => {
                    const raw = event.target.value.replace(/[^0-9]/g, "");
                    const value = raw === "" ? 1 : Math.min(MAX_PART_QUANTITY, Math.max(1, Math.floor(Number(raw))));
                    setQuantities((current) => ({ ...current, [key]: value }));
                    clearResults();
                  }} className="ml-2 h-9 w-[76px] rounded-lg border border-slate-200 bg-white px-2 text-center text-[14px] font-bold tabular-nums text-slate-800 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"/>
                </label>
                <div className="ml-auto flex gap-1.5">
                  {[10, 100].map((step) => <button key={step} type="button" onClick={() => {
                    setQuantities((current) => ({ ...current, [key]: Math.min(MAX_PART_QUANTITY, (current[key] ?? 1) + step) }));
                    clearResults();
                  }} className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-bold text-slate-600 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-800">+{step}</button>)}
                </div>
              </div>

              <div className="space-y-2 p-2.5">
                {fileParts.map((part) => {
                  const detectedIndex = detectedParts.findIndex((item) => item.id === part.id);
                  const [minX, minY, maxX, maxY] = part.bounds_mm;
                  const partWidth = Math.max(1, maxX - minX);
                  const partHeight = Math.max(1, maxY - minY);
                  const holes = partHoleCount(part);
                  const partQuantity = partQuantities[part.id] ?? quantity;
                  const isSelected = selectedPartId === part.id;
                  return <div key={part.id} className={"flex min-w-0 items-center gap-3 rounded-xl border p-3 transition " + (isSelected ? "border-orange-300 bg-orange-50/60 shadow-sm" : "border-slate-200 bg-white hover:border-slate-300")}>
                    <button type="button" onClick={() => setActivePartId(part.id)} aria-pressed={isSelected} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <span className="flex h-[68px] w-[72px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white p-2">
                        <svg viewBox={minX + " " + (-maxY) + " " + partWidth + " " + partHeight} className="h-full w-full" preserveAspectRatio="xMidYMid meet">
                          <g transform="scale(1 -1)"><path d={partPath(part)} fill={palette[detectedIndex % palette.length]} fillRule="evenodd" stroke="#52677f" strokeWidth={Math.max(partWidth, partHeight) * 0.01}/></g>
                        </svg>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-bold text-slate-800">Part {detectedIndex + 1}</span>
                        <span className="mt-0.5 block text-[13px] font-medium tabular-nums text-slate-600">{partWidth.toFixed(1)} × {partHeight.toFixed(1)} mm</span>
                        <span className="mt-0.5 block truncate text-[12px] text-slate-500">{Math.round(part.area_mm2).toLocaleString("en-US")} mm² · {holes} hole(s)</span>
                        <span className="mt-0.5 block truncate text-[11px] text-slate-400">{part.source.split("#")[0]}</span>
                      </span>
                    </button>

                    <div className="grid w-[66px] shrink-0 grid-rows-[34px_30px] overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
                      <input type="text" inputMode="numeric" pattern="[0-9]*" value={partQuantity} aria-label={"Copies for part " + part.id} onFocus={(event) => event.currentTarget.select()} onChange={(event) => {
                        const raw = event.target.value.replace(/[^0-9]/g, "");
                        if (raw === "") return;
                        const nextQuantity = Math.min(MAX_PART_QUANTITY, Math.max(1, Math.floor(Number(raw) || 1)));
                        setPartQuantities((current) => ({ ...current, [part.id]: nextQuantity }));
                        clearResults();
                      }} onBlur={(event) => {
                        const nextQuantity = Math.min(MAX_PART_QUANTITY, Math.max(1, Math.floor(Number(event.currentTarget.value) || 1)));
                        setPartQuantities((current) => ({ ...current, [part.id]: nextQuantity }));
                      }} className="h-[34px] w-full border-0 bg-transparent px-1 text-center text-[16px] font-bold tabular-nums text-slate-800 outline-none focus:bg-orange-50"/>
                      <span className="grid grid-cols-2 border-t border-slate-200">
                        <button type="button" aria-label={"Decrease copies for part " + part.id} disabled={partQuantity <= 1} onClick={() => {
                          setPartQuantities((current) => ({ ...current, [part.id]: Math.max(1, (current[part.id] ?? quantity) - 1) }));
                          clearResults();
                        }} className="flex items-center justify-center border-r border-slate-200 text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35"><Minus size={15}/></button>
                        <button type="button" aria-label={"Increase copies for part " + part.id} disabled={partQuantity >= MAX_PART_QUANTITY} onClick={() => {
                          setPartQuantities((current) => ({ ...current, [part.id]: Math.min(MAX_PART_QUANTITY, (current[part.id] ?? quantity) + 1) }));
                          clearResults();
                        }} className="flex items-center justify-center text-slate-600 transition hover:bg-orange-50 hover:text-orange-700 disabled:cursor-not-allowed disabled:opacity-35"><Plus size={15}/></button>
                      </span>
                    </div>
                  </div>;
                })}
                {fileParts.length === 0 && <div className="rounded-lg bg-slate-50 px-3 py-4 text-center text-[13px] text-slate-500">No parts from this file match the current search or filter.</div>}
              </div>
            </section>;
          })}
          {filteredParts.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-[14px] text-slate-500">No parts match these filters.</div>}
        </div>}

        <div className="rounded-lg bg-slate-50 px-3 py-2.5 text-[12px] text-slate-500">
          {importing ? <span className="flex items-center gap-2"><LoaderCircle size={14} className="animate-spin text-orange-600"/> Reading drawing geometry…</span> :
            detectedParts.length > 0 ? <span className="flex items-center gap-2 text-emerald-700"><CheckCircle2 size={14}/> Geometry imported and ready</span> :
            importReport?.library ? <span className="flex items-center gap-2 text-amber-700"><TriangleAlert size={14}/> No closed parts detected</span> :
            files.length === 0 ? "CAD files stay on this device." : "Waiting for import…"}
          {error && <p role="alert" className="mt-2 break-words text-rose-700">{error}</p>}
        </div>
      </div>
    </aside>
    <section className="flex min-h-[520px] min-w-0 flex-col bg-[#f7f9fb] p-4 sm:p-6 xl:min-h-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[13px] font-bold tracking-[1.8px] text-slate-600">SHEET LAYOUT</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2">
            <h2 className="text-[29px] font-semibold tracking-[-.8px] text-slate-800 sm:text-[36px]">{width.toLocaleString("en-US")} × {height.toLocaleString("en-US")}</h2>
            <span className="text-[16px] font-medium text-slate-600">mm</span>
          </div>
          {previewLayout && <p className="mt-1 text-[14px] text-slate-600">{previewLayout.sheets.length} sheet(s) in current layout</p>}
        </div>
        <div className="flex items-center gap-2">
          {engineMode === "nestbolt" && finalResult && <div className="hidden rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-600 sm:block">
            {metrics?.placed_parts ?? finalResult.layout.placements.length} / {metrics?.requested_parts ?? requestedCopies} placed
          </div>}
          <button onClick={() => setExpanded((value) => !value)} title={expanded ? "Exit fullscreen" : "Expand workspace"} className="rounded-lg border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:border-orange-200 hover:text-orange-600">
            {expanded ? <Minimize2 size={17}/> : <Maximize2 size={17}/>}
          </button>
        </div>
      </div>

      {engineMode === "nestbolt" && previewLayout && previewLayout.sheets.length > 1 && <div className="mb-3 flex flex-wrap gap-2">
        {previewLayout.sheets.map((sheet, index) => <button key={sheet.id} onClick={() => setCurrentSheetId(sheet.id)} className={"rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition " + (previewSheet === sheet.id ? "border-orange-300 bg-orange-50 text-orange-800" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}>
          Sheet {index + 1}
        </button>)}
      </div>}
      {busy && engineMode === "nestbolt" && <section className="mb-3 rounded-xl border border-orange-100 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[13px] font-semibold text-slate-800">Live nesting progress</div>
            <div className="mt-0.5 text-[12px] text-slate-500">{inProgressPlaced} / {requestedCopies} placed · {inProgressSheets} sheet(s) · {progress?.elapsedSeconds.toFixed(1) ?? "0.0"} s</div>
          </div>
          <div className="text-[12px] font-semibold text-orange-700">{requestedCopies > 0 ? Math.round(inProgressPlaced / requestedCopies * 100) : 0}%</div>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{width: (requestedCopies > 0 ? Math.min(100, inProgressPlaced / requestedCopies * 100) : 0) + "%"}}/></div>
        {progressGraphPoints && <svg viewBox="0 0 280 48" role="img" aria-label="Parts placed over time" className="mt-2 h-12 w-full overflow-visible">
          <polyline points={progressGraphPoints} fill="none" stroke="#f97316" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>}
      </section>}
      {engineMode === "svgnest" && svgNestResult && svgNestResult.sheets.length > 1 && <div className="mb-3 flex flex-wrap gap-2">
        {svgNestResult.sheets.map((sheet, index) => <button key={index} onClick={() => { setSvgNestSheetIndex(index); updateSvgNestPreview(svgNestResult.sheets[index]); }} className={"rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition " + (svgNestSheetIndex === index ? "border-orange-300 bg-orange-50 text-orange-800" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}>
          Sheet {index + 1}
        </button>)}
      </div>}

      {engineMode === "svgnest" && svgNestResult ? (
        <div className="relative flex min-h-[360px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-[#eef2f6] p-4 sm:p-7">
          {svgNestPreviewUrl ? <img src={svgNestPreviewUrl} alt={"SVGnest sheet " + (svgNestSheetIndex + 1) + " layout"} className="relative block max-h-[58vh] w-full object-contain"/> : <div className="text-[14px] text-slate-500">Preparing SVGnest preview…</div>}
          <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[12px] font-semibold text-slate-600 shadow-sm">
            <span>{svgNestResult.placed} / {svgNestResult.total} placed</span>
            <span>·</span>
            <button onClick={() => void exportSvgNestSheet()} className="inline-flex items-center gap-1 text-orange-700 hover:text-orange-800"><ArrowDownToLine size={13}/> SVG</button>
          </div>
        </div>
      ) : (
        <SheetPreview parts={response?.library?.parts ?? importReport?.library?.parts ?? []} layout={engineMode === "nestbolt" ? previewLayout : null} sheetId={previewSheet} width={width} height={height} edgeMargin={edgeSpacing} imported={Boolean(importReport)} selectedPartId={selectedPartId}/>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-600">
        <span className="flex items-center gap-1.5"><ShieldCheck size={13} className="text-emerald-600"/> All CAD processing runs locally in your browser.</span>
        <span>Sheet limit: {maxSheets} · Edge margin: {edgeSpacing} mm · {engineMode === "nestbolt" ? "Nestbolt v0.3.0" : "SVGnest experimental"}</span>
      </div>

      {engineMode === "nestbolt" && finalResult && <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Requested", metrics?.requested_parts ?? requestedCopies],
          ["Placed", metrics?.placed_parts ?? finalResult.layout.placements.length],
          ["Sheets used", metrics?.sheets_used ?? finalResult.layout.sheets.length],
          ["Utilization", metrics ? (metrics.utilization * 100).toFixed(1) + "%" : "—"]
        ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
          <div className="text-[12px] font-medium text-slate-600">{label}</div>
          <div className="mt-0.5 text-[19px] font-semibold tabular-nums text-slate-800">{value}</div>
        </div>)}
      </div>}

      {engineMode === "nestbolt" && finalResult && <section className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="mb-2 text-[13px] font-semibold text-slate-700">Parts per sheet</div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {finalResult.layout.sheets.map((sheet, index) => <div key={sheet.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-[12px]">
            <span className="font-medium text-slate-600">Sheet {index + 1}</span>
            <strong className="tabular-nums text-slate-800">{finalResult.layout.placements.filter((placement) => placement.sheet_id === sheet.id).length} parts</strong>
          </div>)}
        </div>
      </section>}
      {engineMode === "nestbolt" && finalResult && <div className={"mt-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 " + (valid ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-rose-200 bg-rose-50 text-rose-900")}>
        {valid ? <CheckCircle2 size={16} className="mt-0.5 shrink-0"/> : <TriangleAlert size={16} className="mt-0.5 shrink-0"/>}
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold">{valid ? "Layout passed the engine validator" : "Layout validation found violations"}</div>
          <p className="mt-0.5 text-[13px] leading-relaxed">{valid ? "Search completed in " + finalResult.elapsed_seconds.toFixed(2) + " seconds. " + finalResult.parts_in_holes + " part(s) placed inside other parts' holes." : finalResult.validation.violations.map((item) => item.message).join(" ")}</p>
        </div>
        {valid && <div className="flex flex-wrap shrink-0 gap-1.5">
          <button onClick={() => void exportFile("svg")} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1.5 text-[12px] font-semibold hover:bg-emerald-100"><ArrowDownToLine size={12}/> SVG</button>
          <button onClick={() => void exportFile("dxf")} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1.5 text-[12px] font-semibold hover:bg-emerald-100"><ArrowDownToLine size={12}/> DXF</button>
          <button onClick={exportPdfReport} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1.5 text-[12px] font-semibold hover:bg-emerald-100"><FileText size={12}/> PDF report</button>
        </div>}
      </div>}
      {engineMode === "svgnest" && svgNestResult && <div className="mt-4 space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Requested", svgNestResult.total],
            ["Placed", svgNestResult.placed],
            ["Sheets used", svgNestResult.sheets.length],
            ["Reported efficiency", (svgNestResult.efficiency * 100).toFixed(1) + "%"]
          ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[12px] font-medium text-slate-600">{label}</div>
            <div className="mt-0.5 text-[19px] font-semibold tabular-nums text-slate-800">{value}</div>
          </div>)}
        </div>
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-950">
          <TriangleAlert size={16} className="mt-0.5 shrink-0"/>
          <div className="text-[13px] leading-relaxed">
            <strong>Experimental result — not independently validated.</strong> SVGnest placement score is shown here; run the same drawing through the Nestbolt validator and inspect the CAM toolpaths before cutting.
          </div>
        </div>
      </div>}
      {response?.result && svgNestResult && <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-[14px] font-semibold text-slate-800">Engine comparison</h3>
        <p className="mt-1 text-[12px] text-slate-500">Both runs use the current files and settings. SVGnest-reported efficiency uses its own scoring; compare placement counts and layouts as well as percentages.</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-[12px] font-semibold text-slate-700">Nestbolt</div>
            <div className="mt-1 text-[13px] text-slate-600">{response.result.validation.metrics?.placed_parts ?? response.result.layout.placements.length} placed · {response.result.layout.sheets.length} sheets</div>
            <div className="text-[13px] font-semibold text-slate-800">{response.result.validation.metrics ? (response.result.validation.metrics.utilization * 100).toFixed(1) + "% utilization" : "No utilization metric"}</div>
          </div>
          <div className="rounded-lg bg-orange-50/70 p-3">
            <div className="text-[12px] font-semibold text-orange-900">SVGnest</div>
            <div className="mt-1 text-[13px] text-orange-900">{svgNestResult.placed} placed · {svgNestResult.sheets.length} sheets</div>
            <div className="text-[13px] font-semibold text-orange-950">{(svgNestResult.efficiency * 100).toFixed(1)}% reported efficiency</div>
          </div>
        </div>
      </section>}

    </section>

    <aside className="flex min-h-[640px] min-w-0 flex-col border-t border-slate-200 bg-white xl:min-h-0 xl:border-l xl:border-t-0">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 className="text-[19px] font-semibold text-slate-800">Settings</h2>
        <SlidersHorizontal size={18} className="text-slate-600"/>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="mb-2 text-[13px] font-semibold text-slate-700">Nesting engine</div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setEngineMode("nestbolt")} className={"rounded-lg border px-2 py-2 text-[12px] font-semibold transition " + (engineMode === "nestbolt" ? "border-orange-300 bg-white text-orange-800 shadow-sm" : "border-slate-200 bg-transparent text-slate-600 hover:bg-white")}>Nestbolt v0.3.0</button>
            <button onClick={() => setEngineMode("svgnest")} className={"rounded-lg border px-2 py-2 text-[12px] font-semibold transition " + (engineMode === "svgnest" ? "border-orange-300 bg-white text-orange-800 shadow-sm" : "border-slate-200 bg-transparent text-slate-600 hover:bg-white")}>SVGnest · Experimental</button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{engineMode === "nestbolt" ? "Nestbolt v0.3.0 with independent validation, rational DXF SPLINE import and artwork-preserving SVG export." : "Experimental NFP + genetic algorithm. Same local DXF/SVG importer, SVG-only output, 250-copy limit."}</p>
        </section>
        <section>
          <div className="mb-3 flex items-center gap-2 text-[15px] font-semibold text-slate-700"><Layers3 size={17} className="text-slate-600"/> Material sheet</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Width" value={width} onChange={(value) => { setWidth(value); clearResults(); }} min={10}/>
            <Field label="Height" value={height} onChange={(value) => { setHeight(value); clearResults(); }} min={10}/>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              { label: "1,000 × 600", width: 1000, height: 600 },
              { label: "2,500 × 1,250", width: 2500, height: 1250 },
              { label: "3,000 × 1,500", width: 3000, height: 1500 },
              { label: "4 × 8 ft", width: 1219.2, height: 2438.4 },
              { label: "5 × 10 ft", width: 1524, height: 3048 }
            ].map((preset) => <button key={preset.label} onClick={() => { setWidth(preset.width); setHeight(preset.height); clearResults(); }} className={"rounded-lg border px-2.5 py-2 text-[13px] font-medium transition " + (width === preset.width && height === preset.height ? "border-orange-300 bg-orange-50 text-orange-800" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300")}>
              {preset.label}
            </button>)}
          </div>
          <div className="mt-4">
            <Field label="Maximum sheets" value={maxSheets} onChange={(value) => { setMaxSheets(Math.min(MAX_SHEETS, Math.max(1, Math.floor(value || 1)))); clearResults(); }} min={1} max={MAX_SHEETS} suffix="sheets"/>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">Nesting uses as many sheets as needed, up to this limit.</p>
          </div>
        </section>

        <section className="border-t border-slate-100 pt-5">
          <div className="mb-3 flex items-center gap-2 text-[15px] font-semibold text-slate-700"><SlidersHorizontal size={16} className="text-slate-600"/> Clearances</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Part gap" value={spacing} onChange={(value) => { setSpacing(value); clearResults(); }} step={0.1}/>
            <Field label="Edge margin" value={edgeSpacing} onChange={(value) => { setEdgeSpacing(value); clearResults(); }} step={0.1}/>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-600">Distance between parts and the sheet edge. Set kerf compensation in your CAM software.</p>
        </section>

        <section className="border-t border-slate-100 pt-5">
          <div className="mb-3 flex items-center gap-2 text-[15px] font-semibold text-slate-700"><RotateCw size={16} className="text-slate-600"/> Rotation & search</div>
          <label className="block text-[14px] font-medium text-slate-600">Allowed rotation
            <select value={rotation} onChange={(event) => { setRotation(event.target.value as typeof rotation); clearResults(); }} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[15px] font-medium text-slate-700 outline-none focus:border-orange-400">
              <option value="quarter">0°, 90°, 180°, 270°</option>
              <option value="step15">15° increments</option>
              <option value="free">Free rotation</option>
              <option value="fixed">Fixed at 0°</option>
            </select>
          </label>
          <div className="mt-3">
            <div className="mb-1.5 text-[13px] font-medium text-slate-600">Search budget</div>
            <div className="grid grid-cols-3 gap-1.5">
              {[{label:"Fast",seconds:5},{label:"Balanced",seconds:30},{label:"Max search",seconds:90}].map((preset) => <button key={preset.label} type="button" onClick={() => { setSeconds(preset.seconds); clearResults(); }} className={"rounded-lg border px-1.5 py-2 text-[11px] font-semibold transition " + (seconds === preset.seconds ? "border-orange-300 bg-orange-50 text-orange-800" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}>{preset.label}<span className="block mt-0.5 text-[10px] font-normal">{preset.seconds}s</span></button>)}
            </div>
            <div className="mt-2"><Field label="Custom search time" value={seconds} onChange={(value) => { setSeconds(Math.min(300, Math.max(1, Math.floor(value || 1)))); clearResults(); }} min={1} max={300} suffix="sec"/></div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">These presets change the search time budget, not the nesting algorithm.</p>
          </div>
        </section>

        {engineMode === "nestbolt" && <section className="border-t border-slate-100 pt-5">
          <div className="mb-3 flex items-center gap-2 text-[15px] font-semibold text-slate-700"><Layers3 size={16} className="text-slate-600"/> v0.3 layout tools</div>
          <label className="flex items-start gap-2.5 text-[13px] text-slate-700">
            <input
              type="checkbox"
              checked={keepExistingPlacements}
              disabled={!(savedLayout || response?.result?.layout)}
              onChange={(event) => {
                const checked = event.target.checked;
                setKeepExistingPlacements(checked);
                if (checked) setPlacementAnchor("none");
              }}
              className="mt-0.5 h-4 w-4 accent-orange-500"
            />
            <span>
              <strong>Keep existing placements</strong>
              <span className="mt-0.5 block text-[12px] leading-relaxed text-slate-500">Add drawings or increase quantities and run again. Existing parts stay fixed while new copies are nested around them.</span>
            </span>
          </label>
          <label className="mt-3 block text-[13px] font-medium text-slate-700">Anchor completed layout
            <select
              value={placementAnchor}
              disabled={keepExistingPlacements}
              onChange={(event) => { setPlacementAnchor(event.target.value as typeof placementAnchor); clearResults(); }}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] font-medium text-slate-700 outline-none focus:border-orange-400 disabled:cursor-not-allowed disabled:bg-slate-100"
            >
              <option value="none">Best position (default)</option>
              <option value="bottom-left">Bottom-left</option>
              <option value="bottom-right">Bottom-right</option>
            </select>
          </label>
          <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">Anchoring shifts a plain rectangular sheet after nesting. Imported outlines and sheets with defects remain in place. Keep mode and anchoring are mutually exclusive.</p>
          <p className="mt-2 text-[12px] leading-relaxed text-slate-500">Supported SVG score lines, engraving, text and colours are preserved in SVG exports. The preview focuses on cut contours.</p>
        </section>}
        {engineMode === "svgnest" && <section className="border-t border-slate-100 pt-5">
          <div className="mb-3 text-[15px] font-semibold text-slate-700">SVGnest options</div>
          <label className="flex items-start gap-2.5 text-[13px] text-slate-700">
            <input type="checkbox" checked={useHoles} onChange={(event) => { setUseHoles(event.target.checked); clearResults(); }} className="mt-0.5 h-4 w-4 accent-orange-500"/>
            <span><strong>Part-in-part nesting</strong><span className="mt-0.5 block text-[12px] leading-relaxed text-slate-500">Try placing smaller parts inside holes. This may increase calculation time.</span></span>
          </label>
          <label className="mt-3 flex items-start gap-2.5 text-[13px] text-slate-700">
            <input type="checkbox" checked={exploreConcave} onChange={(event) => { setExploreConcave(event.target.checked); clearResults(); }} className="mt-0.5 h-4 w-4 accent-orange-500"/>
            <span><strong>Explore concave areas</strong><span className="mt-0.5 block text-[12px] leading-relaxed text-slate-500">Can find tighter positions, but upstream warns it may reduce placement robustness.</span></span>
          </label>
        </section>}
      </div>

      <div className="border-t border-slate-200 bg-white px-5 py-4">
        {busy && <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2">
          <div className="flex items-center justify-between gap-3 text-[13px]"><span className="font-semibold text-slate-700">{engineMode === "nestbolt" ? "Optimizing with Nestbolt" : "Optimizing with SVGnest"}</span><span className="tabular-nums text-slate-600">{engineMode === "nestbolt" ? (progress ? progress.elapsedSeconds.toFixed(1) + " s" : "Preparing…") : (svgNestProgress ? svgNestProgress.elapsedSeconds.toFixed(1) + " s" : "Preparing…")}</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: engineMode === "nestbolt" ? (progress ? Math.min(100, progress.elapsedSeconds / Math.max(seconds, 1) * 100) + "%" : "5%") : (svgNestProgress ? Math.max(5, Math.min(100, svgNestProgress.progress * 100)) + "%" : "5%") }}/></div>
          {engineMode === "svgnest" && svgNestProgress?.placed !== undefined && <div className="mt-1.5 text-[11px] text-slate-600">{svgNestProgress.placed} / {svgNestProgress.total} placed in best result so far.</div>}
        </div>}
        {engineMode === "svgnest" && <p className="mb-2 text-[11px] leading-relaxed text-amber-800">Experimental run limit: 250 requested copies. SVGnest produces SVG only and does not run the independent Nestbolt validator.</p>}
        <button disabled={!files.length || busy || importing || invalidQuantities || width < 10 || height < 10 || maxSheets < 1 || seconds < 1 || edgeSpacing < 0 || spacing < 0} onClick={() => void run()} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-[15px] font-semibold text-white shadow-sm shadow-orange-200 transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? <LoaderCircle size={16} className="animate-spin"/> : <Play size={16}/>}
          {busy ? (engineMode === "nestbolt" ? "Nestbolt is optimizing..." : "SVGnest is optimizing...") : (engineMode === "nestbolt" ? "Run Nestbolt" : "Run SVGnest")}
        </button>
        <div className="mt-2 text-center text-[12px] text-slate-600">
          {files.length ? requestedCopies.toLocaleString("en-US") + " requested part copies · up to " + maxSheets + " sheets" : "Add drawings to start a nesting job"}
        </div>
      </div>
    </aside>
  </div>
  </>;
}
