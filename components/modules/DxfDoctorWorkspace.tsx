"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, FileSearch, FileUp, LoaderCircle, ShieldCheck, Trash2, Wrench } from "lucide-react";
import { runNestbolt, type FileImportReport, type NestResponse } from "@/lib/nesting/engine-client";

function entryDescription(entry: Record<string, unknown>) {
  const kind = String(entry.kind ?? "diagnostic").replaceAll("_", " ");
  const source = entry.source && typeof entry.source === "object"
    ? entry.source as Record<string, unknown>
    : null;
  const location = source
    ? [source.layer, source.entity, source.id].filter(Boolean).join(" / ")
    : typeof entry.layer === "string" ? entry.layer : "";
  const reason = typeof entry.reason === "string" ? entry.reason.replaceAll("_", " ") : "";
  const count = typeof entry.count === "number" ? entry.count : null;
  const suffix = count !== null ? ` · ${count} item(s)` : "";
  return [kind, reason, location].filter(Boolean).join(" — ") + suffix;
}

function ReportCard({ item }: { item: FileImportReport }) {
  const report = item.report;
  const entries = report.entries ?? [];
  const open = report.open_contours ?? [];
  const gaps = report.closed_gaps ?? [];
  const units = report.units;
  const cleanup = report.cleanup;
  const issues = Math.max(entries.length, open.length);

  return <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-600"><FileSearch size={19}/></span>
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-semibold">{item.file}</h3>
          <p className="mt-1 text-[12px] text-slate-500">{issues === 0 ? "No import warnings reported" : `${issues} item(s) need review`}</p>
        </div>
      </div>
      <span className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${issues === 0 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
        {issues === 0 ? "Clean import report" : "Review required"}
      </span>
    </div>

    <div className="mt-5 grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl bg-slate-50 p-3"><div className="text-[11px] text-slate-500">Open contours</div><div className="mt-1 text-[22px] font-semibold tabular-nums">{open.length}</div></div>
      <div className="rounded-xl bg-slate-50 p-3"><div className="text-[11px] text-slate-500">Repaired gaps</div><div className="mt-1 text-[22px] font-semibold tabular-nums">{gaps.length}</div></div>
      <div className="rounded-xl bg-slate-50 p-3"><div className="text-[11px] text-slate-500">Duplicate segments removed</div><div className="mt-1 text-[22px] font-semibold tabular-nums">{cleanup?.duplicate_segments_removed ?? 0}</div></div>
    </div>

    {units && <div className="mt-4 rounded-xl border border-slate-100 px-4 py-3 text-[12px] text-slate-600">
      <span className="font-semibold">Drawing units:</span> {units.declared ? `${units.mm_per_unit} mm per unit` : "Not explicitly declared"}
      {units.possible_inches && <span className="ml-2 text-amber-700">Possible inch-based drawing — confirm scale.</span>}
    </div>}

    {(entries.length > 0 || open.length > 0 || gaps.length > 0) && <div className="mt-5">
      <h4 className="text-[13px] font-semibold">Diagnostics</h4>
      <div className="mt-2 space-y-2">
        {entries.slice(0, 12).map((entry, index) => <div key={`e-${index}`} className="flex items-start gap-2 rounded-lg bg-amber-50/70 px-3 py-2.5 text-[12px] leading-relaxed text-amber-950">
          <AlertCircle size={15} className="mt-0.5 shrink-0 text-amber-700"/>
          <span>{entryDescription(entry)}</span>
        </div>)}
        {open.slice(0, 12).map((contour, index) => <div key={`o-${index}`} className="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-[12px] leading-relaxed text-rose-950">
          <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-700"/>
          <span>Open contour in {contour.source}: endpoint gap {contour.end_gap_mm.toFixed(4)} mm.</span>
        </div>)}
        {gaps.slice(0, 8).map((gap, index) => <div key={`g-${index}`} className="flex items-start gap-2 rounded-lg bg-blue-50 px-3 py-2.5 text-[12px] leading-relaxed text-blue-950">
          <Wrench size={15} className="mt-0.5 shrink-0 text-blue-700"/>
          <span>Automatically closed gap in {gap.source}: {gap.size_mm.toFixed(4)} mm.</span>
        </div>)}
      </div>
      {(entries.length > 12 || open.length > 12 || gaps.length > 8) && <p className="mt-2 text-[11px] text-slate-400">Showing the first diagnostics. The full report is retained locally in this session.</p>}
    </div>}
  </section>;
}

export default function DxfDoctorWorkspace() {
  const [files, setFiles] = useState<File[]>([]);
  const [report, setReport] = useState<NestResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  function addFiles(incoming: FileList | File[]) {
    const accepted = Array.from(incoming).filter((file) => /\.(dxf|svg)$/i.test(file.name));
    setFiles((current) => [...current.filter((old) => !accepted.some((file) => file.name === old.name && file.size === old.size)), ...accepted]);
    setReport(null);
    setError("");
  }

  async function analyze() {
    if (files.length === 0 || busy) return;
    setBusy(true);
    setError("");
    setReport(null);
    try {
      const result = await runNestbolt<NestResponse>("inspect", files);
      setReport(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  const openCount = report?.reports.reduce((sum, item) => sum + (item.report.open_contours?.length ?? 0), 0) ?? 0;
  const warningCount = report?.reports.reduce((sum, item) => sum + (item.report.entries?.length ?? 0), 0) ?? 0;
  const hasImportError = Boolean(report?.importError);

  return <div className="space-y-5">
    <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-[16px] font-semibold">Drawing inspection</h2><p className="mt-1 text-[13px] text-slate-500">Import DXF or SVG files to inspect geometry, units, open contours and duplicate entities.</p></div>
        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700"><ShieldCheck size={14}/> Runs locally</span>
      </div>

      <label
        className={`mt-5 flex min-h-[170px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-7 text-center transition ${dragging ? "border-orange-400 bg-orange-50" : "border-slate-200 bg-slate-50/70 hover:border-orange-300 hover:bg-orange-50/40"}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files); }}
      >
        <input className="sr-only" type="file" accept=".dxf,.svg" multiple onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }}/>
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-100 text-orange-600"><FileUp size={22}/></span>
        <span className="mt-3 text-[14px] font-semibold">Drop DXF or SVG files here</span>
        <span className="mt-1 text-[12px] text-slate-500">or click to browse · multiple files supported</span>
      </label>

      {files.length > 0 && <div className="mt-4 rounded-xl border border-[var(--line)]">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3"><span className="text-[12px] font-semibold">Selected drawings ({files.length})</span><button onClick={() => { setFiles([]); setReport(null); }} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-rose-600"><Trash2 size={13}/> Clear all</button></div>
        <div className="divide-y divide-slate-100">{files.map((file) => <div key={`${file.name}-${file.size}`} className="flex items-center justify-between gap-3 px-4 py-2.5"><div className="min-w-0"><div className="truncate text-[12px] font-medium">{file.name}</div><div className="mt-0.5 text-[11px] text-slate-400">{(file.size / 1024).toFixed(1)} KB</div></div><button aria-label={`Remove ${file.name}`} onClick={() => { setFiles((current) => current.filter((item) => item !== file)); setReport(null); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-600"><Trash2 size={14}/></button></div>)}</div>
      </div>}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button disabled={files.length === 0 || busy} onClick={analyze} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-[13px] font-semibold text-white shadow-sm shadow-orange-200 transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? <LoaderCircle size={16} className="animate-spin"/> : <FileSearch size={16}/>}
          {busy ? "Inspecting drawings..." : "Analyze drawings"}
        </button>
        <span className="text-[11px] text-slate-400">Your drawings are read and processed in this browser tab.</span>
      </div>
    </section>

    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-900">{error}</div>}

    {report && <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="text-[12px] text-slate-500">Files inspected</div><div className="mt-1 text-[26px] font-semibold tabular-nums">{report.reports.length}</div></div>
        <div className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="text-[12px] text-slate-500">Closed parts detected</div><div className="mt-1 text-[26px] font-semibold tabular-nums">{report.library?.parts.length ?? 0}</div></div>
        <div className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="text-[12px] text-slate-500">Open contours</div><div className="mt-1 text-[26px] font-semibold tabular-nums">{openCount}</div></div>
        <div className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="text-[12px] text-slate-500">Import diagnostics</div><div className="mt-1 text-[26px] font-semibold tabular-nums">{warningCount}</div></div>
      </div>

      <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${hasImportError ? "border-rose-200 bg-rose-50 text-rose-950" : openCount + warningCount > 0 ? "border-amber-200 bg-amber-50 text-amber-950" : "border-emerald-200 bg-emerald-50 text-emerald-950"}`}>
        {hasImportError ? <AlertCircle size={18} className="mt-0.5 shrink-0"/> : <CheckCircle2 size={18} className="mt-0.5 shrink-0"/>}
        <div><div className="text-[13px] font-semibold">{hasImportError ? "Import is blocked" : openCount + warningCount > 0 ? "Review the import diagnostics" : "No import blockers reported"}</div><p className="mt-1 text-[12px] leading-relaxed">{hasImportError ? report.importError : "This is a geometry/import inspection, not a machine-specific CAM validation. Review the final toolpaths in your CAM software before cutting."}</p></div>
      </div>

      <div className="space-y-4">{report.reports.map((item) => <ReportCard key={item.file} item={item}/>)}</div>
      {report.library?.warnings && report.library.warnings.length > 0 && <section className="rounded-2xl border border-[var(--line)] bg-white p-5"><h3 className="text-[14px] font-semibold">Additional importer notes</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-[12px] leading-relaxed text-slate-600">{report.library.warnings.slice(0, 20).map((warning, index) => <li key={index}>{warning}</li>)}</ul></section>}
    </>}
  </div>;
}
