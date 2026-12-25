import { useState } from "react";
import QRCode from "qrcode";
import { Copy, KeyRound, Link2, Loader2, QrCode, ShieldCheck, UserRoundCheck, Users } from "lucide-react";
import { supabase } from "../lib/supabase";
import type { Handoff } from "../types";

type Notice = { kind: "error" | "success"; text: string };
type CreatedTransfer = { transfer_id: string; locator: string; passcode: string; expires_at: string; guest_access_enabled: boolean };

export default function OnlineTransferPanel({ handoff, versionNumber, canCreate, onNotice }: {
  handoff: Handoff;
  versionNumber: number;
  canCreate: boolean;
  onNotice: (notice: Notice) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [expires, setExpires] = useState("24");
  const [guestAccess, setGuestAccess] = useState(false);
  const [created, setCreated] = useState<CreatedTransfer | null>(null);
  const [qr, setQr] = useState("");

  const canGenerate = canCreate && versionNumber === handoff.current_version && handoff.status === "dispatched";

  async function generate() {
    if (!supabase) return;
    setBusy(true);
    setCreated(null);
    setQr("");
    const { data, error } = await supabase.functions.invoke("create-handoff-transfer", {
      body: {
        handoff_id: handoff.id,
        expires_in_hours: Number(expires),
        guest_access_enabled: guestAccess,
      },
    });
    if (error || data?.error) {
      setBusy(false);
      onNotice({ kind: "error", text: data?.error || error?.message || "Could not create an online transfer." });
      return;
    }
    try {
      const locator = String(data.locator || "");
      if (!locator) throw new Error("The transfer service did not return a locator.");
      const url = new URL("/receive", window.location.origin);
      url.searchParams.set("locator", locator);
      const image = await QRCode.toDataURL(url.toString(), { errorCorrectionLevel: "M", margin: 2, width: 360 });
      setCreated({
        transfer_id: String(data.transfer_id),
        locator,
        passcode: String(data.passcode),
        expires_at: String(data.expires_at),
        guest_access_enabled: Boolean(data.guest_access_enabled),
      });
      setQr(image);
      onNotice({ kind: "success", text: "Online transfer created. The passcode is shown once; share it separately from the QR." });
    } catch (e) {
      onNotice({ kind: "error", text: e instanceof Error ? e.message : "Could not render the transfer QR." });
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (!supabase || !created) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("revoke-handoff-transfer", {
      body: { transfer_id: created.transfer_id },
    });
    setBusy(false);
    if (error || data?.error) {
      onNotice({ kind: "error", text: data?.error || error?.message || "Could not revoke this transfer." });
      return;
    }
    setCreated(null);
    setQr("");
    onNotice({ kind: "success", text: "Online transfer revoked. Its locator and access grant can no longer be used." });
  }

  async function copyPasscode() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.passcode);
      onNotice({ kind: "success", text: "Passcode copied. Send it through a separate channel from the QR." });
    } catch {
      onNotice({ kind: "error", text: "Clipboard access is unavailable. Select and copy the passcode manually." });
    }
  }

  return <section className="panel p-5">
    <div className="flex items-center gap-2"><Link2 size={18} className="text-brand-600"/><h2 className="font-extrabold">Online secure transfer</h2></div>
    <p className="mt-2 text-xs leading-5 text-slate-500">Create a server-controlled QR locator and a separate one-time passcode. The QR contains no patient details and cannot unlock the full record by itself.</p>
    {!canGenerate && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">{versionNumber !== handoff.current_version ? "Only the current version can be transferred." : handoff.status !== "dispatched" ? "Dispatch this handoff after clinician review before creating an online transfer." : "Only the sending facility can create an online transfer."}</p>}
    <div className="mt-4">
      <label className="label">Link expiry</label>
      <select className="field" value={expires} onChange={e => setExpires(e.target.value)}>
        <option value="6">6 hours</option><option value="24">24 hours</option><option value="48">48 hours</option>
      </select>
    </div>
    <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3">
      <input type="checkbox" className="mt-1" checked={guestAccess} onChange={e => setGuestAccess(e.target.checked)}/>
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-sm font-bold text-ink"><Users size={15}/>Allow passcode-only guest access</span>
        <span className="mt-1 block text-[11px] leading-5 text-slate-500">When off, the receiver must sign in and be an active member of the receiving facility. When on, anyone with the QR and separate passcode can access the packet; their professional identity is not verified.</span>
      </span>
    </label>
    <button className="btn-primary mt-3 w-full inline-flex items-center justify-center gap-2" disabled={!canGenerate || busy} onClick={generate}>
      {busy ? <Loader2 size={15} className="animate-spin"/> : <QrCode size={15}/>}
      {busy ? "Creating secure transfer…" : "Create online transfer"}
    </button>
    {created && qr && <div className="mt-4 space-y-3">
      <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
        <img src={qr} alt="Online Handrail transfer QR locator" className="mx-auto w-full max-w-[250px]"/>
        <p className="mt-2 text-[11px] text-slate-500">QR locator only · no patient details or access passcode</p>
      </div>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
        <div className="flex items-center gap-2 text-xs font-bold text-amber-900"><KeyRound size={15}/>Separate one-time passcode</div>
        <p className="mt-2 break-all font-mono text-xl font-extrabold tracking-[.12em] text-amber-950">{created.passcode}</p>
        <button onClick={copyPasscode} className="btn-secondary mt-2 inline-flex items-center gap-2"><Copy size={14}/>Copy passcode</button>
        <p className="mt-2 text-[11px] leading-5 text-amber-800">Share this passcode separately from the QR. It is displayed only once and cannot be recovered from Handrail.</p>
      </div>
      <button className="btn-secondary w-full border border-red-200 bg-red-50 text-red-700" disabled={busy} onClick={revoke}>Revoke this transfer</button>
      <div className="rounded-lg bg-slate-50 p-3 text-[11px] leading-5 text-slate-600">
        <p className="flex items-center gap-2 font-semibold"><ShieldCheck size={14}/>Access controls</p>
        <p className="mt-1">{created.guest_access_enabled ? "Guest mode: passcode possession only; professional identity is not verified." : "Facility mode: authenticated account and active receiving-facility membership are required, in addition to the passcode."}</p>
        <p className="mt-1">Expires {new Date(created.expires_at).toLocaleString()}. The access grant lasts 10 minutes after successful verification.</p>
      </div>
    </div>}
    <p className="mt-3 flex items-start gap-2 text-[10px] leading-4 text-slate-400"><UserRoundCheck size={13} className="mt-0.5 shrink-0"/>A passcode proves possession of a secret, not professional licensure. Facility membership is a separate check and does not itself prove licensure.</p>
  </section>;
}
