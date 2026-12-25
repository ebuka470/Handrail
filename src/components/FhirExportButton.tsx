import { useState } from "react";
import { Download, FileJson, Loader2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { buildHandoffFhirBundle } from "../lib/fhir-export";
import type { Facility, Handoff, HandoffVersion, Patient } from "../types";

async function blobToBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

export default function FhirExportButton({ handoff, version, patient, sender, recipient, onNotice }: {
  handoff: Handoff;
  version: HandoffVersion;
  patient?: Patient;
  sender: Facility;
  recipient: Facility;
  onNotice: (notice: { kind: "error" | "success"; text: string }) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function exportBundle() {
    if (!supabase || !patient) {
      onNotice({ kind: "error", text: "Patient and storage data are required for FHIR export." });
      return;
    }
    setBusy(true);
    try {
      const { data: rows, error } = await supabase.from("documents")
        .select("id,file_name,mime_type,file_size,storage_path")
        .eq("handoff_version_id", version.id).eq("status", "available");
      if (error) throw new Error("Could not list supporting documents: " + error.message);
      const documents = [];
      let totalBytes = 0;
      for (const row of rows ?? []) {
        const { data: file, error: downloadError } = await supabase.storage.from("handoff-documents").download(row.storage_path);
        if (downloadError || !file) throw new Error("Could not download " + row.file_name + " for export.");
        totalBytes += file.size;
        if (totalBytes > 20 * 1024 * 1024) throw new Error("FHIR export is limited to 20 MB of source documents.");
        documents.push({
          id: row.id,
          fileName: row.file_name,
          mimeType: row.mime_type,
          fileSize: file.size,
          dataBase64: await blobToBase64(file),
        });
      }
      const bundle = buildHandoffFhirBundle({
        handoff,
        version,
        patient,
        sender: { id: sender.id, name: sender.name, facility_type: sender.facility_type },
        recipient: { id: recipient.id, name: recipient.name, facility_type: recipient.facility_type },
        documents,
      });
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/fhir+json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `handrail-${handoff.id}-v${version.version_number}.fhir.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      onNotice({ kind: "success", text: "FHIR R4 collection bundle exported with " + documents.length + " supporting document(s)." });
    } catch (e) {
      onNotice({ kind: "error", text: e instanceof Error ? e.message : "FHIR export failed." });
    } finally {
      setBusy(false);
    }
  }

  return <button className="btn-secondary inline-flex w-full items-center justify-center gap-2" disabled={busy || !patient} onClick={exportBundle}>
    {busy ? <Loader2 size={15} className="animate-spin"/> : <FileJson size={15}/>}
    {busy ? "Preparing FHIR bundle…" : "Export FHIR R4 bundle"}
    {!busy && <Download size={14}/>}
  </button>;
}
