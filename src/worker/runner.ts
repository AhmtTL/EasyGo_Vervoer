import type { Mailer } from "@/integrations/mail";
import type { Db } from "@/server/db";
import { deliverEmail, skipEmail } from "@/server/email-delivery";
import { expireProposals } from "@/server/expire-proposals";
import { currentCheckout } from "@/integrations/checkout";
import { processRefunds, reconcile } from "@/server/refunds";
import { dayStart } from "@/server/requests";
import { addDays, today } from "@/domain/local-time";
import { checkPayments } from "@/server/payments";
import { claimNext, fail, finish, PermanentError, type ClaimedEvent } from "@/server/outbox";
import { removeStaleQuotes } from "@/server/trips";
import { confirmedMail, expiredMail, linkMail, proposedMail, quoteRequestMail, receivedMail, rejectedMail, requestedMail, withdrawnMail } from "@/worker/booking-mail";
import { contactMail } from "@/worker/contact-mail";
import { paymentLinkMail, paymentOpenMail, paymentReceivedMail, rideCompletedMail } from "@/worker/payment-mail";
import { cancelledMail, decidedMail, disputeMail, disputeResolvedMail, movedMail, refundedMail } from "@/worker/cancellation-mail";
import { notifyMember } from "@/server/member";
import { confirmAddressMail, emailChangedMail, invitationMail, loginMail, privacyMail } from "@/worker/auth-mail";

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
    case "auth.register_link":
    case "auth.email_link":
      return deliverEmail(context.db, context.mailer, event.id, await confirmAddressMail(context, event, event.type === "auth.register_link" ? "register" : "newEmail"));
    case "auth.email_changed":
      return deliverEmail(context.db, context.mailer, event.id, emailChangedMail(context, event));
    case "privacy.requested":
      return deliverEmail(context.db, context.mailer, event.id, await privacyMail(context, event));
    case "staff.invitation":
      return deliverEmail(context.db, context.mailer, event.id, await invitationMail(context, event));
    case "contact.received":
      return deliverEmail(context.db, context.mailer, event.id, await contactMail(context, event));
    case "booking.received":
      return deliverEmail(context.db, context.mailer, event.id, await receivedMail(context, event));
    case "booking.requested":
      return deliverEmail(context.db, context.mailer, event.id, await requestedMail(context, event));
    case "booking.withdrawn":
    case "booking.withdrawn_office":
      return deliverEmail(context.db, context.mailer, event.id, await withdrawnMail(context, event, event.type === "booking.withdrawn_office"));
    case "booking.confirmed":
      return deliverEmail(context.db, context.mailer, event.id, await confirmedMail(context, event));
    case "booking.proposed":
      return deliverEmail(context.db, context.mailer, event.id, await proposedMail(context, event));
    case "booking.rejected":
      return deliverEmail(context.db, context.mailer, event.id, await rejectedMail(context, event));
    case "booking.expired":
      return deliverEmail(context.db, context.mailer, event.id, await expiredMail(context, event));
    case "booking.link":
      return deliverEmail(context.db, context.mailer, event.id, await linkMail(context, event));
    case "payment.received":
      return deliverEmail(context.db, context.mailer, event.id, await paymentReceivedMail(context, event));
    case "payment.link":
      return deliverEmail(context.db, context.mailer, event.id, await paymentLinkMail(context, event));
    case "payment.open": {
      const mail = await paymentOpenMail(context, event);
      return "skip" in mail ? skipEmail(context.db, event.id, mail.to, mail.skip) : deliverEmail(context.db, context.mailer, event.id, mail);
    }
    case "ride.completed":
      return deliverEmail(context.db, context.mailer, event.id, await rideCompletedMail(context, event));
    case "ride.cancelled":
    case "ride.cancelled_office":
      return deliverEmail(context.db, context.mailer, event.id, await cancelledMail(context, event, event.type === "ride.cancelled_office"));
    case "ride.moved":
      return deliverEmail(context.db, context.mailer, event.id, await movedMail(context, event));
    case "cancellation.decided":
      return deliverEmail(context.db, context.mailer, event.id, await decidedMail(context, event));
    case "refund.completed":
      return deliverEmail(context.db, context.mailer, event.id, await refundedMail(context, event));
    case "dispute.received":
    case "dispute.received_office":
      return deliverEmail(context.db, context.mailer, event.id, await disputeMail(context, event, event.type === "dispute.received_office"));
    case "dispute.resolved":
      return deliverEmail(context.db, context.mailer, event.id, await disputeResolvedMail(context, event));
    case "quote.requested":
      return deliverEmail(context.db, context.mailer, event.id, await quoteRequestMail(context, event));
    default:
      throw new PermanentError("NO_HANDLER");
  }
}

/** Bir tur: süresi dolanları kapat, bekleyen işleri sırayla bitir. İşlenen olay sayısını döndürür. */
export async function runOnce(context: WorkerContext, maxEvents = 100): Promise<number> {
  await expireProposals(context.db);
  await removeStaleQuotes(context.db);
  // Sağlayıcı yanıt vermese de kuyruk ilerler.
  await checkPayments(context.db, currentCheckout);
  await processRefunds(context.db, currentCheckout);
  const date = today();
  await reconcile(context.db, currentCheckout, { start: dayStart(addDays(date, -1)), end: dayStart(date) }).catch((error: Error) => console.error("karşılaştırma yapılamadı:", error.name));
  let processed = 0;
  while (processed < maxEvents) {
    const event = await claimNext(context.db, context.workerId);
    if (!event) break;
    try {
      await handle(context, event);
      await notifyMember(context.db, event);
      await finish(context.db, context.workerId, event.id);
    } catch (error) {
      await fail(context.db, context.workerId, event, error);
    }
    processed += 1;
  }
  return processed;
}
