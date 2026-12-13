"use client";

import { useMemo, useState } from "react";
import { ArrowDownToLine, CheckCircle2, FileUp, Layers3, LoaderCircle, Maximize2, Minimize2, Play, RotateCw, ShieldCheck, SlidersHorizontal, Trash2, TriangleAlert, X } from "lucide-react";
import { runNestbolt, type EngineProgress, type NestLayout, type NestLibraryPart, type NestResponse } from "@/lib/nesting/engine-client";

const palette = ["#e7a34f", "#6e9dbf", "#8db88a", "#c58eb6", "#d68f72", "#8e9bd0", "#b5a16f", "#75aaa8"];
const MAX_PART_QUANTITY = 1000;

function fileKey(file: File) {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

function partPath(part: NestLibraryPart) {
  const polygons = part.components?.length ? part.components : [part.polygon];
  return polygons.flatMap((polygon) => [polygon.outer, ...(polygon.holes ?? [])])
    .map((ring) => ring.map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x} ${y}`).join(" ") + " Z")
    .join(" ");
}

function SheetPreview({
  parts,
  layout,
  sheetId,
  width,
  height,
  edgeMargin
}: {
  parts: NestLibraryPart[];
  layout: NestLayout | null;
  sheetId: string | null;
  width: number;
  height: number;
  edgeMargin: number;
}) {
  const byId = useMemo(() => new Map(parts.map((part, index) => [part.id, { part, color: palette[index % palette.length] }])), [parts]);
  const placements = layout && sheetId
    ? layout.placements.filter((placement) => placement.sheet_id === sheetId)
    : [];

  return <div className="relative flex min-h-[360px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-[#eef2f6] p-4 sm:p-7">
    <div className="pointer-events-none absolute inset-0 opacity-70" style={{ backgroundImage: "radial-gradient(#cbd5e1 0.8px, transparent 0.8px)", backgroundSize: "14px 14px" }}/>
    <svg viewBox={"0 0 " + width + " " + height} role="img" aria-label={"Sheet layout " + width + " by " + height + " millimetres"} className="relative block w-full" style={{ aspectRatio: width + " / " + height, maxHeight: "min(58vh, 640px)" }} preserveAspectRatio="xMidYMid meet">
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
            <path d={partPath(entry.part)} fill={entry.color} fillOpacity="0.82" fillRule="evenodd" stroke="#344255" strokeWidth={Math.max(width, height) / 1800} vectorEffect="non-scaling-stroke"/>
          </g>;
        })}
      </g>
    </svg>
    {placements.length === 0 && <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="max-w-[300px] rounded-2xl bg-white/90 px-6 py-5 text-center shadow-sm backdrop-blur-sm">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500"><Layers3 size={24}/></span>
        <p className="mt-3 text-[16px] font-semibold text-slate-700">Room for your next project</p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">Add drawings, set quantities and arrange parts on a sheet.</p>
      </div>
    </div>}
    {placements.length > 0 && <div className="absolute bottom-4 left-4 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-slate-600 shadow-sm">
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
  return <label className="block min-w-0 text-[12px] font-medium text-slate-500">
    {label}
    <span className="relative mt-1.5 block">
      <input type="number" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 pr-10 text-[14px] font-medium text-slate-800 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100"/>
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-medium text-slate-400">{suffix}</span>
    </span>
  </label>;
}

export default function NestingWorkspace() {
  const [files, setFiles] = useState<File[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [width, setWidth] = useState(600);
  const [height, setHeight] = useState(600);
  const [maxSheets, setMaxSheets] = useState(10);
  const [spacing, setSpacing] = useState(1);
  const [edgeSpacing, setEdgeSpacing] = useState(1);
  const [seconds, setSeconds] = useState(10);
  const [rotation, setRotation] = useState<"quarter" | "step15" | "free" | "fixed">("quarter");
  const [response, setResponse] = useState<NestResponse | null>(null);
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [currentSheetId, setCurrentSheetId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function addFiles(incoming: FileList | File[]) {
    const accepted = Array.from(incoming).filter((file) => /\.(dxf|svg)$/i.test(file.name));
    setFiles((current) => {
      const next = [...current];
      for (const file of accepted) {
        if (!next.some((item) => fileKey(item) === fileKey(file))) next.push(file);
      }
      return next;
    });
    setQuantities((current) => {
      const next = { ...current };
      for (const file of accepted) next[fileKey(file)] ??= 1;
      return next;
    });
    setResponse(null);
    setError("");
  }

  function removeFile(file: File) {
    setFiles((current) => current.filter((item) => fileKey(item) !== fileKey(file)));
    setQuantities((current) => {
      const next = { ...current };
      delete next[fileKey(file)];
      return next;
    });
    setResponse(null);
  }

  async function run() {
    if (!files.length || busy) return;
    setBusy(true);
    setError("");
    setResponse(null);
    setProgress(null);
    try {
      const result = await runNestbolt<NestResponse>("nest", files, {
        width_mm: width,
        height_mm: height,
        margin_mm: 0,
        max_sheets: maxSheets,
        spacing_mm: spacing,
        edge_spacing_mm: edgeSpacing,
        seconds,
        rotation,
        quantities: Object.fromEntries(files.map((file) => [file.name, quantities[fileKey(file)] ?? 1]))
      }, setProgress);
      setResponse(result);
      setCurrentSheetId(result.result?.layout.sheets[0]?.id ?? null);
      if (result.importError) setError(result.importError);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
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

  const finalResult = response?.result;
  const previewLayout = finalResult?.layout ?? progress?.layout ?? null;
  const previewSheet = currentSheetId ?? previewLayout?.sheets[0]?.id ?? null;
  const metrics = finalResult?.validation.metrics;
  const valid = finalResult?.validation.valid === true;
  const requestedCopies = files.reduce((sum, file) => sum + (quantities[fileKey(file)] ?? 1), 0);
  const invalidQuantities = files.some((file) => {
    const quantity = quantities[fileKey(file)] ?? 1;
    return !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_PART_QUANTITY;
  });
  const workspaceClass = expanded
    ? "fixed inset-3 z-50 grid h-auto min-h-0 grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl xl:grid-cols-[minmax(0,1fr)_380px]"
    : "relative grid min-h-[680px] grid-cols-1 overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-sm xl:h-[calc(100vh-245px)] xl:min-h-[580px] xl:grid-cols-[minmax(0,1fr)_380px]";

  return <div className={workspaceClass}>
    <section className="flex min-h-[520px] min-w-0 flex-col bg-[#f7f9fb] p-4 sm:p-6 xl:min-h-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold tracking-[1.8px] text-slate-400">SHEET LAYOUT</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2">
            <h2 className="text-[25px] font-semibold tracking-[-.8px] text-slate-800 sm:text-[29px]">{width.toLocaleString("en-US")} × {height.toLocaleString("en-US")}</h2>
            <span className="text-[14px] font-medium text-slate-500">mm</span>
          </div>
          {previewLayout && <p className="mt-1 text-[12px] text-slate-500">{previewLayout.sheets.length} sheet(s) in current layout</p>}
        </div>
        <div className="flex items-center gap-2">
          {finalResult && <div className="hidden rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600 sm:block">
            {metrics?.placed_parts ?? finalResult.layout.placements.length} / {metrics?.requested_parts ?? requestedCopies} placed
          </div>}
          <button onClick={() => setExpanded((value) => !value)} title={expanded ? "Exit fullscreen" : "Expand workspace"} className="rounded-lg border border-slate-200 bg-white p-2.5 text-slate-500 transition hover:border-orange-200 hover:text-orange-600">
            {expanded ? <Minimize2 size={17}/> : <Maximize2 size={17}/>}
          </button>
        </div>
      </div>

      {previewLayout && previewLayout.sheets.length > 1 && <div className="mb-3 flex flex-wrap gap-2">
        {previewLayout.sheets.map((sheet, index) => <button key={sheet.id} onClick={() => setCurrentSheetId(sheet.id)} className={"rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition " + (previewSheet === sheet.id ? "border-orange-300 bg-orange-50 text-orange-800" : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50")}>
          Sheet {index + 1}
        </button>)}
      </div>}

      <SheetPreview parts={response?.library?.parts ?? []} layout={previewLayout} sheetId={previewSheet} width={width} height={height} edgeMargin={edgeSpacing}/>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5"><ShieldCheck size={13} className="text-emerald-600"/> All CAD processing runs locally in your browser.</span>
        <span>Sheet limit: {maxSheets} · Edge margin: {edgeSpacing} mm</span>
      </div>

      {finalResult && <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Requested", metrics?.requested_parts ?? requestedCopies],
          ["Placed", metrics?.placed_parts ?? finalResult.layout.placements.length],
          ["Sheets used", metrics?.sheets_used ?? finalResult.layout.sheets.length],
          ["Utilization", metrics ? (metrics.utilization * 100).toFixed(1) + "%" : "—"]
        ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
          <div className="text-[10px] font-medium text-slate-400">{label}</div>
          <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-slate-800">{value}</div>
        </div>)}
      </div>}

      {finalResult && <div className={"mt-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 " + (valid ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-rose-200 bg-rose-50 text-rose-900")}>
        {valid ? <CheckCircle2 size={16} className="mt-0.5 shrink-0"/> : <TriangleAlert size={16} className="mt-0.5 shrink-0"/>}
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-semibold">{valid ? "Layout passed the engine validator" : "Layout validation found violations"}</div>
          <p className="mt-0.5 text-[11px] leading-relaxed">{valid ? "Search completed in " + finalResult.elapsed_seconds.toFixed(2) + " seconds. " + finalResult.parts_in_holes + " part(s) placed inside other parts' holes." : finalResult.validation.violations.map((item) => item.message).join(" ")}</p>
        </div>
        {valid && <div className="flex shrink-0 gap-1.5">
          <button onClick={() => void exportFile("svg")} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1.5 text-[10px] font-semibold hover:bg-emerald-100"><ArrowDownToLine size={12}/> SVG</button>
          <button onClick={() => void exportFile("dxf")} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1.5 text-[10px] font-semibold hover:bg-emerald-100"><ArrowDownToLine size={12}/> DXF</button>
        </div>}
      </div>}
      {error && <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12px] text-rose-900"><TriangleAlert size={15} className="mt-0.5 shrink-0"/><span>{error}</span></div>}
    </section>

    <aside className="flex min-h-[640px] min-w-0 flex-col border-t border-slate-200 bg-white xl:min-h-0 xl:border-l xl:border-t-0">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 className="text-[17px] font-semibold text-slate-800">Settings</h2>
        <SlidersHorizontal size={18} className="text-slate-400"/>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
        <section>
          <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-slate-700"><Layers3 size={17} className="text-slate-400"/> Material sheet</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Width" value={width} onChange={(value) => { setWidth(value); setResponse(null); }} min={10}/>
            <Field label="Height" value={height} onChange={(value) => { setHeight(value); setResponse(null); }} min={10}/>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              { label: "1,000 × 600", width: 1000, height: 600 },
              { label: "2,500 × 1,250", width: 2500, height: 1250 },
              { label: "3,000 × 1,500", width: 3000, height: 1500 }
            ].map((preset) => <button key={preset.label} onClick={() => { setWidth(preset.width); setHeight(preset.height); setResponse(null); }} className={"rounded-lg border px-2.5 py-2 text-[11px] font-medium transition " + (width === preset.width && height === preset.height ? "border-orange-300 bg-orange-50 text-orange-800" : "border-slate-200 bg-white text-slate-500 hover:border-slate-300")}>
              {preset.label}
            </button>)}
          </div>
          <div className="mt-4">
            <Field label="Maximum sheets" value={maxSheets} onChange={(value) => { setMaxSheets(Math.min(MAX_SHEETS, Math.max(1, Math.floor(value || 1)))); setResponse(null); }} min={1} max={MAX_SHEETS} suffix="sheets"/>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">Nesting uses as many sheets as needed, up to this limit.</p>
          </div>
        </section>

        <section className="border-t border-slate-100 pt-5">
          <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-slate-700"><SlidersHorizontal size={16} className="text-slate-400"/> Clearances</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Part gap" value={spacing} onChange={(value) => { setSpacing(value); setResponse(null); }} step={0.1}/>
            <Field label="Edge margin" value={edgeSpacing} onChange={(value) => { setEdgeSpacing(value); setResponse(null); }} step={0.1}/>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-400">Distance between parts and the sheet edge. Set kerf compensation in your CAM software.</p>
        </section>

        <section className="border-t border-slate-100 pt-5">
          <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-slate-700"><RotateCw size={16} className="text-slate-400"/> Rotation & search</div>
          <label className="block text-[12px] font-medium text-slate-500">Allowed rotation
            <select value={rotation} onChange={(event) => { setRotation(event.target.value as typeof rotation); setResponse(null); }} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13px] font-medium text-slate-700 outline-none focus:border-orange-400">
              <option value="quarter">0°, 90°, 180°, 270°</option>
              <option value="step15">15° increments</option>
              <option value="free">Free rotation</option>
              <option value="fixed">Fixed at 0°</option>
            </select>
          </label>
          <div className="mt-3">
            <Field label="Search time" value={seconds} onChange={(value) => { setSeconds(Math.min(300, Math.max(1, Math.floor(value || 1))); setResponse(null); }} min={1} max={300} suffix="sec"/>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">More time can improve the layout, depending on drawing complexity.</p>
          </div>
        </section>

        <section className="border-t border-slate-100 pt-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-700"><FileUp size={16} className="text-slate-400"/> Input drawings</div>
            <span className="text-[10px] text-slate-400">{files.length} file(s)</span>
          </div>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-[12px] font-semibold text-slate-600 transition hover:border-orange-300 hover:bg-orange-50/50">
            <input className="sr-only" type="file" accept=".dxf,.svg" multiple onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }}/>
            <FileUp size={15}/> Add DXF / SVG drawings
          </label>
          {files.length > 0 ? <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-2">
              <span className="text-[11px] font-semibold text-slate-600">Files ({files.length})</span>
              <button onClick={() => { setFiles([]); setQuantities({}); setResponse(null); }} className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-rose-600"><Trash2 size={12}/> Clear</button>
            </div>
            <div className="max-h-[280px] divide-y divide-slate-100 overflow-y-auto">
              {files.map((file) => {
                const key = fileKey(file);
                const quantity = quantities[key] ?? 1;
                return <div key={key} className="grid grid-cols-[minmax(0,1fr)_78px_24px] items-center gap-2 px-3 py-2.5">
                  <div className="min-w-0"><div className="truncate text-[11px] font-medium text-slate-700" title={file.name}>{file.name}</div><div className="mt-0.5 text-[10px] text-slate-400">{(file.size / 1024).toFixed(1)} KB</div></div>
                  <label className="text-[10px] font-medium text-slate-400">Qty
                    <input type="number" min={1} max={MAX_PART_QUANTITY} step={1} inputMode="numeric" aria-label={"Quantity for " + file.name} value={quantity} onChange={(event) => {
                      const raw = event.target.value;
                      const value = raw === "" ? 0 : Math.min(MAX_PART_QUANTITY, Math.max(0, Math.floor(Number(raw))));
                      setQuantities((current) => ({ ...current, [key]: value }));
                      setResponse(null);
                    }} onBlur={() => setQuantities((current) => ({ ...current, [key]: Math.min(MAX_PART_QUANTITY, Math.max(1, current[key] || 1)) }))} className="mt-1 h-8 w-full rounded-md border border-slate-200 px-2 text-[12px] font-semibold text-slate-700 outline-none focus:border-orange-400"/>
                  </label>
                  <button aria-label={"Remove " + file.name} onClick={() => removeFile(file)} className="mt-3 rounded-md p-1 text-slate-300 hover:bg-slate-100 hover:text-rose-600"><X size={13}/></button>
                </div>;
              })}
            </div>
            <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-[10px] leading-relaxed text-slate-400">Quantity applies to every closed part detected inside each drawing. Max {MAX_PART_QUANTITY} per file.</div>
          </div> : <p className="mt-2 text-[11px] leading-relaxed text-slate-400">Add drawings to see each file and set its required quantity.</p>}
        </section>
      </div>

      <div className="border-t border-slate-200 bg-white px-5 py-4">
        {busy && <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2">
          <div className="flex items-center justify-between gap-3 text-[11px]"><span className="font-semibold text-slate-700">Optimizing layout</span><span className="tabular-nums text-slate-500">{progress ? progress.elapsedSeconds.toFixed(1) + " s" : "Preparing..."}</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: progress ? Math.min(100, progress.elapsedSeconds / Math.max(seconds, 1) * 100) + "%" : "5%" }}/></div>
        </div>}
        <button disabled={!files.length || busy || invalidQuantities || width < 10 || height < 10 || maxSheets < 1 || seconds < 1 || edgeSpacing < 0 || spacing < 0} onClick={() => void run()} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-[13px] font-semibold text-white shadow-sm shadow-orange-200 transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? <LoaderCircle size={16} className="animate-spin"/> : <Play size={16}/>}
          {busy ? "Nesting in progress..." : "Run nesting"}
        </button>
        <div className="mt-2 text-center text-[10px] text-slate-400">
          {files.length ? requestedCopies.toLocaleString("en-US") + " requested file copies · up to " + maxSheets + " sheets" : "Add drawings to start a nesting job"}
        </div>
      </div>
    </aside>
  </div>;
}
}