import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, FileSearch, Loader2, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { supabase } from "../lib/supabase";
import type { DocumentRow } from "../types";

type Notice = { kind: "error" | "success"; text: string };
type ExtractionRow = {
  status: string;
  model: string | null;
  extracted_data: {
    document_summary?: string;
    fields?: Record<string, { value?: unknown; suggested_value?: unknown; suggestion_reason?: string | null; supporting_sources?: string[]; confidence?: string; source_excerpt?: string | null; page?: number | null }>;
    warnings?: string[];
  };
  reviewed_at?: string | null;
};
const fields = [
  ["referral_reason", "Referral reason"],
  ["clinical_summary", "Clinical summary"],
  ["history_of_presenting_illness", "History of presenting illness"],
  ["relevant_history", "Relevant history"],
  ["medications", "Medications"],
  ["allergies", "Allergies"],
  ["requested_action", "Requested action"],
] as const;

export default function ExtractionReview({ document, canReview, onNotice, onApplied }: {
  document: DocumentRow;
  canReview: boolean;
  onNotice: (notice: Notice) => void;
  onApplied: () => void;
}) {
  const [record, setRecord] = useState<ExtractionRow | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [observations, setObservations] = useState("{}");

  async function load() {
    if (!supabase) return;
    const { data, error } = await supabase.from("document_extractions")
      .select("status,model,extracted_data,reviewed_at")
      .eq("document_id", document.id).maybeSingle();
    if (error) {
      onNotice({ kind: "error", text: "Could not load extraction status: " + error.message });
      return;
    }
    const row = data as ExtractionRow | null;
    setRecord(row);
    if (row?.extracted_data?.fields) {
      const next: Record<string, string> = {};
      for (const [key] of fields) {
        const value = row.extracted_data.fields[key]?.value;
        next[key] = typeof value === "string" ? value : value == null ? "" : JSON.stringify(value);
      }
      const urgency = row.extracted_data.fields.urgency?.value;
      next.urgency = typeof urgency === "string" ? urgency : "";
      const obs = row.extracted_data.fields.observations?.value;
      setObservations(obs && typeof obs === "object" ? JSON.stringify(obs, null, 2) : "{}");
      setValues(next);
    }
  }

  useEffect(() => { void load(); }, [document.id]);

  async function extract() {
    if (!supabase) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("extract-document", { body: { document_id: document.id } });
    setBusy(false);
    if (error) {
      let message = error.message || "Could not start extraction.";
      const response = (error as unknown as { context?: Response }).context;
      if (response && typeof response.clone === "function") {
        try { message = (await response.clone().json())?.error || message; } catch { /* retain SDK message */ }
      }
      onNotice({ kind: "error", text: message });
      return;
    }
    if (data?.error) {
      onNotice({ kind: "error", text: data.error });
      return;
    }
    await load();
    setExpanded(true);
    onNotice({ kind: "success", text: "Extraction draft created. Check every field against the original document." });
  }

  async function applyReview() {
    if (!supabase) return;
    let parsedObservations: Record<string, unknown> | undefined;
    if (observations.trim()) {
      try {
        const parsed = JSON.parse(observations);
        if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") throw new Error();
        parsedObservations = parsed;
      } catch {
        onNotice({ kind: "error", text: "Observations must be valid JSON in an object format." });
        return;
      }
    }
    const reviewedFields: Record<string, unknown> = { ...values };
    delete reviewedFields.urgency;
    if (values.urgency) reviewedFields.urgency = values.urgency;
    if (parsedObservations) reviewedFields.observations = parsedObservations;
    setBusy(true);
    const { error } = await supabase.rpc("review_document_extraction", {
      target_document_id: document.id,
      reviewed_fields: reviewedFields,
    });
    setBusy(false);
    if (error) {
      onNotice({ kind: "error", text: error.message });
      return;
    }
    await load();
    onApplied();
    onNotice({ kind: "success", text: "Reviewed fields were applied to the draft handoff. The source file remains unchanged." });
  }

  const warnings = useMemo(() => record?.extracted_data?.warnings ?? [], [record]);
  const isReady = record?.status === "ready";
  const isReviewed = record?.status === "reviewed";

  return <section className="rounded-lg border border-blue-200 bg-blue-50 p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <span className="rounded-lg bg-blue-100 p-2 text-brand-700"><Sparkles size={16}/></span>
        <div>
          <h3 className="text-sm font-extrabold text-ink">AI-assisted draft · Review required</h3>
          <p className="text-[11px] text-slate-500">Assisted transcription · clinician verification required</p>
        </div>
      </div>
      {record?.status === "reviewed" ? <span className="status status-acknowledged"><CheckCircle2 size={12}/>Reviewed</span>
        : record?.status === "ready" ? <span className="status status-received">Review required</span>
        : record?.status === "failed" ? <span className="status status-cancelled">Failed</span>
        : record?.status === "processing" ? <span className="status status-dispatched">Processing</span>
        : <span className="status status-draft">Not started</span>}
    </div>
    {!record || record.status === "failed" ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <p className="max-w-xl text-xs leading-5 text-slate-600">Extract text from this PDF or image into a draft. The original is preserved; nothing is added to the clinical handoff until a clinician reviews it.</p>
      {canReview && <button className="btn-secondary inline-flex items-center gap-2" onClick={extract} disabled={busy}>
        {busy ? <Loader2 size={15} className="animate-spin"/> : <FileSearch size={15}/>}
        {busy ? "Extracting…" : record ? "Retry extraction" : "Extract with AI"}
      </button>}
    </div> : null}
    {record?.status === "processing" ? <p className="mt-3 text-xs text-slate-500">The document is being processed. Refresh this handoff to check again.</p> : null}
    {(isReady || isReviewed) && <div className="mt-4 space-y-3">
      <div className="rounded-lg bg-white p-3">
        <p className="label">Document summary</p>
        <p className="text-sm leading-6 text-slate-700">{record?.extracted_data?.document_summary || "No summary supplied."}</p>
        {record?.model && <p className="mt-2 text-[10px] text-slate-400">Model: {record.model}</p>}
      </div>
      {warnings.length > 0 && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
        <div className="flex items-center gap-2 text-xs font-bold text-amber-800"><AlertCircle size={14}/>Needs attention</div>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-amber-900">{warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul>
      </div>}
      <button className="text-xs font-bold text-indigo-700 underline" onClick={() => setExpanded(v => !v)}>{expanded ? "Hide extracted fields" : "Review extracted fields"}</button>
      {expanded && <div className="space-y-3">
        {fields.map(([key, label]) => {
          const source = record?.extracted_data?.fields?.[key];
          return <div key={key} className="rounded-lg bg-white p-3">
            <div className="flex items-center justify-between gap-2"><label className="label mb-0">{label}</label><span className="text-[10px] font-semibold uppercase text-slate-400">{source?.confidence || "unknown"} confidence</span></div>
            <textarea className="field mt-2 min-h-[64px] text-sm" disabled={!canReview || isReviewed} value={values[key] ?? ""} onChange={e => setValues(v => ({ ...v, [key]: e.target.value }))} placeholder="Not found in source document"/>
            {source?.source_excerpt && <p className="mt-2 text-[11px] leading-5 text-slate-400">Source {source.page ? "· page " + source.page : ""}: “{String(source.source_excerpt).slice(0, 320)}”</p>}
            {source?.suggested_value != null && String(source.suggested_value) !== String(source.value ?? "") && <div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-indigo-700">Context-based AI suggestion · not yet applied</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-slate-800">{typeof source.suggested_value === "object" ? JSON.stringify(source.suggested_value, null, 2) : String(source.suggested_value)}</p>
              {source.suggestion_reason && <p className="mt-2 text-[11px] leading-5 text-slate-600">{source.suggestion_reason}</p>}
              {!!source.supporting_sources?.length && <p className="mt-1 text-[10px] text-slate-500">Based on: {source.supporting_sources.join("; ")}</p>}
              <button type="button" className="btn-secondary mt-2 !py-2 text-xs" disabled={!canReview || isReviewed} onClick={() => setValues(v => ({ ...v, [key]: typeof source.suggested_value === "string" ? source.suggested_value : JSON.stringify(source.suggested_value) ?? "" }))}>Use suggestion</button>
            </div>}
          </div>;
        })}
        <div className="rounded-lg bg-white p-3">
          <label className="label">Urgency (only if explicitly stated in source)</label>
          <select className="field" disabled={!canReview || isReviewed} value={values.urgency ?? ""} onChange={e => setValues(v => ({ ...v, urgency: e.target.value }))}>
            <option value="">Not specified</option><option value="routine">Routine</option><option value="soon">Soon</option><option value="urgent">Urgent</option><option value="emergency">Emergency</option>
          </select>
        </div>
        <div className="rounded-lg bg-white p-3">
          <label className="label">Observations (JSON object)</label>
          <textarea className="field min-h-[100px] font-mono text-xs" disabled={!canReview || isReviewed} value={observations} onChange={e => setObservations(e.target.value)}/>
          {record?.extracted_data?.fields?.observations?.suggested_value != null && <div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-indigo-700">Context-based AI suggestion · not yet applied</p>
            <pre className="mt-1 whitespace-pre-wrap text-xs text-slate-800">{JSON.stringify(record.extracted_data.fields.observations.suggested_value, null, 2)}</pre>
            {record.extracted_data.fields.observations.suggestion_reason && <p className="mt-2 text-[11px] leading-5 text-slate-600">{record.extracted_data.fields.observations.suggestion_reason}</p>}
            <button type="button" className="btn-secondary mt-2 !py-2 text-xs" disabled={!canReview || isReviewed} onClick={() => setObservations(JSON.stringify(record.extracted_data.fields?.observations?.suggested_value, null, 2) ?? "{}")}>Use suggestion</button>
          </div>}
        </div>
        {canReview && !isReviewed && <button className="btn-primary w-full" disabled={busy} onClick={applyReview}>{busy ? "Saving clinician review…" : "Confirm review and apply to draft"}</button>}
        {isReviewed && <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-xs font-semibold text-emerald-800"><ShieldCheck size={15}/>Reviewed and applied to the draft handoff. Dispatch remains a separate clinician action.</p>}
      </div>}
    </div>}
    <p className="mt-3 text-[10px] leading-4 text-slate-400">AI output is unverified until a clinician confirms it. It must not be used as a diagnosis or treatment recommendation. Source documents remain the record of origin.</p>
  </section>;
}
