"use client";

import { useMemo, useRef, useState, type MouseEvent } from "react";
import {
  AlertCircle, ArrowRight, Check, Download, FilePlus2, FileUp, Maximize2,
  Minus, Plus, Ruler, Scan, Trash2, X
} from "lucide-react";
import {
  runNestbolt,
  type NestLibraryPart,
  type NestPolygon,
  type NestResponse
} from "@/lib/nesting/engine-client";

type UnitMode = "mm" | "in";
type Point = [number, number];
type Bounds = [number, number, number, number];

function polygonsFor(part: NestLibraryPart): NestPolygon[] {
  return part.components && part.components.length > 0 ? part.components : [part.polygon];
}

function ringPath(points: Point[]) {
  if (points.length < 3) return "";
  return "M " + points.map((point) => point[0] + " " + point[1]).join(" L ") + " Z";
}

function polygonPath(polygon: NestPolygon) {
  return [polygon.outer, ...(polygon.holes ?? [])].map(ringPath).filter(Boolean).join(" ");
}

function boundsFor(parts: NestLibraryPart[]): Bounds {
  if (!parts.length) return [0, 0, 100, 100];
  return parts.reduce<Bounds>((bounds, part) => [
    Math.min(bounds[0], part.bounds_mm[0]),
    Math.min(bounds[1], part.bounds_mm[1]),
    Math.max(bounds[2], part.bounds_mm[2]),
    Math.max(bounds[3], part.bounds_mm[3])
  ], [Infinity, Infinity, -Infinity, -Infinity]);
}

function ringLength(points: Point[]) {
  if (points.length < 2) return 0;
  let length = 0;
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index];
    const b = points[(index + 1) % points.length];
    length += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return length;
}

function partCutLength(part: NestLibraryPart) {
  return polygonsFor(part).reduce((sum, polygon) => {
    return sum + ringLength(polygon.outer) + (polygon.holes ?? []).reduce((holesSum, hole) => holesSum + ringLength(hole), 0);
  }, 0);
}

function partHoleCount(part: NestLibraryPart) {
  return polygonsFor(part).reduce((sum, polygon) => sum + (polygon.holes?.length ?? 0), 0);
}

function fmt(value: number, decimals = 1) {
  return value.toLocaleString("en-US", { maximumFractionDigits: decimals });
}

function formatLength(mm: number, unit: UnitMode) {
  return fmt(unit === "mm" ? mm : mm / 25.4, 2) + " " + unit;
}

function formatArea(mm2: number, unit: UnitMode) {
  return fmt(unit === "mm" ? mm2 : mm2 / (25.4 * 25.4), 1) + " " + (unit === "mm" ? "mm²" : "in²");
}

function partsAsSvg(parts: NestLibraryPart[]) {
  const bounds = boundsFor(parts);
  const width = Math.max(1, bounds[2] - bounds[0]);
  const height = Math.max(1, bounds[3] - bounds[1]);
  const padding = Math.max(width, height) * 0.025;
  const minX = bounds[0] - padding;
  const minY = bounds[1] - padding;
  const viewWidth = width + padding * 2;
  const viewHeight = height + padding * 2;
  const geometry = parts.flatMap((part) => polygonsFor(part).map((polygon) => (
    '<path d="' + polygonPath(polygon) + '" fill="#000" fill-rule="evenodd"/>'
  ))).join("");
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + viewWidth + 'mm" height="' + viewHeight + 'mm" viewBox="' +
    minX + " " + minY + " " + viewWidth + " " + viewHeight + '">' +
    '<g transform="translate(0 ' + (bounds[1] + bounds[3]) + ') scale(1 -1)">' + geometry + '</g></svg>';
}

function belongsToFile(part: NestLibraryPart, fileName: string) {
  return part.source === fileName || part.source.startsWith(fileName + "#") || part.source.startsWith(fileName + ":");
}

function PartThumbnail({ part, selected }: { part: NestLibraryPart; selected: boolean }) {
  const bounds = part.bounds_mm;
  const width = Math.max(0.001, bounds[2] - bounds[0]);
  const height = Math.max(0.001, bounds[3] - bounds[1]);
  const padding = Math.max(width, height) * 0.06;
  return (
    <svg viewBox={(bounds[0] - padding) + " " + (bounds[1] - padding) + " " + (width + padding * 2) + " " + (height + padding * 2)} className="h-[76px] w-[100px] shrink-0 rounded-lg border border-slate-200 bg-slate-50">
      <g transform={"translate(0 " + (bounds[1] + bounds[3]) + ") scale(1 -1)"}>
        {polygonsFor(part).map((polygon, index) => (
          <path key={index} d={polygonPath(polygon)} fill={selected ? "#a9cafa" : "#d8dee8"} fillRule="evenodd" stroke={selected ? "#3279d5" : "#738096"} strokeWidth={Math.max(width, height) * 0.007} />
        ))}
      </g>
    </svg>
  );
}

export default function DxfViewerWorkspace({
  onOpenDoctor,
  onQuote,
  onNestParts
}: {
  onOpenDoctor: () => void;
  onQuote: () => void;
  onNestParts: (file: File) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const filesRef = useRef<File[]>([]);
  const generationRef = useRef(0);
  const [activeFileName, setActiveFileName] = useState("");
  const [report, setReport] = useState<NestResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unit, setUnit] = useState<UnitMode>("mm");
  const [selectedPartIds, setSelectedPartIds] = useState<string[]>([]);
  const [activePartId, setActivePartId] = useState("");
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState<{ x: number; y: number } | null>(null);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<Point[]>([]);
  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  async function addFiles(incoming: FileList | File[]) {
    const accepted = Array.from(incoming).filter((file) => /\.dxf$/i.test(file.name));
    if (!accepted.length) {
      setError("Please choose one or more DXF files.");
      return;
    }

    const next = [...filesRef.current];
    for (const file of accepted) {
      if (!next.some((existing) => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified)) {
        next.push(file);
      }
    }
    if (next.length === filesRef.current.length) return;

    const targetName = accepted[accepted.length - 1].name;
    filesRef.current = next;
    setFiles(next);
    setActiveFileName(targetName);
    setReport(null);
    setError("");
    setBusy(true);
    setSelectedPartIds([]);
    setActivePartId("");
    setCenter(null);
    setZoom(1);
    const generation = ++generationRef.current;

    try {
      const result = await runNestbolt<NestResponse>("inspect", next);
      if (generation !== generationRef.current) return;
      setReport(result);
      const imported = result.library?.parts ?? [];
      const currentFileParts = imported.filter((part) => belongsToFile(part, targetName));
      setSelectedPartIds(imported.map((part) => part.id));
      setActivePartId(currentFileParts[0]?.id ?? "");
      if (result.importError) setError(result.importError);
    } catch (cause) {
      if (generation !== generationRef.current) return;
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (generation === generationRef.current) setBusy(false);
    }
  }

  function clearFiles() {
    generationRef.current += 1;
    filesRef.current = [];
    setFiles([]);
    setActiveFileName("");
    setReport(null);
    setError("");
    setSelectedPartIds([]);
    setActivePartId("");
    setCenter(null);
    setZoom(1);
    setBusy(false);
  }

  const allParts = report?.library?.parts ?? [];
  const activeFile = activeFileName || files[0]?.name || "";
  const parts = useMemo(() => allParts.filter((part) => belongsToFile(part, activeFile)), [allParts, activeFile]);
  const activeReport = report?.reports.find((item) => item.file === activeFile);
  const unitsPerDrawingUnit = activeReport?.report.units?.mm_per_unit ?? 1;
  const bounds = useMemo(() => boundsFor(parts), [parts]);
  const drawingWidth = Math.max(1, bounds[2] - bounds[0]);
  const drawingHeight = Math.max(1, bounds[3] - bounds[1]);
  const fitCenter = { x: (bounds[0] + bounds[2]) / 2, y: (bounds[1] + bounds[3]) / 2 };
  const viewCenter = center ?? fitCenter;
  const viewWidth = drawingWidth * 1.18 / zoom;
  const viewHeight = drawingHeight * 1.18 / zoom;
  const viewMinX = viewCenter.x - viewWidth / 2;
  const viewMinY = viewCenter.y - viewHeight / 2;
  const viewBox = [viewMinX, viewMinY, viewWidth, viewHeight].join(" ");
  const gridStep = Math.pow(10, Math.floor(Math.log10(Math.max(drawingWidth, drawingHeight) / 90 || 1)));
  const totalArea = parts.reduce((sum, part) => sum + part.area_mm2, 0);
  const totalCutLength = parts.reduce((sum, part) => sum + partCutLength(part), 0);
  const totalHoles = parts.reduce((sum, part) => sum + partHoleCount(part), 0);
  const selectedCount = parts.filter((part) => selectedPartIds.includes(part.id)).length;
  const measuredLength = measurePoints.length === 2
    ? Math.hypot(measurePoints[1][0] - measurePoints[0][0], measurePoints[1][1] - measurePoints[0][1])
    : null;

  function focusPart(part: NestLibraryPart) {
    const b = part.bounds_mm;
    setCenter({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 });
    setZoom(2.1);
    setActivePartId(part.id);
  }

  function handleCanvasClick(event: MouseEvent<SVGSVGElement>) {
    if (!measureMode || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = viewMinX + ((event.clientX - rect.left) / rect.width) * viewWidth;
    const y = viewCenter.y + (0.5 - (event.clientY - rect.top) / rect.height) * viewHeight;
    setMeasurePoints((current) => current.length >= 2 ? [[x, y]] : [...current, [x, y]]);
  }

  function downloadPartSvg(part: NestLibraryPart, index: number) {
    const blob = new Blob([partsAsSvg([part])], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "CNC-" + String(index + 1).padStart(3, "0") + ".svg";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function nestSelectedParts() {
    const selected = parts.filter((part) => selectedPartIds.includes(part.id));
    if (!selected.length) return;
    const svg = partsAsSvg(selected);
    const file = new File([svg], "selected-dxf-parts.svg", { type: "image/svg+xml" });
    onNestParts(file);
  }

  function toggleMeasurement() {
    setMeasureMode((current) => !current);
    setMeasurePoints([]);
  }

  return (
    <div
      className="space-y-4"
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false); }}
      onDrop={(event) => { event.preventDefault(); setDragging(false); void addFiles(event.dataTransfer.files); }}
    >
      <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
        <div className="flex min-h-[54px] flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3 py-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            {files.map((file) => (
              <button
                key={file.name + file.size}
                onClick={() => { setActiveFileName(file.name); setActivePartId(""); setCenter(null); setZoom(1); setMeasurePoints([]); }}
                className={"flex max-w-[240px] items-center gap-2 rounded-lg px-3 py-2 text-[14px] font-semibold transition " + (activeFile === file.name ? "border-b-2 border-blue-600 bg-white text-slate-900" : "text-slate-500 hover:bg-white")}
                title={file.name}
              >
                <span className="truncate">{file.name}</span>
                {activeFile === file.name && <span className="text-[12px] text-slate-400">{parts.length}</span>}
              </button>
            ))}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-[14px] font-semibold text-slate-600 hover:bg-white">
              <input className="sr-only" type="file" accept=".dxf" multiple onChange={(event) => { if (event.target.files) void addFiles(event.target.files); event.target.value = ""; }}/>
              <FilePlus2 size={15}/> Add files
            </label>
          </div>
          {files.length > 0 && <button onClick={clearFiles} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-[13px] font-semibold text-slate-500 hover:bg-white hover:text-rose-600"><Trash2 size={13}/> Clear</button>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px]">
            <div className="flex items-center gap-2 font-semibold text-slate-800"><Scan size={16} className="text-slate-500"/>{activeFile || "No file selected"}</div>
            <div><span className="text-slate-500">Parts</span> <strong className="ml-1 tabular-nums">{parts.length}</strong></div>
            <div><span className="text-slate-500">Holes</span> <strong className="ml-1 tabular-nums">{totalHoles}</strong></div>
            <div><span className="text-slate-500">Area</span> <strong className="ml-1 tabular-nums">{formatArea(totalArea, unit)}</strong></div>
            <div><span className="text-slate-500">Cut length*</span> <strong className="ml-1 tabular-nums">{formatLength(totalCutLength, unit)}</strong></div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={onOpenDoctor} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-[13px] font-semibold text-slate-700 hover:bg-slate-50"><AlertCircle size={14}/> Clean & repair</button>
            <div className="flex h-9 items-center rounded-lg border border-slate-200 p-0.5">
              <button onClick={() => setUnit("mm")} className={"h-full rounded-md px-2 text-[13px] font-bold " + (unit === "mm" ? "bg-blue-50 text-blue-700" : "text-slate-500")}>mm</button>
              <button onClick={() => setUnit("in")} className={"h-full rounded-md px-2 text-[13px] font-bold " + (unit === "in" ? "bg-blue-50 text-blue-700" : "text-slate-500")}>in</button>
            </div>
            <button onClick={onQuote} className="h-9 rounded-lg border border-slate-200 px-3 text-[13px] font-semibold text-slate-700 hover:bg-slate-50">Quote</button>
            <button onClick={nestSelectedParts} disabled={selectedCount === 0} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-[13px] font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">Nest {selectedCount} part{selectedCount === 1 ? "" : "s"} <ArrowRight size={13}/></button>
          </div>
        </div>

        {activeReport?.report.units && (!activeReport.report.units.declared || activeReport.report.units.possible_inches) && (
          <div className="flex items-start gap-2 border-b border-amber-100 bg-amber-50 px-4 py-2.5 text-[13px] leading-relaxed text-amber-900">
            <AlertCircle size={15} className="mt-0.5 shrink-0"/>
            <span>{activeReport.report.units.declared ? "The importer detected a possible inch-based drawing. Verify the scale before production." : "The DXF does not explicitly declare drawing units. Confirm whether the geometry is in millimeters or inches before using dimensions."} Displayed geometry is normalized to millimeters by the importer.</span>
          </div>
        )}

        <div className="grid min-h-[580px] lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="border-b border-slate-200 bg-slate-50/70 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="text-[14px] font-bold text-slate-800">Detected parts</div>
              <span className="text-[13px] tabular-nums text-slate-500">{selectedCount} / {parts.length}</span>
            </div>
            <div className="flex items-center gap-4 border-b border-slate-200 px-4 py-2.5 text-[13px] font-semibold text-slate-600">
              <button onClick={() => setSelectedPartIds((current) => [...new Set([...current, ...parts.map((part) => part.id)])])} className="hover:text-blue-700">Select all</button>
              <button onClick={() => setSelectedPartIds((current) => current.filter((id) => !parts.some((part) => part.id === id)))} className="hover:text-blue-700">Deselect all</button>
            </div>
            <div className="max-h-[580px] space-y-2 overflow-y-auto p-2.5">
              {parts.map((part, index) => {
                const selected = selectedPartIds.includes(part.id);
                const width = part.bounds_mm[2] - part.bounds_mm[0];
                const height = part.bounds_mm[3] - part.bounds_mm[1];
                return (
                  <div key={part.id} className={"rounded-xl border bg-white p-2.5 transition " + (activePartId === part.id ? "border-blue-300 shadow-sm" : "border-slate-200")}>
                    <div className="flex items-start gap-2.5">
                      <button onClick={() => focusPart(part)} className="rounded-lg text-left" title="Focus this part">
                        <PartThumbnail part={part} selected={selected}/>
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1">
                          <div className="truncate text-[14px] font-bold text-slate-800">CNC-{String(index + 1).padStart(3, "0")}</div>
                          <input aria-label={"Select part " + (index + 1)} type="checkbox" checked={selected} onChange={() => setSelectedPartIds((current) => selected ? current.filter((id) => id !== part.id) : [...current, part.id])} className="mt-0.5 h-4 w-4 accent-blue-600"/>
                        </div>
                        <div className="mt-1 text-[13px] tabular-nums text-slate-600">{formatLength(width, unit)} × {formatLength(height, unit)}</div>
                        <div className="mt-0.5 text-[13px] tabular-nums text-slate-500">{formatArea(part.area_mm2, unit)}</div>
                        <div className="mt-2 flex items-center gap-2">
                          <button onClick={() => focusPart(part)} className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 px-2 text-[12px] font-semibold text-slate-600 hover:bg-slate-50"><Scan size={12}/> Open</button>
                          <button onClick={() => downloadPartSvg(part, index)} title="Download this part as SVG" className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"><Download size={13}/></button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              {report && parts.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-[13px] leading-relaxed text-slate-500">No closed parts were detected in this drawing. Open contours may need repair in DXF Doctor.</div>}
            </div>
          </aside>

          <section className="relative min-w-0 bg-white">
            <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm">
              <button onClick={toggleMeasurement} title="Measure distance" className={"flex h-9 w-9 items-center justify-center rounded-lg " + (measureMode ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100")}><Ruler size={16}/></button>
              <span className="mx-1 h-5 w-px bg-slate-200"/>
              <button onClick={() => setZoom((current) => Math.max(0.2, current / 1.25))} title="Zoom out" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><Minus size={16}/></button>
              <span className="w-10 text-center text-[12px] tabular-nums text-slate-600">{Math.round(zoom * 100)}%</span>
              <button onClick={() => setZoom((current) => Math.min(8, current * 1.25))} title="Zoom in" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><Plus size={16}/></button>
              <span className="mx-1 h-5 w-px bg-slate-200"/>
              <button onClick={() => { setCenter(null); setZoom(1); setMeasurePoints([]); }} title="Fit drawing" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><Maximize2 size={16}/></button>
              <button onClick={() => { setCenter(null); setZoom(1); setActivePartId(""); setMeasurePoints([]); }} title="Reset view" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><Scan size={16}/></button>
            </div>

            {parts.length > 0 ? (
              <svg ref={svgRef} viewBox={viewBox} preserveAspectRatio="xMidYMid meet" onClick={handleCanvasClick} className={"h-[580px] w-full touch-pan-y " + (measureMode ? "cursor-crosshair" : "cursor-default")}>
                <defs>
                  <pattern id="dxf-grid" patternUnits="userSpaceOnUse" width={gridStep} height={gridStep}>
                    <path d={"M " + gridStep + " 0 L 0 0 0 " + gridStep} fill="none" stroke="#e9edf2" strokeWidth={gridStep * 0.025}/>
                  </pattern>
                </defs>
                <rect x={viewMinX} y={viewMinY} width={viewWidth} height={viewHeight} fill="#fbfcfd"/>
                <rect x={viewMinX} y={viewMinY} width={viewWidth} height={viewHeight} fill="url(#dxf-grid)"/>
                <g transform={"translate(0 " + (viewCenter.y * 2) + ") scale(1 -1)"}>
                  {parts.map((part) => {
                    const selected = selectedPartIds.includes(part.id);
                    return polygonsFor(part).map((polygon, index) => (
                      <path
                        key={part.id + "-" + index}
                        d={polygonPath(polygon)}
                        fill={selected ? "#8db8f4" : "#d8dee8"}
                        fillOpacity={selected ? 0.68 : 0.35}
                        fillRule="evenodd"
                        stroke={activePartId === part.id ? "#175bb6" : selected ? "#477fc4" : "#8994a5"}
                        strokeWidth={Math.max(drawingWidth, drawingHeight) * (activePartId === part.id ? 0.0023 : 0.0015)}
                        vectorEffect="non-scaling-stroke"
                        onClick={(event) => { event.stopPropagation(); setActivePartId(part.id); }}
                      />
                    ));
                  })}
                  {measurePoints.length > 0 && <g>
                    <circle cx={measurePoints[0][0]} cy={measurePoints[0][1]} r={Math.max(drawingWidth, drawingHeight) * 0.006} fill="#f97316"/>
                    {measurePoints.length === 2 && <>
                      <line x1={measurePoints[0][0]} y1={measurePoints[0][1]} x2={measurePoints[1][0]} y2={measurePoints[1][1]} stroke="#f97316" strokeWidth={Math.max(drawingWidth, drawingHeight) * 0.003} strokeDasharray="4 3"/>
                      <circle cx={measurePoints[1][0]} cy={measurePoints[1][1]} r={Math.max(drawingWidth, drawingHeight) * 0.006} fill="#f97316"/>
                    </>}
                  </g>}
                </g>
              </svg>
            ) : (
              <div className="flex h-[580px] flex-col items-center justify-center px-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><FileUp size={24}/></div>
                <h3 className="mt-4 text-[16px] font-semibold text-slate-700">{busy ? "Reading DXF geometry…" : "Open a DXF drawing"}</h3>
                <p className="mt-1 max-w-[320px] text-[13px] leading-relaxed text-slate-500">Drop a DXF file here or use Add files. Geometry is imported locally in your browser.</p>
                <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-blue-700">
                  <input className="sr-only" type="file" accept=".dxf" multiple onChange={(event) => { if (event.target.files) void addFiles(event.target.files); event.target.value = ""; }}/>
                  <FileUp size={14}/> Browse DXF
                </label>
              </div>
            )}

            <div className="flex min-h-[40px] flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2 text-[12px] text-slate-500">
              <span>{measureMode ? (measuredLength === null ? "Click two points to measure distance" : "Distance: " + formatLength(measuredLength, unit)) : activePartId ? "Part selected · click another part to inspect it" : "Click a part to select it and view its geometry."}</span>
              <span>{parts.length ? (parts.length + " detected part(s)") : "DXF Viewer"}</span>
            </div>
          </section>
        </div>
      </section>

      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[14px] text-rose-900"><AlertCircle size={16} className="mt-0.5 shrink-0"/><span>{error}</span><button onClick={() => setError("")} className="ml-auto"><X size={14}/></button></div>}

      {busy && <div className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-[13px] font-medium text-blue-800"><span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-700"/>{files.length} drawing(s) · importing geometry locally…</div>}

      {activeReport?.report.units && (
        <p className="px-1 text-[12px] text-slate-500">
          Import scale: {fmt(unitsPerDrawingUnit, 4)} mm per source unit. *Cut length is estimated from imported contours. Part SVG export and Nesting handoff use polygonized contours, so curves may be approximated; keep the original DXF when exact source-entity fidelity is required.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[13px] text-slate-600">
        <span className="inline-flex items-center gap-2"><Check size={14} className="text-emerald-600"/> DXF files are processed locally in this browser. Source drawings are not uploaded.</span>
        <button onClick={clearFiles} disabled={!files.length} className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-rose-600 disabled:opacity-40"><Trash2 size={13}/> Clear workspace</button>
      </div>
      {dragging && <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-blue-600/10 p-6"><div className="rounded-2xl border-2 border-dashed border-blue-500 bg-white px-10 py-8 text-center shadow-xl"><FileUp size={32} className="mx-auto text-blue-600"/><div className="mt-3 text-[18px] font-semibold text-slate-800">Drop DXF files to open</div></div></div>}
    </div>
  );
}
