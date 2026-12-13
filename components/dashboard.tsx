"use client";

import { useState } from "react";
import DxfDoctorWorkspace from "@/components/modules/DxfDoctorWorkspace";
import DxfViewerWorkspace from "@/components/modules/DxfViewerWorkspace";
import NestingWorkspace from "@/components/modules/NestingWorkspace";
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, Boxes, ChevronDown,
  CircleHelp, Clock3, Command, FileCheck2, FileCog, FileSearch, Gauge, LayoutDashboard,
  Menu, MoreHorizontal, Package, Plus, Search, Settings2, ShieldCheck, Sparkles,
  Wrench, X, Zap
} from "lucide-react";

type ModuleKey = "Overview" | "Nesting" | "DXF Viewer" | "DXF Doctor" | "Instant Quote" | "Orders" | "Materials" | "Analytics" | "Settings";

const nav: { section: string; items: { label: ModuleKey; icon: typeof LayoutDashboard; tag?: string }[] }[] = [
  { section: "WORKSPACE", items: [
    { label: "Overview", icon: LayoutDashboard },
    { label: "Nesting", icon: Boxes, tag: "CORE" },
    { label: "DXF Viewer", icon: FileSearch },
    { label: "DXF Doctor", icon: FileCog },
    { label: "Instant Quote", icon: Zap }
  ]},
  { section: "MANAGEMENT", items: [
    { label: "Orders", icon: Package },
    { label: "Materials", icon: FileCheck2 },
    { label: "Analytics", icon: Gauge }
  ]},
  { section: "PREFERENCES", items: [{ label: "Settings", icon: Settings2 }] }
];

const moduleInfo: Record<ModuleKey, { eyebrow: string; title: string; description: string; action: string }> = {
  Overview: { eyebrow: "WORKSPACE / OVERVIEW", title: "Good afternoon.", description: "Here's what's happening across your CNC workflow.", action: "New project" },
  Nesting: { eyebrow: "WORKSPACE / PRODUCTION", title: "Nesting workspace", description: "Arrange parts on sheets and reduce material waste. CAD files stay on this device.", action: "Start nesting" },
  "DXF Viewer": { eyebrow: "WORKSPACE / TOOLS", title: "DXF Viewer", description: "Open DXF drawings, inspect detected parts, and measure geometry directly in your browser.", action: "Open a DXF" },
  "DXF Doctor": { eyebrow: "WORKSPACE / TOOLS", title: "DXF Doctor", description: "Inspect drawing integrity, detect common CAD issues, and prepare files for production.", action: "Inspect a DXF" },
  "Instant Quote": { eyebrow: "WORKSPACE / SALES", title: "Instant Quote", description: "Build clear, consistent estimates from materials, machine time, and shop rates.", action: "Create quote" },
  Orders: { eyebrow: "MANAGEMENT / ORDERS", title: "Orders", description: "Track customer work from quote approval through production and delivery.", action: "Create order" },
  Materials: { eyebrow: "MANAGEMENT / INVENTORY", title: "Materials", description: "Keep sheet stock, dimensions, and purchasing details organized.", action: "Add material" },
  Analytics: { eyebrow: "MANAGEMENT / REPORTING", title: "Analytics", description: "Understand throughput, material utilization, and shop performance.", action: "View report" },
  Settings: { eyebrow: "PREFERENCES / SETTINGS", title: "Workspace settings", description: "Manage your workspace preferences and account configuration.", action: "Save changes" }
};

function Sidebar({ active, onSelect, open, onClose }: { active: ModuleKey; onSelect: (v: ModuleKey) => void; open: boolean; onClose: () => void }) {
  return <>
    {open && <button aria-label="Close menu overlay" className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={onClose} />}
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col bg-[var(--nav)] text-white transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="flex h-[76px] items-center justify-between border-b border-white/8 px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] shadow-lg shadow-orange-900/20"><Command size={19} strokeWidth={2.5}/></div>
          <div><div className="text-[19px] font-bold tracking-[-.6px]">NEST<span className="text-[var(--accent)]">.CNC</span></div><div className="mt-0.5 text-[13px] font-semibold tracking-[2px] text-slate-600">WORKSPACE</div></div>
        </div>
        <button onClick={onClose} className="rounded-lg p-2 text-slate-600 hover:bg-white/10 lg:hidden"><X size={18}/></button>
      </div>
      <div className="px-4 pt-5">
        <button className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-left hover:bg-white/8">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#344054] text-sm font-bold">NW</div>
          <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">North Workshop</div><div className="mt-1 text-[14px] text-slate-600">Free workspace</div></div>
          <ChevronDown size={14} className="text-slate-600"/>
        </button>
      </div>
      <nav className="mt-7 flex-1 space-y-7 px-3">
        {nav.map(group => <div key={group.section}>
          <div className="mb-2 px-3 text-[13px] font-bold tracking-[1.7px] text-slate-600">{group.section}</div>
          <div className="space-y-1">{group.items.map(item => {
            const selected = active === item.label;
            const Icon = item.icon;
            return <button key={item.label} onClick={() => { onSelect(item.label); onClose(); }} className={`group flex w-full items-center gap-3 rounded-lg px-3 py-[10px] text-left text-[16px] font-medium transition ${selected ? "bg-white/10 text-white" : "text-slate-600 hover:bg-white/5 hover:text-slate-100"}`}>
              <Icon size={16} className={selected ? "text-[var(--accent)]" : "text-slate-600 group-hover:text-slate-300"}/>
              <span className="flex-1">{item.label}</span>
              {item.tag && <span className="rounded bg-orange-500/15 px-1.5 py-0.5 text-[12px] font-bold tracking-wider text-orange-300">{item.tag}</span>}
              {selected && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"/>}
            </button>;
          })}</div>
        </div>)}
      </nav>
      <div className="mx-4 mb-4 rounded-xl border border-white/8 bg-white/[.035] p-3.5">
        <div className="mb-2 flex items-center gap-2 text-[15px] font-semibold"><ShieldCheck size={14} className="text-emerald-400"/> Local-first by design</div>
        <p className="text-[14px] leading-relaxed text-slate-600">Your CAD files stay on your device. Only business data is stored in the cloud.</p>
        <div className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-emerald-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/> PRIVACY PROTECTED</div>
      </div>
      <div className="flex items-center gap-3 border-t border-white/8 px-5 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#d7e3ef] text-[14px] font-bold text-slate-700">NK</div>
        <div className="min-w-0 flex-1"><div className="text-[15px] font-semibold">Workspace owner</div><div className="mt-0.5 text-[13px] text-slate-600">Starter plan</div></div>
        <MoreHorizontal size={17} className="text-slate-600"/>
      </div>
    </aside>
  </>;
}

function StatCard({ label, value, change, detail, icon: Icon, positive = true }: { label: string; value: string; change: string; detail: string; icon: typeof Activity; positive?: boolean }) {
  return <div className="rounded-2xl border border-[var(--line)] bg-white p-5">
    <div className="flex items-start justify-between"><span className="text-[15px] font-medium text-slate-600">{label}</span><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-50 text-slate-600"><Icon size={16}/></span></div>
    <div className="mt-4 flex items-end justify-between gap-2"><div className="text-[30px] font-semibold tracking-[-1.3px]">{value}</div><span className={`mb-1 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[13px] font-semibold ${positive ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{positive ? <ArrowUpRight size={11}/> : <ArrowDownRight size={11}/>} {change}</span></div>
    <div className="mt-1 text-[14px] text-slate-600">{detail}</div>
  </div>;
}

function Overview({ onSelect }: { onSelect: (v: ModuleKey) => void }) {
  return <>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Active orders" value="—" change="No data" detail="Connect order workflow" icon={Package} positive={false}/>
      <StatCard label="Material utilization" value="—" change="Not measured" detail="Complete a nesting job" icon={Boxes} positive={false}/>
      <StatCard label="Quotes this month" value="—" change="No data" detail="Create your first quote" icon={FileCheck2} positive={false}/>
      <StatCard label="Jobs completed" value="—" change="No data" detail="Production activity" icon={Activity} positive={false}/>
    </div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between"><div><h2 className="text-[17px] font-semibold">Get started</h2><p className="mt-1 text-[14px] text-slate-600">Set up your CNC workflow in a few steps.</p></div><span className="rounded-lg bg-orange-50 px-2.5 py-1.5 text-[13px] font-semibold text-orange-700">YOUR WORKSPACE</span></div>
        <div className="mt-6 space-y-3">
          {[{n:"01",t:"Run your first nesting job",d:"Import DXF or SVG files and arrange parts on a sheet.",icon:Boxes,k:"Nesting" as ModuleKey},{n:"02",t:"Check a drawing",d:"Find open contours, duplicate entities, and geometry issues.",icon:Wrench,k:"DXF Doctor" as ModuleKey},{n:"03",t:"Set up your materials",d:"Add sheet sizes, thicknesses, and material costs.",icon:FileCheck2,k:"Materials" as ModuleKey}].map(item => <button onClick={() => onSelect(item.k)} key={item.n} className="flex w-full items-center gap-4 rounded-xl border border-[var(--line)] p-4 text-left transition hover:border-orange-200 hover:bg-orange-50/30">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-600"><item.icon size={18}/></div><div className="min-w-0 flex-1"><div className="text-[15px] font-semibold">{item.t}</div><div className="mt-1 text-[14px] leading-relaxed text-slate-600">{item.d}</div></div><div className="text-[13px] font-bold text-slate-300">{item.n}</div><ArrowRight size={15} className="text-slate-300"/>
          </button>)}
        </div>
      </section>
      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between"><div><h2 className="text-[17px] font-semibold">Quick actions</h2><p className="mt-1 text-[14px] text-slate-600">Jump straight into your work.</p></div><Sparkles size={17} className="text-orange-500"/></div>
        <div className="mt-6 space-y-2">
          {[{t:"New nesting job",d:"Optimize sheet layout",i:Boxes,k:"Nesting" as ModuleKey},{t:"View a DXF",d:"Open and measure drawing geometry",i:FileSearch,k:"DXF Viewer" as ModuleKey},{t:"Diagnose a DXF",d:"Validate drawing geometry",i:FileCog,k:"DXF Doctor" as ModuleKey},{t:"Create a quote",d:"Estimate a new project",i:Zap,k:"Instant Quote" as ModuleKey},{t:"Add an order",d:"Track customer production",i:Package,k:"Orders" as ModuleKey}].map(x => <button key={x.t} onClick={() => onSelect(x.k)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-slate-50"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-50 text-orange-600"><x.i size={16}/></span><span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{x.t}</span><span className="mt-1 block text-[13px] text-slate-600">{x.d}</span></span><ArrowRight size={14} className="text-slate-300"/></button>)}
        </div>
      </section>
    </div>
    <section className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between"><div><h2 className="text-[17px] font-semibold">Recent activity</h2><p className="mt-1 text-[14px] text-slate-600">Your workspace activity will appear here.</p></div><button className="text-[14px] font-semibold text-slate-600 hover:text-slate-700">View all</button></div>
      <div className="flex flex-col items-center justify-center py-10 text-center"><div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-50 text-slate-600"><Clock3 size={19}/></div><div className="mt-3 text-[15px] font-semibold">Nothing here yet</div><div className="mt-1 max-w-[260px] text-[14px] leading-relaxed text-slate-600">Once you start creating jobs, quotes, and orders, your latest activity will show up here.</div></div>
    </section>
  </>;
}

function ModulePlaceholder({ active, onAction }: { active: ModuleKey; onAction: () => void }) {
  const info = moduleInfo[active];
  const Icon = active === "Nesting" ? Boxes : active === "DXF Viewer" ? FileSearch : active === "DXF Doctor" ? FileCog : active === "Instant Quote" ? Zap : active === "Orders" ? Package : active === "Materials" ? FileCheck2 : active === "Analytics" ? Gauge : Settings2;
  return <div className="rounded-2xl border border-[var(--line)] bg-white p-7 sm:p-10">
    <div className="mx-auto flex max-w-[540px] flex-col items-center py-12 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-50 text-orange-600"><Icon size={28}/></div>
      <h2 className="mt-5 text-[23px] font-semibold tracking-[-.5px]">{active} is ready for integration</h2>
      <p className="mt-2 max-w-[420px] text-[16px] leading-relaxed text-slate-600">{info.description}</p>
      <button onClick={onAction} className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-[15px] font-semibold text-white shadow-sm shadow-orange-200 hover:bg-orange-600">{info.action}<ArrowRight size={14}/></button>
      <div className="mt-8 w-full rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-left">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-slate-600"><ShieldCheck size={14} className="text-emerald-600"/> Local processing boundary</div>
        <p className="mt-1.5 text-[14px] leading-relaxed text-slate-600">The module will process CAD geometry locally in the browser. Cloud storage is reserved for account and business records—not source drawings.</p>
      </div>
    </div>
  </div>;
}

export default function Dashboard() {
  const [active, setActive] = useState<ModuleKey>("Overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [handoffFiles, setHandoffFiles] = useState<File[]>([]);
  const info = moduleInfo[active];

  function action() {
    setNotice("This workflow is still being built. No CAD files are uploaded or stored in the cloud.");
  }

  return <div className="min-h-screen">
    <Sidebar active={active} onSelect={(v) => { setActive(v); setNotice(""); if (v !== "Nesting") setHandoffFiles([]); }} open={menuOpen} onClose={() => setMenuOpen(false)}/>
    <main className="min-h-screen lg:pl-[264px]">
      <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-[var(--line)] bg-white/90 px-4 backdrop-blur sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <button onClick={() => setMenuOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"><Menu size={19}/></button>
          <div className="hidden text-[14px] font-medium text-slate-600 sm:block">{info.eyebrow.split(" / ").join("  /  ")}</div>
          <div className="truncate text-[15px] font-semibold sm:hidden">{active}</div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="relative hidden md:block"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600"/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search workspace..." className="h-9 w-[210px] rounded-lg border border-[var(--line)] bg-slate-50 pl-9 pr-3 text-[14px] outline-none placeholder:text-slate-600 focus:border-orange-300 focus:bg-white"/></div>
          <button title="Help" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><CircleHelp size={17}/></button>
          <button title="Notifications" className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"><Bell size={17}/><span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-orange-500 ring-2 ring-white"/></button>
          <div className="mx-1 hidden h-6 w-px bg-slate-200 sm:block"/>
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#d7e3ef] text-[14px] font-bold text-slate-700">NK</div>
        </div>
      </header>
      <div className={active === "Nesting" ? "mx-auto w-full max-w-none px-3 py-4 sm:px-4 sm:py-5" : "mx-auto max-w-[1440px] px-4 py-7 sm:px-7 sm:py-9"}>
        <div className={active === "Nesting" ? "mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end" : "mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"}>
          <div><div className="mb-2 text-[13px] font-bold tracking-[1.7px] text-orange-600">{info.eyebrow}</div><h1 className="text-[32px] font-semibold tracking-[-1px] sm:text-[38px]">{info.title}</h1><p className="mt-1.5 text-[15px] text-slate-600">{info.description}</p></div>
          {active !== "Nesting" && active !== "DXF Viewer" && active !== "DXF Doctor" && <button onClick={action} className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-lg bg-[var(--accent)] px-4 text-[14px] font-semibold text-white shadow-sm shadow-orange-200 transition hover:bg-orange-600 sm:self-auto"><Plus size={15}/>{info.action}</button>}
        </div>
        {notice && <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-[15px] text-orange-900"><span>{notice}</span><button onClick={() => setNotice("")}><X size={14}/></button></div>}
        {active === "Overview" ? <Overview onSelect={setActive}/> : active === "Nesting" ? <NestingWorkspace initialFiles={handoffFiles}/> : active === "DXF Viewer" ? <DxfViewerWorkspace onOpenDoctor={() => setActive("DXF Doctor")} onQuote={() => setActive("Instant Quote")} onNestParts={(file) => { setHandoffFiles([file]); setActive("Nesting"); }}/> : active === "DXF Doctor" ? <DxfDoctorWorkspace/> : <ModulePlaceholder active={active} onAction={action}/>}
        <footer className="mt-9 flex flex-col justify-between gap-2 border-t border-[var(--line)] pt-5 text-[13px] text-slate-600 sm:flex-row"><span>© 2026 NEST CNC. Built for modern fabrication teams.</span><span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500"/> CAD processing stays on your device</span></footer>
      </div>
    </main>
  </div>;
}
