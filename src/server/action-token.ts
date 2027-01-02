import { createHmac } from "node:crypto";
import type { Prisma, TokenPurpose } from "@/generated/prisma/client";
import { sha256 } from "@/server/crypto";

/**
 * Ham anahtar hiçbir yerde saklanmaz: sunucu sırrıyla kaydın rastgele kimliğinden üretilir, tabloda yalnız özeti durur.
 * Böylece yinelenen istek ve e-posta işi aynı bağlantıyı yeniden kurabilir.
 */
export const tokenFor = (secret: string, id: string) => createHmac("sha256", secret).update(`easygo:action-token:${id}`).digest("base64url");

export async function issueToken(tx: Prisma.TransactionClient, secret: string, input: { bookingId: string; purpose: TokenPurpose; expiresAt: Date }): Promise<string> {
  const id = crypto.randomUUID();
  await tx.actionToken.create({ data: { ...input, id, digest: sha256(tokenFor(secret, id)) } });
  return id;
}
