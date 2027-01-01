import type { Mailer } from "@/integrations/mail";
import type { Db } from "@/server/db";
import { deliverEmail } from "@/server/email-delivery";
import { expireProposals } from "@/server/expire-proposals";
import { claimNext, fail, finish, PermanentError, type ClaimedEvent } from "@/server/outbox";
import { contactMail } from "@/worker/contact-mail";
import { invitationMail, loginMail } from "@/worker/auth-mail";

export interface WorkerContext {
  db: Db;
  mailer: Mailer;
  workerId: string;
  /** İşletmenin kendi kutusu: iletişim mesajları ve posta denemesi buraya gider. */
  checkRecipient: string;
  appUrl: string;
  /** Kuyruktaki tek kullanımlık bağlantıları açan anahtar. */
  secret: string;
}

async function handle(context: WorkerContext, event: ClaimedEvent): Promise<void> {
  switch (event.type) {
    case "system.mail_check":
      return deliverEmail(context.db, context.mailer, event.id, {
        to: context.checkRecipient,
        subject: "EasyGo Vervoer · testbericht",
        text: "Dit is een lokaal testbericht. De wachtrij en de e-mailkoppeling werken.",
      });
    case "auth.login_link":
      return deliverEmail(context.db, context.mailer, event.id, await loginMail(context, event));
    case "staff.invitation":
      return deliverEmail(context.db, context.mailer, event.id, await invitationMail(context, event));
    case "contact.received":
      return deliverEmail(context.db, context.mailer, event.id, await contactMail(context, event));
    default:
      throw new PermanentError("NO_HANDLER");
  }
}

/** Bir tur: süresi dolanları kapat, bekleyen işleri sırayla bitir. İşlenen olay sayısını döndürür. */
export async function runOnce(context: WorkerContext, maxEvents = 100): Promise<number> {
  await expireProposals(context.db);
  let processed = 0;
  while (processed < maxEvents) {
    const event = await claimNext(context.db, context.workerId);
    if (!event) break;
    try {
      await handle(context, event);
      await finish(context.db, context.workerId, event.id);
    } catch (error) {
      await fail(context.db, context.workerId, event, error);
    }
    processed += 1;
  }
  return processed;
}
