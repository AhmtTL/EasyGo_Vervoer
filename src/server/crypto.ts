import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

const keyFor = (secret: string) => Buffer.from(hkdfSync("sha256", secret, "", "easygo:outbox", 32));

/** Kuyrukta bekleyen tek kullanımlık bağlantılar veritabanında düz metin durmaz (AES-256-GCM). */
export function seal(secret: string, value: string): Uint8Array<ArrayBuffer> {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(secret), iv);
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Uint8Array.from(Buffer.concat([iv, cipher.getAuthTag(), body]));
}

export function unseal(secret: string, sealed: Uint8Array): string {
  const data = Buffer.from(sealed);
  const decipher = createDecipheriv("aes-256-gcm", keyFor(secret), data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
}
