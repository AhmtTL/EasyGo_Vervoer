import type { Locale, Prisma } from "@/generated/prisma/client";
import { enqueue } from "@/server/outbox";

export const contactSubjects = ["ride", "payment", "cancellation", "quote", "refund", "other"] as const;
export type ContactSubject = (typeof contactSubjects)[number];

export interface ContactInput {
  kind: "QUESTION" | "COMPLAINT";
  name: string;
  email: string;
  subject: ContactSubject;
  reference: string | null;
  message: string;
  locale: Locale;
}

/** Mesaj ve işletmeye gidecek bildirim birlikte kaydedilir. Yanıt, referansın gerçek olup olmadığını belli etmez. */
export async function createContact(tx: Prisma.TransactionClient, { subject, reference, ...input }: ContactInput): Promise<string> {
  const booking = reference ? await tx.booking.findFirst({ where: { ref: { equals: reference, mode: "insensitive" }, contactEmail: { equals: input.email, mode: "insensitive" } }, select: { id: true } }) : null;
  const message = [`[${subject}]${reference ? ` ${reference}` : ""}`, input.message].join("\n\n");
  const { id } = await tx.contactRequest.create({ data: { ...input, message, bookingId: booking?.id } });
  await enqueue(tx, { eventKey: `contact:${id}`, type: "contact.received", payload: { contactRequestId: id } });
  return id;
}
