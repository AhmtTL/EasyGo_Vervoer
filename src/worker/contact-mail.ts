import { z } from "zod";
import type { MailMessage } from "@/integrations/mail";
import type { Db } from "@/server/db";
import type { ClaimedEvent } from "@/server/outbox";

const subjects: Record<string, string> = { ride: "Rit", payment: "Betaling", cancellation: "Annulering", quote: "Offerte op maat", refund: "Terugbetaling", other: "Anders" };

/** İşletmenin kendi kutusuna gider; yanıtla düğmesi müşteriye yazar. Müşteri metni yalnız düz metindir. */
export async function contactMail({ db, checkRecipient }: { db: Db; checkRecipient: string }, event: ClaimedEvent): Promise<MailMessage> {
  const { contactRequestId } = z.object({ contactRequestId: z.uuid() }).parse(event.payload);
  const { kind, name, email, locale, message } = await db.contactRequest.findUniqueOrThrow({ where: { id: contactRequestId } });
  const [head = "", ...body] = message.split("\n\n");
  const [, subject = "", reference = ""] = /^\[(\w+)\]\s*(.*)$/.exec(head) ?? [];
  const topic = subjects[subject] ?? subject;
  return {
    to: checkRecipient,
    replyTo: email,
    subject: `${kind === "COMPLAINT" ? "Klacht" : "Bericht"} via de website · ${topic}`,
    text: [`Naam: ${name}`, `E-mail: ${email}`, `Taal: ${locale}`, `Onderwerp: ${topic}`, ...(reference ? [`Referentie: ${reference}`] : []), "", body.join("\n\n")].join("\n"),
  };
}
