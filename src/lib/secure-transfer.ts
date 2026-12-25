import { generateMnemonic, validateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";

export type HandoffEnvelope = {
  protocol: "handrail.transfer.v1";
  id: string;
  createdAt: string;
  expiresAt: string;
  senderFacility: string;
  recipientFacility: string;
  handoffId: string;
  version: number;
  kdf: "PBKDF2-SHA-256";
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
};

const ITERATIONS = 600_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((b) => binary += String.fromCharCode(b));
  return btoa(binary);
}
function fromBase64(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
async function deriveKey(passphrase: string, salt: Uint8Array) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(passphrase.normalize("NFKD")), "PBKDF2", false, ["deriveKey"]);
  const saltBuffer = Uint8Array.from(salt).buffer;
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBuffer, iterations: ITERATIONS },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export function createRecoveryPassphrase() {
  // 128 bits of cryptographically secure entropy; 12 BIP-39 words.
  return generateMnemonic(wordlist, 128);
}
export async function encryptHandoff(input: {
  handoffId: string; version: number; senderFacility: string; recipientFacility: string;
  clinicalRecord: Record<string, unknown>; expiresInHours?: number;
}, passphrase: string): Promise<HandoffEnvelope> {
  if (!validateMnemonic(passphrase, wordlist)) throw new Error("Recovery phrase is invalid.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + (input.expiresInHours ?? 24) * 3600_000).toISOString();
  const aad = encoder.encode([id, input.handoffId, input.version, expiresAt, input.recipientFacility].join("|"));
  const key = await deriveKey(passphrase, salt);
  const plaintext = encoder.encode(JSON.stringify({ ...input.clinicalRecord, handoffId: input.handoffId, version: input.version }));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad, tagLength: 128 }, key, plaintext);
  return {
    protocol: "handrail.transfer.v1", id, createdAt, expiresAt, senderFacility: input.senderFacility,
    recipientFacility: input.recipientFacility, handoffId: input.handoffId, version: input.version,
    kdf: "PBKDF2-SHA-256", iterations: ITERATIONS, salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(encrypted)),
  };
}
export async function decryptHandoff(envelope: HandoffEnvelope, passphrase: string) {
  if (envelope.protocol !== "handrail.transfer.v1" || envelope.kdf !== "PBKDF2-SHA-256" || envelope.iterations !== ITERATIONS) {
    throw new Error("Unsupported or invalid Handrail transfer package.");
  }
  if (Date.now() > Date.parse(envelope.expiresAt)) throw new Error("This transfer package has expired.");
  if (!validateMnemonic(passphrase.trim().toLowerCase(), wordlist)) throw new Error("Enter the complete recovery phrase.");
  const aad = encoder.encode([envelope.id, envelope.handoffId, envelope.version, envelope.expiresAt, envelope.recipientFacility].join("|"));
  const key = await deriveKey(passphrase.trim().toLowerCase(), fromBase64(envelope.salt));
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(envelope.iv), additionalData: aad, tagLength: 128 },
      key,
      fromBase64(envelope.ciphertext),
    );
    return JSON.parse(decoder.decode(plain)) as Record<string, unknown>;
  } catch {
    throw new Error("The recovery phrase is incorrect or this package has been modified.");
  }
}
export function parseEnvelope(value: string): HandoffEnvelope | HandoffBundleManifest {
  const parsed = JSON.parse(value) as HandoffEnvelope | HandoffBundleManifest;
  if (!parsed || (parsed.protocol !== "handrail.transfer.v1" && parsed.protocol !== "handrail.bundle.v1")) {
    throw new Error("This is not a valid Handrail transfer QR.");
  }
  return parsed;
}


export type HandoffBundleManifest = {
  protocol: "handrail.bundle.v1";
  id: string;
  createdAt: string;
  expiresAt: string;
  senderFacility: string;
  recipientFacility: string;
  handoffId: string;
  version: number;
  kdf: "PBKDF2-SHA-256";
  iterations: number;
  salt: string;
  iv: string;
  fileName: string;
  fileSize: number;
  ciphertextHash: string;
};

export type HandoffBundleDocument = {
  fileName: string;
  mimeType: string;
  fileSize: number;
  dataBase64: string;
};

async function sha256Hex(bytes: Uint8Array) {
  const digestInput = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(digestInput).set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", digestInput);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function encryptHandoffBundle(input: {
  handoffId: string;
  version: number;
  senderFacility: string;
  recipientFacility: string;
  clinicalRecord: Record<string, unknown>;
  documents: HandoffBundleDocument[];
  expiresInHours?: number;
}, passphrase: string) {
  if (!validateMnemonic(passphrase, wordlist)) throw new Error("Recovery phrase is invalid.");
  const totalBytes = input.documents.reduce((sum, doc) => sum + doc.fileSize, 0);
  if (totalBytes > 20 * 1024 * 1024) throw new Error("Offline bundles are limited to 20 MB of source documents.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + (input.expiresInHours ?? 24) * 3600_000).toISOString();
  const aad = encoder.encode([id, input.handoffId, input.version, expiresAt, input.recipientFacility].join("|"));
  const key = await deriveKey(passphrase, salt);
  const plaintext = encoder.encode(JSON.stringify({
    clinicalRecord: input.clinicalRecord,
    documents: input.documents,
  }));
  const encrypted = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad, tagLength: 128 },
    key,
    plaintext,
  ));
  const fileName = `handrail-${id}.hrl`;
  const manifest: HandoffBundleManifest = {
    protocol: "handrail.bundle.v1",
    id,
    createdAt,
    expiresAt,
    senderFacility: input.senderFacility,
    recipientFacility: input.recipientFacility,
    handoffId: input.handoffId,
    version: input.version,
    kdf: "PBKDF2-SHA-256",
    iterations: ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    fileName,
    fileSize: encrypted.byteLength,
    ciphertextHash: await sha256Hex(encrypted),
  };
  return { manifest, blob: new Blob([encrypted], { type: "application/octet-stream" }), fileName };
}

export type DecryptedHandoffBundle = Record<string, unknown> & { handoffId: string; version: number; documents: HandoffBundleDocument[] };

export async function decryptHandoffBundle(
  manifest: HandoffBundleManifest,
  file: File,
  passphrase: string,
): Promise<DecryptedHandoffBundle> {
  if (manifest.protocol !== "handrail.bundle.v1" || manifest.kdf !== "PBKDF2-SHA-256" || manifest.iterations !== ITERATIONS) {
    throw new Error("Unsupported or invalid Handrail offline bundle.");
  }
  if (Date.now() > Date.parse(manifest.expiresAt)) throw new Error("This transfer package has expired.");
  if (file.size !== manifest.fileSize || file.size > 30 * 1024 * 1024) throw new Error("The selected encrypted bundle does not match this QR manifest.");
  if (!validateMnemonic(passphrase.trim().toLowerCase(), wordlist)) throw new Error("Enter the complete recovery phrase.");
  const encrypted = new Uint8Array(await file.arrayBuffer());
  if (await sha256Hex(encrypted) !== manifest.ciphertextHash) throw new Error("The encrypted bundle file does not match the QR manifest.");
  const aad = encoder.encode([manifest.id, manifest.handoffId, manifest.version, manifest.expiresAt, manifest.recipientFacility].join("|"));
  const key = await deriveKey(passphrase.trim().toLowerCase(), fromBase64(manifest.salt));
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(manifest.iv), additionalData: aad, tagLength: 128 },
      key,
      encrypted,
    );
    const payload = JSON.parse(decoder.decode(plain)) as {
      clinicalRecord: Record<string, unknown>;
      documents: HandoffBundleDocument[];
    };
    return {
      ...payload.clinicalRecord,
      handoffId: manifest.handoffId,
      version: manifest.version,
      documents: payload.documents ?? [],
    };
  } catch {
    throw new Error("The recovery phrase is incorrect or this bundle has been modified.");
  }
}
