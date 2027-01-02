import type { Prisma } from "@/generated/prisma/client";

export interface Actor {
  id: string | null;
  label: string;
  requestId?: string;
}

/** Oturumla çalışan yönetici. */
export type StaffActor = Actor & { id: string };

interface AuditEntry {
  action: string;
  targetType: "user" | "invitation" | "driver" | "vehicle" | "block" | "customer" | "pricing" | "policy" | "costs" | "operation" | "area" | "place" | "booking" | "availability" | "payment" | "day" | "cancellation";
  targetId: string;
  before?: Prisma.InputJsonObject;
  after?: Prisma.InputJsonObject;
  reason?: string;
}

/** İş kararıyla aynı işlemde yazılır. Anahtar, TOTP sırrı ve müşteri iletişim değeri yazılmaz. */
export const audit = (tx: Pick<Prisma.TransactionClient, "auditLog">, actor: Actor, entry: AuditEntry) =>
  tx.auditLog.create({ data: { ...entry, actorId: actor.id, actorLabel: actor.label, requestId: actor.requestId } });
