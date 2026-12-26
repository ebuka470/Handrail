import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { supabase } from "../lib/supabase";

type Notice = { kind: "error" | "success"; text: string };
type Issue = { code: string; severity: "info" | "warning" | "critical"; title: string; detail: string; sources: string[] };
type MissingField = { field: string; importance: "low" | "medium" | "high"; reason: string };
type Discrepancy = { field: string; values: { value: string; source: string }[]; explanation: string };
type Intelligence = {
  summary: string;
  quality_report: { issues: Issue[]; missing_fields: MissingField[] };
  discrepancies: Discrepancy[];
  model?: string | null;
  updated_at?: string;
};

export default function HandoffIntelligence({ handoffId, canRun, onNotice }: {
  handoffId: string;
  canRun: boolean;
  onNotice: (notice: Notice) => void;
}) {
  const [record, setRecord] = useState<Intelligence | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("handoff_intelligence")
      .select("summary,quality_report,discrepancies,model,updated_at")
      .eq("handoff_id", handoffId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      onNotice({ kind: "error", text: "Could not load the AI handoff check: " + error.message });
      return;
    }
    setRecord(data as Intelligence | null);
  }, [handoffId, onNotice]);

  useEffect(() => { void load(); }, [load]);

  async function analyze() {
    if (!supabase) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("analyze-handoff", {
      body: { handoff_id: handoffId },
    });
    setBusy(false);
    if (error || data?.error) {
      onNotice({ kind: "error", text: data?.error || error?.message || "The AI handoff check failed." });
      return;
    }
    await load();
    onNotice({ kind: "success", text: "Handoff summary and quality check generated. Review all findings against the source records." });
  }

  const issues = record?.quality_report?.issues ?? [];
  const missing = record?.quality_report?.missing_fields ?? [];
  const discrepancies = record?.discrepancies ?? [];

  return <section className="panel p-5 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <span className="rounded-lg bg-blue-50 p-2 text-brand-700"><Sparkles size={17}/></span>
        <div>
          <h2 className="font-extrabold">AI handoff intelligence</h2>
          <p className="text-[11px] text-slate-500">Summary · quality check · discrepancy detection</p>
        </div>
      </div>
      {canRun && <button className="btn-secondary inline-flex items-center gap-2" disabled={busy} onClick={analyze}>
        {busy ? <Loader2 size={15} className="animate-spin"/> : <Sparkles size={15}/>}
        {busy ? "Checking handoff…" : record ? "Run check again" : "Generate AI handoff check"}
      </button>}
    </div>
    {!record ? <div className="mt-4 rounded-xl bg-slate-50 p-4">
      <p className="text-sm font-semibold text-ink">No AI handoff check yet</p>
      <p className="mt-1 text-xs leading-5 text-slate-500">After document extraction and human review, generate a concise handoff summary and check for missing information or conflicting source values.</p>
    </div> : <>
      <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">Draft clinical handoff summary</p>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-800">{record.summary || "No summary returned."}</p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-2xl font-extrabold">{issues.length}</p><p className="text-xs text-slate-500">Quality findings</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-2xl font-extrabold">{missing.length}</p><p className="text-xs text-slate-500">Missing fields</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-2xl font-extrabold">{discrepancies.length}</p><p className="text-xs text-slate-500">Discrepancies</p></div>
      </div>
      <div className="mt-5">
        <h3 className="flex items-center gap-2 text-sm font-bold"><AlertCircle size={15}/>Quality findings</h3>
        {!issues.length && !missing.length ? <p className="mt-2 flex items-center gap-2 text-xs text-emerald-700"><CheckCircle2 size={14}/>No documentation gaps were identified by this check.</p> : null}
        <div className="mt-2 space-y-2">
          {issues.map((issue, i) => <div key={issue.code + i} className="rounded-xl border border-slate-100 p-3">
            <div className="flex flex-wrap items-center gap-2"><span className={issue.severity === "critical" ? "rounded bg-red-50 px-2 py-1 text-[10px] font-bold uppercase text-red-700" : issue.severity === "warning" ? "rounded bg-amber-50 px-2 py-1 text-[10px] font-bold uppercase text-amber-700" : "rounded bg-slate-100 px-2 py-1 text-[10px] font-bold uppercase text-slate-600"}>{issue.severity}</span><span className="text-sm font-semibold">{issue.title}</span></div>
            <p className="mt-1 text-xs leading-5 text-slate-600">{issue.detail}</p>
            {issue.sources?.length ? <p className="mt-1 text-[10px] text-slate-400">Sources: {issue.sources.join(", ")}</p> : null}
          </div>)}
          {missing.map((item, i) => <div key={item.field + i} className="rounded-xl border border-slate-100 p-3">
            <div className="flex flex-wrap items-center gap-2"><span className="rounded bg-amber-50 px-2 py-1 text-[10px] font-bold uppercase text-amber-700">Missing · {item.importance}</span><span className="text-sm font-semibold">{item.field}</span></div>
            <p className="mt-1 text-xs leading-5 text-slate-600">{item.reason}</p>
          </div>)}
        </div>
      </div>
      <div className="mt-5">
        <h3 className="text-sm font-bold">Detected discrepancies</h3>
        {!discrepancies.length ? <p className="mt-2 text-xs text-slate-500">No conflicting values were identified across the available sources.</p> : <div className="mt-2 space-y-2">
          {discrepancies.map((item, i) => <div key={item.field + i} className="rounded-xl border border-amber-100 bg-amber-50/50 p-3">
            <p className="text-sm font-bold">{item.field}</p>
            <div className="mt-2 space-y-1">{item.values.map((value, j) => <p key={j} className="text-xs leading-5 text-slate-700"><span className="font-semibold">{value.source}:</span> {value.value}</p>)}</div>
            <p className="mt-2 text-xs leading-5 text-slate-600">{item.explanation}</p>
          </div>)}
        </div>}
      </div>
      <p className="mt-4 text-[10px] leading-4 text-slate-400">AI-generated documentation assistance only. Findings may be incomplete or incorrect. A qualified clinician must compare them with the original records and decide what to include. This feature does not diagnose or recommend treatment.</p>
      {record.model ? <p className="mt-1 text-[10px] text-slate-400">Model: {record.model}</p> : null}
    </>}
  </section>;
}
