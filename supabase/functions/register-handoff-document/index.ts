import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers });

type SupportedMime = "application/pdf" | "image/jpeg" | "image/png" | "image/webp";

function matchesSignature(bytes: Uint8Array, mime: SupportedMime): boolean {
  if (mime === "application/pdf") {
    return bytes.length >= 5 && String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-";
  }
  if (mime === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === "image/png") {
    return bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  }
  return bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed." });

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const auth = req.headers.get("Authorization");
  if (!url || !anon || !secret) return reply(503, { error: "Document service is not configured." });
  if (!auth) return reply(401, { error: "Sign in required." });

  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return reply(401, { error: "Session could not be verified." });

  const admin = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let storagePath = "";
  try {
    const body = await req.json();
    const versionId = String(body.handoff_version_id || "");
    storagePath = String(body.storage_path || "");
    const name = String(body.file_name || "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
    const mime = String(body.mime_type || "") as SupportedMime;
    const declaredSize = Number(body.file_size || 0);

    if (!/^[0-9a-f-]{36}$/i.test(versionId) || !name || name.length > 180 ||
        !Number.isSafeInteger(declaredSize) || declaredSize < 1 || declaredSize > 15 * 1024 * 1024) {
      return reply(400, { error: "Invalid document metadata." });
    }
    if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(mime)) {
      return reply(415, { error: "Unsupported file type." });
    }

    const { data: version } = await admin.from("handoff_versions")
      .select("id,handoff_id,version_number").eq("id", versionId).single();
    if (!version) return reply(404, { error: "Handoff version not found." });

    const { data: handoff } = await admin.from("handoffs")
      .select("id,status,current_version,sender_facility_id")
      .eq("id", version.handoff_id).single();
    if (!handoff || handoff.status !== "draft" || handoff.current_version !== version.version_number) {
      return reply(409, { error: "Documents can only be added to the current draft version." });
    }

    const { data: member } = await admin.from("facility_memberships")
      .select("id,role").eq("facility_id", handoff.sender_facility_id)
      .eq("user_id", user.id).eq("active", true)
      .in("role", ["owner", "admin", "clinician"]).maybeSingle();
    if (!member) return reply(403, { error: "Only active clinical staff at the sending facility can attach documents." });

    const prefix = handoff.id + "/" + version.id + "/";
    if (!storagePath.startsWith(prefix) || storagePath.includes("..") ||
        storagePath.split("/").length !== 3) {
      return reply(400, { error: "Storage path is not valid for this handoff version." });
    }
    const objectName = storagePath.slice(prefix.length);
    const { data: objects, error: listError } = await admin.storage
      .from("handoff-documents").list(handoff.id + "/" + version.id, { search: objectName });
    if (listError || !objects?.some((object: { name: string }) => object.name === objectName)) {
      return reply(404, { error: "Uploaded object was not found in private storage." });
    }

    const { data: file, error: downloadError } = await admin.storage
      .from("handoff-documents").download(storagePath);
    if (downloadError || !file) return reply(404, { error: "Uploaded object could not be read." });

    if (file.size !== declaredSize || file.size < 1 || file.size > 15 * 1024 * 1024) {
      await admin.storage.from("handoff-documents").remove([storagePath]);
      return reply(400, { error: "The uploaded file size does not match its declared size." });
    }
    const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    if (!matchesSignature(bytes, mime)) {
      await admin.storage.from("handoff-documents").remove([storagePath]);
      return reply(415, { error: "The file contents do not match the selected file type." });
    }

    const { data: doc, error: insertError } = await admin.from("documents").insert({
      handoff_version_id: version.id,
      uploaded_by: user.id,
      storage_path: storagePath,
      file_name: name,
      mime_type: mime,
      file_size: file.size,
      status: "available",
    }).select("id,file_name,mime_type,file_size,status").single();

    if (insertError || !doc) {
      await admin.storage.from("handoff-documents").remove([storagePath]);
      return reply(500, { error: "Could not register the uploaded document." });
    }

    const { error: auditError } = await admin.from("audit_events").insert({
      actor_id: user.id,
      facility_id: handoff.sender_facility_id,
      handoff_id: handoff.id,
      event_type: "document.uploaded",
      event_data: {
        document_id: doc.id,
        version: version.version_number,
        mime_type: mime,
        file_size: file.size,
        signature_verified: true,
      },
    });
    if (auditError) {
      await admin.from("documents").delete().eq("id", doc.id);
      await admin.storage.from("handoff-documents").remove([storagePath]);
      return reply(500, { error: "The upload could not be recorded in the audit trail. Please retry." });
    }

    return reply(200, { document: doc });
  } catch {
    if (storagePath) {
      // Best-effort cleanup: this path is UUID-scoped to the draft version above.
      await admin.storage.from("handoff-documents").remove([storagePath]);
    }
    return reply(500, { error: "Document registration failed." });
  }
});
