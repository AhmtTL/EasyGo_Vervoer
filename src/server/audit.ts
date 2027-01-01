import type { Prisma } from "@/generated/prisma/client";

export interface Actor {
  id: string | null;
  label: string;
  requestId?: string;
}

interface AuditEntry {
  action: string;
  targetType: "user" | "invitation" | "driver" | "vehicle" | "block" | "customer";
  targetId: string;
  before?: Prisma.InputJsonObject;
  after?: Prisma.InputJsonObject;
  reason?: string;
}

/** İş kararıyla aynı işlemde yazılır. Anahtar, TOTP sırrı ve müşteri iletişim değeri yazılmaz. */
export const audit = (tx: Prisma.TransactionClient, actor: Actor, entry: AuditEntry) =>
  tx.auditLog.create({ data: { ...entry, actorId: actor.id, actorLabel: actor.label, requestId: actor.requestId } });
