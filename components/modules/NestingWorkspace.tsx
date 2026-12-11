"use client";

import { useMemo, useState } from "react";
import { ArrowDownToLine, CheckCircle2, FileUp, LoaderCircle, Play, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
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
  height
}: {
  parts: NestLibraryPart[];
  layout: NestLayout;
  sheetId: string;
  width: number;
  height: number;
}) {
  const byId = useMemo(() => new Map(parts.map((part, index) => [part.id, { part, color: palette[index % palette.length] }])), [parts]);
  const placements = layout.placements.filter((placement) => placement.sheet_id === sheetId);

  return <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-3 sm:p-5">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Nesting layout preview" className="mx-auto block max-h-[620px] w-full" style={{ aspectRatio: `${width} / ${height}` }}>
      <g transform={`translate(0 ${height}) scale(1 -1)`}>
        <rect x="0" y="0" width={width} height={height} fill="#fff" stroke="#64748b" strokeWidth={Math.max(width, height) / 900}/>
        {placements.map((placement, index) => {
          const entry = byId.get(placement.part_id);
          if (!entry) return null;
          const [x, y] = placement.transform.translation;
          const degrees = placement.transform.rotation_radians * 180 / Math.PI;
          return <g key={`${placement.part_id}-${placement.copy_index}-${index}`} transform={`translate(${x} ${y}) rotate(${degrees}) ${placement.transform.mirrored ? "scale(-1 1)" : ""}`}>
            <path d={partPath(entry.part)} fill={entry.color} fillOpacity="0.82" fillRule="evenodd" stroke="#344255" strokeWidth={Math.max(width, height) / 1800} vectorEffect="non-scaling-stroke"/>
          </g>;
        })}
      </g>
    </svg>
  </div>;
}

export default function NestingWorkspace() {
  const [files, setFiles] = useState<File[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [width, setWidth] = useState(600);
  const [height, setHeight] = useState(400);
  const [margin, setMargin] = useState(5);
  const [spacing, setSpacing] = useState(1);
  const [edgeSpacing, setEdgeSpacing] = useState(1);
  const [seconds, setSeconds] = useState(10);
  const [rotation, setRotation] = useState<"quarter" | "step15" | "free" | "fixed">("quarter");
  const [response, setResponse] = useState<NestResponse | null>(null);
  const [progress, setProgress] = useState<EngineProgress | null>(null);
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
        margin_mm: margin,
        spacing_mm: spacing,
        edge_spacing_mm: edgeSpacing,
        seconds,
        rotation,
        quantities: Object.fromEntries(files.map((file) => [file.name, quantities[fileKey(file)] ?? 1]))
      }, setProgress);
      setResponse(result);
      if (result.importError) setError(result.importError);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function exportFile(format: "svg" | "dxf") {
    if (!response?.library || !response.request || !response.result) return;
    const sheetId = response.result.layout.sheets[0]?.id;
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
      link.download = `nest-cnc-sheet-1.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  const finalResult = response?.result;
  const liveLayout = progress?.layout;
  const previewLayout = finalResult?.layout ?? liveLayout;
  const previewSheet = previewLayout?.sheets[0]?.id;
  const metrics = finalResult?.validation.metrics;
  const importBlocked = Boolean(response?.importError);
  const valid = finalResult?.validation.valid === true;

  return <div className="space-y-5">
    <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-[16px] font-semibold">New nesting job</h2><p className="mt-1 text-[13px] text-slate-500">Arrange imported parts on a fixed sheet with the local Nestbolt engine.</p></div>
        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700"><ShieldCheck size={14}/> Local WebAssembly engine</span>
      </div>

      <label className="mt-5 flex min-h-[135px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-5 py-6 text-center transition hover:border-orange-300 hover:bg-orange-50/40">
        <input className="sr-only" type="file" accept=".dxf,.svg" multiple onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }}/>
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-100 text-orange-600"><FileUp size={20}/></span>
        <span className="mt-3 text-[14px] font-semibold">Choose DXF or SVG part drawings</span>
        <span className="mt-1 text-[12px] text-slate-500">Closed contours become parts. You can import more than one file.</span>
      </label>

      {files.length > 0 && <div className="mt-4 overflow-hidden rounded-xl border border-[var(--line)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
          <div><span className="text-[12px] font-semibold">Input files ({files.length})</span><p className="mt-0.5 text-[11px] text-slate-400">Set how many copies to nest from each drawing.</p></div>
          <button onClick={() => { setFiles([]); setQuantities({}); setResponse(null); }} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-rose-600"><Trash2 size={13}/> Clear</button>
        </div>
        <div className="divide-y divide-slate-100">{files.map((file) => {
          const key = fileKey(file);
          const quantity = quantities[key] ?? 1;
          return <div key={key} className="grid grid-cols-[minmax(0,1fr)_104px_34px] items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_130px_36px]">
            <div className="min-w-0"><div className="truncate text-[12px] font-medium">{file.name}</div><div className="mt-0.5 text-[11px] text-slate-400">{(file.size / 1024).toFixed(1)} KB</div></div>
            <label className="text-[10px] font-semibold text-slate-500">Quantity
              <input type="number" min="1" max={MAX_PART_QUANTITY} step="1" inputMode="numeric" aria-label={`Quantity for ${file.name}`} value={quantity} onChange={(event) => {
                const raw = event.target.value;
                const value = raw === "" ? 0 : Math.min(MAX_PART_QUANTITY, Math.max(0, Math.floor(Number(raw))));
                setQuantities((current) => ({ ...current, [key]: value }));
                setResponse(null);
              }} onBlur={() => setQuantities((current) => ({ ...current, [key]: Math.min(MAX_PART_QUANTITY, Math.max(1, current[key] || 1)) }))} className="mt-1 block h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-[13px] font-semibold text-slate-900 outline-none focus:border-orange-400"/>
            </label>
            <button aria-label={`Remove ${file.name}`} onClick={() => removeFile(file)} className="mt-4 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-600"><Trash2 size={14}/></button>
          </div>;
        })}</div>
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11px] text-slate-500">Quantity applies to every closed part detected inside that drawing. Maximum {MAX_PART_QUANTITY} copies per drawing.</div>
      </div>}

      <div className="mt-6">
        <h3 className="text-[14px] font-semibold">Sheet settings</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-[12px] font-medium text-slate-600">Sheet width (mm)<input type="number" min="10" max="100000" value={width} onChange={(event) => setWidth(Number(event.target.value))} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-900 outline-none focus:border-orange-400"/></label>
          <label className="text-[12px] font-medium text-slate-600">Sheet height (mm)<input type="number" min="10" max="100000" value={height} onChange={(event) => setHeight(Number(event.target.value))} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-900 outline-none focus:border-orange-400"/></label>
          <label className="text-[12px] font-medium text-slate-600">Sheet margin (mm)<input type="number" min="0" max="1000" step="0.1" value={margin} onChange={(event) => setMargin(Number(event.target.value))} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-900 outline-none focus:border-orange-400"/></label>
          <label className="text-[12px] font-medium text-slate-600">Part spacing (mm)<input type="number" min="0" max="1000" step="0.1" value={spacing} onChange={(event) => setSpacing(Number(event.target.value))} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-900 outline-none focus:border-orange-400"/></label>
          <label className="text-[12px] font-medium text-slate-600">Edge spacing (mm)<input type="number" min="0" max="1000" step="0.1" value={edgeSpacing} onChange={(event) => setEdgeSpacing(Number(event.target.value))} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-900 outline-none focus:border-orange-400"/></label>
          <label className="text-[12px] font-medium text-slate-600">Search time (seconds)<input type="number" min="1" max="300" value={seconds} onChange={(event) => setSeconds(Number(event.target.value))} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-900 outline-none focus:border-orange-400"/></label>
          <label className="text-[12px] font-medium text-slate-600 sm:col-span-2">Allowed rotation<select value={rotation} onChange={(event) => setRotation(event.target.value as typeof rotation)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-900 outline-none focus:border-orange-400"><option value="quarter">0°, 90°, 180°, 270°</option><option value="step15">15° increments</option><option value="free">Free rotation</option><option value="fixed">Fixed at 0°</option></select></label>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button disabled={!files.length || busy || width <= 0 || height <= 0 || seconds < 1 || files.some((file) => !Number.isInteger(quantities[fileKey(file)] ?? 1) || (quantities[fileKey(file)] ?? 1) < 1 || (quantities[fileKey(file)] ?? 1) > MAX_PART_QUANTITY)} onClick={run} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-[13px] font-semibold text-white shadow-sm shadow-orange-200 transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? <LoaderCircle size={16} className="animate-spin"/> : <Play size={16}/>}
          {busy ? "Optimizing sheet layout..." : "Run nesting"}
        </button>
        <span className="text-[11px] text-slate-400">Engine: Nestbolt v0.2.0 · search runs on this device</span>
      </div>

      {busy && <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
        <div className="flex items-center justify-between gap-3 text-[12px]"><span className="font-semibold">Search in progress</span><span className="tabular-nums text-slate-500">{progress ? `${progress.elapsedSeconds.toFixed(1)} s` : "Preparing geometry..."}</span></div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: progress ? `${Math.min(100, progress.elapsedSeconds / Math.max(seconds, 1) * 100)}%` : "4%" }}/></div>
        {progress && <p className="mt-2 text-[11px] text-slate-500">Best material score so far: {progress.material.toFixed(3)} sheet equivalent(s).</p>}
      </div>}
    </section>

    {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-900"><TriangleAlert size={17} className="mt-0.5 shrink-0"/><span>{error}</span></div>}

    {response && !importBlocked && response.library && <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="text-[12px] text-slate-500">Part types</div><div className="mt-1 text-[26px] font-semibold tabular-nums">{response.library.parts.length}</div></div>
        <div className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="text-[12px] text-slate-500">Requested copies</div><div className="mt-1 text-[26px] font-semibold tabular-nums">{metrics?.requested_parts ?? "—"}</div></div>
        <div className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="text-[12px] text-slate-500">Parts placed</div><div className="mt-1 text-[26px] font-semibold tabular-nums">{metrics?.placed_parts ?? finalResult?.layout.placements.length ?? 0}</div></div>
        <div className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="text-[12px] text-slate-500">Sheets used</div><div className="mt-1 text-[26px] font-semibold tabular-nums">{metrics?.sheets_used ?? finalResult?.layout.sheets.length ?? 0}</div></div>
        <div className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="text-[12px] text-slate-500">Material utilization</div><div className="mt-1 text-[26px] font-semibold tabular-nums">{metrics ? `${(metrics.utilization * 100).toFixed(1)}%` : "—"}</div></div>
      </div>

      {finalResult && <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${valid ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-rose-200 bg-rose-50 text-rose-950"}`}>
        {valid ? <CheckCircle2 size={18} className="mt-0.5 shrink-0"/> : <TriangleAlert size={18} className="mt-0.5 shrink-0"/>}
        <div><div className="text-[13px] font-semibold">{valid ? "Layout passed the engine validator" : "Layout validation found violations"}</div><p className="mt-1 text-[12px] leading-relaxed">{valid ? `Search completed in ${finalResult.elapsed_seconds.toFixed(2)} seconds. ${finalResult.parts_in_holes} part(s) were placed inside other parts' holes.` : finalResult.validation.violations.map((item) => item.message).join(" ")}</p></div>
      </div>}

      {previewLayout && previewSheet && <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-[15px] font-semibold">Sheet preview</h2><p className="mt-1 text-[12px] text-slate-500">{finalResult ? "Final validated arrangement" : "Live best layout so far"}</p></div>
          {finalResult && <div className="flex flex-wrap gap-2"><button disabled={!valid} onClick={() => void exportFile("svg")} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-[12px] font-semibold hover:bg-slate-50 disabled:opacity-40"><ArrowDownToLine size={14}/> SVG</button><button disabled={!valid} onClick={() => void exportFile("dxf")} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-[12px] font-semibold hover:bg-slate-50 disabled:opacity-40"><ArrowDownToLine size={14}/> DXF</button></div>}
        </div>
        <div className="mt-4"><SheetPreview parts={response.library.parts} layout={previewLayout} sheetId={previewSheet} width={width} height={height}/></div>
        <p className="mt-3 text-[11px] leading-relaxed text-slate-400">Preview uses the engine flattened collision polygons. Exported SVG/DXF files are generated from the imported source geometry by Nestbolt.</p>
      </section>}
    </>}
  </div>;
}
