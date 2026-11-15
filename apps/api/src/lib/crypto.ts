import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { encryptionKey } from "../config/env";

export type EncryptedPayload = {
  ciphertext: string;
  iv: string;
  authTag: string;
};

/**
 * AES-256-GCM.
 *
 * The account id is passed as AAD (additional authenticated data): the ciphertext
 * is cryptographically bound to the row it belongs to, so a token copied from one
 * account into another row simply fails to decrypt instead of silently working.
 */
export function encryptToken(plaintext: string, aad: string): EncryptedPayload {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));

  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);

  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptToken(payload: EncryptedPayload, aad: string): string {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey,
    Buffer.from(payload.iv, "base64"),
  );
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(Buffer.from(payload.authTag, "base64"));

  return Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
