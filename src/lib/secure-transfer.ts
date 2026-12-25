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
export function parseEnvelope(value: string): HandoffEnvelope {
  const parsed = JSON.parse(value) as HandoffEnvelope;
  if (!parsed || parsed.protocol !== "handrail.transfer.v1") throw new Error("This is not a valid Handrail transfer QR.");
  return parsed;
}
