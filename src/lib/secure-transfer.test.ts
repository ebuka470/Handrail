import { describe, expect, it } from "vitest";
import {
  createRecoveryPassphrase,
  decryptHandoffBundle,
  encryptHandoffBundle,
  parseEnvelope,
} from "./secure-transfer";

const input = {
  handoffId: "10000000-0000-4000-8000-000000000001",
  version: 3,
  senderFacility: "Synthetic Sender Clinic",
  recipientFacility: "Synthetic Receiving Hospital",
  clinicalRecord: {
    patient: { givenName: "Test", familyName: "Patient", localReference: "SYN-001" },
    referralReason: "Synthetic referral for transfer testing",
    clinicalSummary: "No real patient information.",
  },
  documents: [{
    fileName: "synthetic-referral.txt",
    mimeType: "text/plain",
    fileSize: 18,
    dataBase64: "U3ludGhldGljIGRvY3VtZW50",
  }],
};

async function createFixture() {
  const phrase = createRecoveryPassphrase();
  const bundle = await encryptHandoffBundle(input, phrase);
  const file = new File([bundle.blob], bundle.fileName, { type: "application/octet-stream" });
  return { phrase, bundle, file };
}

describe("offline encrypted bundle protocol", () => {
  it("round-trips the clinical packet and supporting documents", async () => {
    const { phrase, bundle, file } = await createFixture();
    const result = await decryptHandoffBundle(bundle.manifest, file, phrase);
    expect(result.handoffId).toBe(input.handoffId);
    expect(result.version).toBe(3);
    expect(result["referralReason"]).toBe(input.clinicalRecord.referralReason);
    expect(result.documents).toHaveLength(1);
    expect(result.documents[0].fileName).toBe("synthetic-referral.txt");
  });

  it("rejects a different but valid recovery phrase", async () => {
    const { bundle, file } = await createFixture();
    const wrongPhrase = createRecoveryPassphrase();
    await expect(decryptHandoffBundle(bundle.manifest, file, wrongPhrase))
      .rejects.toThrow("incorrect or this bundle has been modified");
  });

  it("rejects a tampered encrypted bundle before decryption", async () => {
    const { phrase, bundle, file } = await createFixture();
    const bytes = new Uint8Array(await file.arrayBuffer());
    bytes[0] ^= 1;
    const tamperedBuffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(tamperedBuffer).set(bytes);
    const tamperedFile = new File([tamperedBuffer], bundle.fileName);
    await expect(decryptHandoffBundle(bundle.manifest, tamperedFile, phrase))
      .rejects.toThrow("does not match this QR manifest");
  });

  it("authenticates manifest metadata as AES-GCM additional data", async () => {
    const { phrase, bundle, file } = await createFixture();
    const altered = { ...bundle.manifest, recipientFacility: "Different facility" };
    await expect(decryptHandoffBundle(altered, file, phrase))
      .rejects.toThrow("incorrect or this bundle has been modified");
  });

  it("rejects expired bundles", async () => {
    const { phrase, bundle, file } = await createFixture();
    const expired = { ...bundle.manifest, expiresAt: "2000-01-01T00:00:00.000Z" };
    await expect(decryptHandoffBundle(expired, file, phrase)).rejects.toThrow("expired");
  });

  it("enforces the 20 MB source-document limit", async () => {
    const phrase = createRecoveryPassphrase();
    await expect(encryptHandoffBundle({
      ...input,
      documents: [{ ...input.documents[0], fileSize: 20 * 1024 * 1024 + 1 }],
    }, phrase)).rejects.toThrow("limited to 20 MB");
  });

  it("recognizes a bundle manifest pasted from the QR", async () => {
    const { bundle } = await createFixture();
    expect(parseEnvelope(JSON.stringify(bundle.manifest)).protocol).toBe("handrail.bundle.v1");
  });
});
