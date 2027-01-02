import type { MailMessage, Mailer } from "@/integrations/mail";
import type { Db } from "@/server/db";
import { PermanentError } from "@/server/outbox";

/** Gönderilmeyen ileti nedeniyle kayıtta kalır (EC-20). */
export async function skipEmail(db: Db, outboxId: string, target: string, reason: string): Promise<void> {
  await db.delivery.createMany({ data: [{ outboxId, channel: "EMAIL", target, status: "SKIPPED", skipReason: reason }], skipDuplicates: true });
}

/** Olay + kanal + hedef başına tek teslimat. Sonucu belirsiz gönderim körlemesine yinelenmez. */
export async function deliverEmail(db: Db, mailer: Mailer, outboxId: string, message: MailMessage): Promise<void> {
  const key = { outboxId, channel: "EMAIL" as const, target: message.to };
  await db.delivery.createMany({ data: [key], skipDuplicates: true });
  const delivery = await db.delivery.findUniqueOrThrow({ where: { outboxId_channel_target: key } });

  if (["SENT", "DELIVERED", "SKIPPED"].includes(delivery.status)) return;
  if (delivery.status === "SENDING" || delivery.status === "UNKNOWN") {
    await db.delivery.update({ where: { id: delivery.id }, data: { status: "UNKNOWN", lastErrorCode: "RESULT_UNKNOWN" } });
    throw new PermanentError("DELIVERY_RESULT_UNKNOWN");
  }

  await db.delivery.update({ where: { id: delivery.id }, data: { status: "SENDING", attempts: { increment: 1 } } });
  let messageId: string;
  try {
    ({ messageId } = await mailer.send(message));
  } catch (error) {
    const code = (error as { code?: string }).code ?? "MAIL_ERROR";
    await db.delivery.update({ where: { id: delivery.id }, data: { status: "PENDING", lastErrorCode: code } });
    throw error;
  }
  await db.delivery.update({
    where: { id: delivery.id },
    data: { status: "SENT", sentAt: new Date(), providerMessageId: messageId, lastErrorCode: null },
  });
}
