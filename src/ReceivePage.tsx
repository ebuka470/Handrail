import { useEffect, useState } from "react";
import { ArrowLeft, Camera, Loader2, QrCode } from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import OnlineReceivePage from "./OnlineReceivePage";

function readLocator(value: string): { locator: string; facilityId: string | null } | null {
  const input = value.trim();
  if (!input) return null;
  try {
    const parsed = new URL(input);
    if (parsed.pathname !== "/receive") return null;
    const locator = parsed.searchParams.get("locator");
    const facilityId = parsed.searchParams.get("facility");
    if (!locator) return null;
    if (facilityId && !/^[0-9a-f-]{36}$/i.test(facilityId)) return null;
    return { locator, facilityId };
  } catch {
    return /^[A-Za-z0-9_-]{30,200}$/.test(input) ? { locator: input, facilityId: null } : null;
  }
}

export default function ReceivePage() {
  const [locator, setLocator] = useState(() => new URLSearchParams(window.location.search).get("locator") ?? "");
  const [facilityId, setFacilityId] = useState(() => new URLSearchParams(window.location.search).get("facility"));
  const [manual, setManual] = useState("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;
    let scanner: Html5Qrcode | null = null;
    (async () => {
      try {
        scanner = new Html5Qrcode("handrail-qr-reader");
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          decoded => {
            const value = readLocator(decoded);
            if (!value) {
              setError("That QR code is not a Handrail transfer link.");
              return;
            }
            setLocator(value.locator);
            setFacilityId(value.facilityId);
            setScanning(false);
            scanner?.stop().catch(() => {});
          },
          () => {},
        );
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Camera access is unavailable. You can enter the transfer link manually.");
          setScanning(false);
        }
      }
    })();
    return () => {
      cancelled = true;
      scanner?.stop().catch(() => {});
    };
  }, [scanning]);

  if (locator) return <OnlineReceivePage locator={locator} facilityId={facilityId}/>;

  function submitManual() {
    const value = readLocator(manual);
    if (!value) {
      setError("Enter a valid Handrail transfer link or locator.");
      return;
    }
    setError("");
    setLocator(value.locator);
    setFacilityId(value.facilityId);
    window.history.replaceState({}, "", "/receive?locator=" + encodeURIComponent(value.locator) + (value.facilityId ? "&facility=" + encodeURIComponent(value.facilityId) : ""));
  }

  return <div className="min-h-screen bg-[#f4f6fa] px-4 py-6 sm:px-6">
    <div className="mx-auto max-w-xl">
      <a href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-600"><ArrowLeft size={16}/>Handrail</a>
      <section className="panel mt-6 p-5 sm:p-7">
        <div className="flex items-center gap-2 text-brand-700"><QrCode size={18}/><span className="text-xs font-bold uppercase tracking-widest">Receive a handoff</span></div>
        <h1 className="mt-2 text-2xl font-extrabold">Scan transfer QR</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">No Handrail account or facility setup is required. Scan the QR shared by the sender, then enter the separate one-time PIN to open the handoff.</p>
        <button className="btn-primary mt-5 inline-flex w-full items-center justify-center gap-2" onClick={() => { setError(""); setScanning(value => !value); }}>
          {scanning ? <Loader2 size={16} className="animate-spin"/> : <Camera size={16}/>}
          {scanning ? "Stop scanner" : "Open camera scanner"}
        </button>
        <div id="handrail-qr-reader" className={scanning ? "mt-3 overflow-hidden rounded-xl border bg-black" : "hidden"}/>
        <div className="my-5 flex items-center gap-3 text-[10px] font-bold uppercase tracking-widest text-slate-400"><span className="h-px flex-1 bg-slate-200"/>Or enter link manually<span className="h-px flex-1 bg-slate-200"/></div>
        <label className="label">Handrail transfer link or locator</label>
        <input className="field" value={manual} onChange={event => setManual(event.target.value)} placeholder="Paste the transfer link"/>
        {error ? <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p> : null}
        <button className="btn-secondary mt-3 w-full" onClick={submitManual}>Continue to handoff</button>
        <p className="mt-4 text-[10px] leading-4 text-slate-400">The QR only identifies the transfer. Patient details remain protected until the separate PIN is verified.</p>
      </section>
    </div>
  </div>;
}
