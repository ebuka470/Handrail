import { useEffect, useState } from "react";
import { CheckCircle2, Clock3, ShieldCheck } from "lucide-react";
import { supabase } from "../lib/supabase";

type Receipt = {
  id: string;
  acknowledged_at: string;
  assurance_level: "authenticated_member" | "guest_passcode";
  acknowledged_by: string | null;
  facilities?: { name: string } | { name: string }[] | null;
};

export default function HandoffReceiptPanel({ handoffId, versionId, versionNumber }: { handoffId: string; versionId: string; versionNumber: number }) {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!supabase) { setLoading(false); return; }
      const { data } = await supabase.from("acknowledgements")
        .select("id,acknowledged_at,assurance_level,acknowledged_by,facilities(name)")
        .eq("handoff_id", handoffId).eq("handoff_version_id", versionId).maybeSingle();
      if (active) { setReceipt(data as Receipt | null); setLoading(false); }
    })();
    return () => { active = false; };
  }, [handoffId, versionId]);

  const facility = Array.isArray(receipt?.facilities) ? receipt?.facilities[0] : receipt?.facilities;
  return <section className="panel p-5">
    <div className="flex items-center gap-2"><ShieldCheck size={17} className="text-brand-600"/><h2 className="font-extrabold">Receipt status</h2></div>
    {loading ? <p className="mt-3 text-xs text-slate-400">Checking receipt…</p>
      : receipt ? <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50 p-3">
        <div className="flex items-center gap-2 text-sm font-bold text-emerald-800"><CheckCircle2 size={15}/>Acknowledged</div>
        <p className="mt-2 text-xs font-semibold text-emerald-900">{facility?.name ?? "Receiving facility"}</p>
        <p className="mt-1 flex items-center gap-1 text-[11px] text-emerald-800"><Clock3 size={12}/>{new Date(receipt.acknowledged_at).toLocaleString()}</p>
        <p className="mt-2 text-[11px] leading-5 text-emerald-800">{receipt.assurance_level === "authenticated_member" ? "Authenticated receiving-facility account plus transfer passcode." : "Guest passcode receipt only. Receiver identity and professional status were not verified."}</p>
      </div> : <p className="mt-3 text-xs leading-5 text-slate-500">No receipt has been recorded for version {versionNumber}.</p>}
  </section>;
}
