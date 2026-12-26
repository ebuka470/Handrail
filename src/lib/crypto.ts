// Browser-native cryptography primitives. Private keys are non-extractable where possible.
// Trust enrollment, server-side approval, revocation and key rotation are required before production use.
const enc = new TextEncoder();
export async function createDeviceSigningKey() {
  const pair = await crypto.subtle.generateKey({ name:"ECDSA", namedCurve:"P-256" }, false, ["sign","verify"]);
  const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return { privateKey: pair.privateKey, publicKey: pair.publicKey, publicJwk };
}
export async function signTransfer(payload: unknown, privateKey: CryptoKey) {
  const bytes = enc.encode(JSON.stringify(payload));
  const signature = await crypto.subtle.sign({ name:"ECDSA", hash:"SHA-256" }, privateKey, bytes);
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}
export async function verifyTransfer(payload: unknown, signature: string, publicJwk: JsonWebKey) {
  const key = await crypto.subtle.importKey("jwk", publicJwk, { name:"ECDSA", namedCurve:"P-256" }, false, ["verify"]);
  const raw = Uint8Array.from(atob(signature), c => c.charCodeAt(0));
  return crypto.subtle.verify({ name:"ECDSA", hash:"SHA-256" }, key, raw, enc.encode(JSON.stringify(payload)));
}
// Offline verification must display trust provenance and freshness separately; a valid signature alone
// does not prove that the issuer key is currently trusted or that no newer version exists.
