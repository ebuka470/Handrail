import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Clock3, FileText, KeyRound, Loader2, Mail, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase";

type Preview = {
  sender_facility: string;
  recipient_facility: string;
  referral_type: string;
  urgency: string;
  supporting_documents: number;
  expires_at: string;
  recipient_email_hint: string;
  identity_assurance: string;
};
type FullPacket = {
  handoff: { id: string; status: string; version: number };
  patient: { given_name: string; family_name: string; date_of_birth: string | null; sex: string | null; local_reference: string | null };
  clinical_record: Record<string, unknown>;
  documents: { id: string; file_name: string; mime_type: string; file_size: number; signed_url: string | null }[];
  assurance: string;
  access_expires_at: string;
};

export default function OnlineReceivePage({ locator }: { locator: string }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [passcode, setPasscode] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [emailLinkSent, setEmailLinkSent] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [packet, setPacket] = useState<FullPacket | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [assurance, setAssurance] = useState("");
  const [grantToken, setGrantToken] = useState("");
  const [receipt, setReceipt] = useState<{ acknowledged_at: string; assurance: string } | null>(null);
  const [receiverName, setReceiverName] = useState("");
  const [receiverRole, setReceiverRole] = useState("");
  const [receiverFacility, setReceiverFacility] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!supabase) { setError("Handrail is not connected to its secure transfer service."); return; }
      const { data, error } = await supabase.functions.invoke("resolve-handoff-transfer", {
        body: { action: "preview", locator },
      });
      if (!alive) return;
      if (error || data?.error) setError(data?.error || error?.message || "Could not load this transfer.");
      else setPreview(data as Preview);
    })();
    return () => { alive = false; };
  }, [locator]);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setVerifiedEmail(data.session?.user.email?.trim().toLowerCase() ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setVerifiedEmail(session?.user.email?.trim().toLowerCase() ?? null);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  async function sendVerificationLink() {
    if (!supabase) return;
    const email = recipientEmail.trim().toLowerCase();
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || email.length > 254) {
      setError("Enter the exact work email designated by the sender.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: emailError } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: window.location.origin + "/receive?locator=" + encodeURIComponent(locator),
        shouldCreateUser: true,
      },
    });
    setBusy(false);
    if (emailError) {
      setError(emailError.message);
      return;
    }
    setEmailLinkSent(true);
    setError("Secure link sent. Open it in this browser to verify the designated email, then return to this page.");
  }

  async function useAnotherEmail() {
    if (supabase) await supabase.auth.signOut();
    setVerifiedEmail(null);
    setEmailLinkSent(false);
    setPasscode("");
  }

  async function unlock() {
    if (!supabase) return;
    if (!verifiedEmail) { setError("Verify the sender-designated email before entering the transfer PIN."); return; }
    setBusy(true);
    setError("");
    const { data: unlocked, error: unlockError } = await supabase.functions.invoke("resolve-handoff-transfer", {
      body: { action: "unlock", locator, passcode },
    });
    if (unlockError || unlocked?.error) {
      setBusy(false);
      setError(unlocked?.error || unlockError?.message || "Could not verify the passcode.");
      return;
    }
    setAssurance(String(unlocked.assurance || ""));
    setGrantToken(String(unlocked.grant_token || ""));
    const { data: full, error: fullError } = await supabase.functions.invoke("resolve-handoff-transfer", {
      body: { action: "full", locator, grant_token: unlocked.grant_token },
    });
    setBusy(false);
    if (fullError || full?.error) {
      setError(full?.error || fullError?.message || "The full handoff could not be opened.");
      return;
    }
    setPacket(full as FullPacket);
    setPasscode("");
  }

  async function acknowledge() {
    if (!supabase || !grantToken) return;
    setBusy(true);
    setError("");
    const { data, error } = await supabase.functions.invoke("resolve-handoff-transfer", {
      body: { action: "acknowledge", locator, grant_token: grantToken, receiver_name: receiverName, receiver_role: receiverRole, receiver_facility: receiverFacility },
    });
    setBusy(false);
    if (error || data?.error) {
      setError(data?.error || error?.message || "Could not record receipt.");
      return;
    }
    setReceipt({
      acknowledged_at: String(data.acknowledged_at || new Date().toISOString()),
      assurance: String(data.assurance || "Receipt recorded"),
    });
  }

  if (packet) {
    const record = packet.clinical_record;
    const patientName = [packet.patient.given_name, packet.patient.family_name].filter(Boolean).join(" ");
    return <div className="min-h-screen bg-[#f4f6fa] px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <a href="/receive" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-600"><ArrowLeft size={16}/>Receive another handoff</a>
        <section className="panel mt-6 p-5 sm:p-7">
          <div className="flex items-center gap-2 text-emerald-700"><CheckCircle2 size={17}/><span className="text-xs font-bold uppercase tracking-widest">Full handoff unlocked</span></div>
          <h1 className="mt-2 text-2xl font-extrabold">{patientName || "Patient handoff"}</h1>
          <p className="mt-1 text-xs text-slate-400">Handoff {packet.handoff.id} · Version {packet.handoff.version}</p>
          <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-900"><ShieldCheck size={14} className="mr-1 inline"/>{packet.assurance}. Access grant expires {new Date(packet.access_expires_at).toLocaleTimeString()}.</div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3"><p className="label">Date of birth</p><p className="text-sm font-semibold">{packet.patient.date_of_birth || "Not recorded"}</p></div>
            <div className="rounded-xl bg-slate-50 p-3"><p className="label">Sex</p><p className="text-sm font-semibold">{packet.patient.sex || "Not recorded"}</p></div>
            <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2"><p className="label">Local reference</p><p className="text-sm font-semibold">{packet.patient.local_reference || "Not recorded"}</p></div>
          </div>
          {[
            ["Referral reason", record.referral_reason],
            ["Clinical summary", record.clinical_summary],
            ["History of presenting illness", record.history_of_presenting_illness],
            ["Relevant history", record.relevant_history],
            ["Medications", record.medications],
            ["Allergies", record.allergies],
            ["Observations", record.observations ? JSON.stringify(record.observations, null, 2) : null],
            ["Requested action", record.requested_action],
            ["Urgency", record.urgency],
          ].map(([label, value]) => <div key={String(label)} className="mt-5 border-t border-slate-100 pt-4">
            <p className="label">{String(label)}</p>
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{value ? String(value) : "Not provided"}</p>
          </div>)}
          <div className="mt-6 border-t border-slate-100 pt-4">
            {error && <p className="mb-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
            {receipt ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800"><CheckCircle2 size={16}/>Receipt acknowledged</div>
              <p className="mt-2 text-xs leading-5 text-emerald-900">Version {packet.handoff.version} · {new Date(receipt.acknowledged_at).toLocaleString()}</p>
              <p className="mt-1 text-[11px] leading-5 text-emerald-800">{receipt.assurance}. This confirms receipt of the packet, not clinical acceptance or transfer of responsibility.</p>
            </div> : <div>
              <h2 className="font-extrabold">Acknowledge receipt</h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">Confirm that this exact version reached your receiving workflow. This does not mean the referral was clinically accepted.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div><label className="label">Your name (optional)</label><input className="field" value={receiverName} onChange={e => setReceiverName(e.target.value)} maxLength={120} placeholder="Name"/></div>
                <div><label className="label">Your role (optional)</label><input className="field" value={receiverRole} onChange={e => setReceiverRole(e.target.value)} maxLength={80} placeholder="Clinician, nurse, records officer…"/></div>
                <div className="sm:col-span-2"><label className="label">Receiving facility (optional)</label><input className="field" value={receiverFacility} onChange={e => setReceiverFacility(e.target.value)} maxLength={180} placeholder="Facility name"/></div>
              </div>
              <p className="mt-2 text-[10px] leading-4 text-slate-400">These details are self-reported and recorded for the handoff audit trail. They are not independent identity or licence verification.</p>
              <button className="btn-primary mt-3 w-full" disabled={busy} onClick={acknowledge}>{busy ? "Recording receipt…" : "Acknowledge version " + packet.handoff.version}</button>
            </div>}
          </div>
          <div className="mt-6 border-t border-slate-100 pt-4">
            <h2 className="font-extrabold">Supporting documents</h2>
            {packet.documents.length ? <div className="mt-3 space-y-2">{packet.documents.map(doc => <a key={doc.id} href={doc.signed_url || undefined} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 text-sm font-semibold text-brand-700">
              <FileText size={17}/><span className="min-w-0 flex-1 truncate">{doc.file_name}</span><span className="text-[10px] text-slate-400">{(doc.file_size / 1024 / 1024).toFixed(2)} MB</span>
            </a>)}</div> : <p className="mt-3 text-sm text-slate-400">No supporting documents attached.</p>}
            <p className="mt-3 text-[10px] leading-4 text-slate-400">Document links are short-lived. If one expires, ask the sender to create a new transfer. Receipt acknowledgement is a separate workflow.</p>
          </div>
        </section>
      </div>
    </div>;
  }

  return <div className="min-h-screen bg-[#f4f6fa] px-4 py-6 sm:px-6">
    <div className="mx-auto max-w-xl">
      <a href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-600"><ArrowLeft size={16}/>Handrail</a>
      <section className="panel mt-6 p-5 sm:p-7">
        <div className="flex items-center gap-2"><ShieldCheck className="text-brand-600"/><span className="text-xs font-bold uppercase tracking-widest text-brand-600">Online secure receiving</span></div>
        <h1 className="mt-2 text-2xl font-extrabold">Review incoming handoff</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">The QR identifies the transfer but does not unlock patient records. First verify the work email designated by the sender using a secure link, then enter the separate one-time PIN. No facility profile or workspace setup is required.</p>
        {error && <div className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-xs leading-5 text-red-700"><AlertCircle size={15} className="mt-0.5 shrink-0"/>{error}</div>}
        {preview ? <>
          <div className="mt-5 rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-3"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Limited preview · Tier 1</p><span className="status status-dispatched">{preview.urgency}</span></div>
            <h2 className="mt-3 text-lg font-extrabold">{preview.referral_type}</h2>
            <div className="mt-4 space-y-3 text-sm">
              <div><p className="label">Sending facility</p><p className="font-semibold">{preview.sender_facility}</p></div>
              <div><p className="label">Intended receiving facility</p><p className="font-semibold">{preview.recipient_facility}</p></div>
              <div><p className="label">Designated recipient email</p><p className="font-semibold">{preview.recipient_email_hint}</p></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">Supporting documents</span><span className="font-semibold">{preview.supporting_documents}</span></div>
              <div className="flex items-center gap-2 text-xs text-slate-500"><Clock3 size={14}/>Expires {new Date(preview.expires_at).toLocaleString()}</div>
            </div>
            <p className="mt-4 rounded-lg bg-slate-50 p-3 text-[11px] leading-5 text-slate-600">Patient identity and source documents are hidden at this stage. {preview.identity_assurance}</p>
          </div>
          {!verifiedEmail ? <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-blue-900"><Mail size={16}/>Verify recipient email</div>
            <p className="mt-1 text-xs leading-5 text-blue-800">Enter the exact work email designated by the sender. Handrail will send a one-time secure link. The full patient record remains locked until this email and the separate PIN are verified.</p>
            <label className="label mt-3">Recipient work email</label>
            <input className="field" type="email" autoComplete="email" value={recipientEmail} onChange={e=>setRecipientEmail(e.target.value)} placeholder="your.work@email.org" maxLength={254}/>
            <button className="btn-primary mt-3 w-full inline-flex items-center justify-center gap-2" disabled={busy} onClick={sendVerificationLink}>
              {busy ? <Loader2 size={15} className="animate-spin"/> : <Mail size={15}/>}
              {busy ? "Sending secure link…" : emailLinkSent ? "Resend secure link" : "Send secure verification link"}
            </button>
            {emailLinkSent ? <p className="mt-2 text-[11px] leading-5 text-blue-800">Open the email link on this device. This page will recognise the verified session automatically.</p> : null}
          </div> : <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
            <div className="flex items-center justify-between gap-3"><p className="text-xs font-bold text-emerald-800"><CheckCircle2 size={14} className="mr-1 inline"/>Email verified: {verifiedEmail}</p><button className="text-[10px] font-semibold text-emerald-800 underline" onClick={useAnotherEmail}>Use another email</button></div>
            <label className="label mt-3">One-time transfer PIN</label>
            <input className="field text-center font-mono text-lg tracking-[.15em]" autoComplete="one-time-code" value={passcode} onChange={e => setPasscode(e.target.value.toUpperCase())} placeholder="Enter 12-character PIN" maxLength={12}/>
            <button className="btn-primary mt-3 w-full inline-flex items-center justify-center gap-2" disabled={busy || passcode.trim().length < 12} onClick={unlock}>
              {busy ? <Loader2 size={15} className="animate-spin"/> : <KeyRound size={15}/>}
              {busy ? "Verifying and opening…" : "Verify PIN and open handoff"}
            </button>
          </div>}
        </> : !error ? <div className="mt-6 flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin"/>Loading limited preview…</div> : null}
      </section>
    </div>
  </div>;
}
