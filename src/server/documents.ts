import type { DocumentType, Prisma } from "@/generated/prisma/client";
import { toLocal } from "@/domain/local-time";
import { createLocalDocumentStore, type DocumentStore } from "@/integrations/documents";
import { ApiError } from "@/server/api-error";
import type { Db } from "@/server/db";
import { getEnv } from "@/server/env";
import { nextInvoiceNumber, nextRef } from "@/server/sequence";

type Tx = Prisma.TransactionClient;
export const currentStore = (): DocumentStore => createLocalDocumentStore(getEnv().DOCUMENT_ROOT);

interface Source {
  id: string;
  locale: "NL" | "EN" | "TR";
  rides: { id: string; acceptedQuoteRide: { vatBps: number; grossCents: number } }[];
}

/** Her tahsilat için tek satış belgesi. Numara belgeyle aynı işlemde verilir; PDF'i worker hazırlar. */
export async function issueInvoice(tx: Tx, booking: Source, settlement: { id: string; amountCents: number; receivedAt: Date }): Promise<string> {
  const issuedAt = new Date();
  const document = await tx.document.create({
    data: {
      bookingId: booking.id,
      type: "INVOICE",
      number: await nextInvoiceNumber(tx, toLocal(issuedAt.toISOString()).date.slice(0, 4)),
      sourceType: "SETTLEMENT",
      sourceId: settlement.id,
      settlementId: settlement.id,
      locale: booking.locale,
      totalCents: settlement.amountCents,
      vatBps: booking.rides[0]!.acceptedQuoteRide.vatBps,
      issuedAt,
    },
  });
  return document.id;
}

/** Her biten yolculuk için tek ritbewijs; ödemeden bağımsızdır. */
export async function issueRideReceipt(tx: Tx, booking: Source, rideId: string, completedAt: Date): Promise<string> {
  const { vatBps, grossCents } = booking.rides.find((ride) => ride.id === rideId)!.acceptedQuoteRide;
  const document = await tx.document.create({ data: { bookingId: booking.id, type: "RIDE_RECEIPT", number: await nextRef(tx, "ride-receipt"), sourceType: "RIDE", sourceId: rideId, rideId, locale: booking.locale, totalCents: grossCents, vatBps, issuedAt: completedAt } });
  return document.id;
}

/** Dosya bir kez üretilir; kesilen iş yeniden başlarsa kayıtlı dosya kullanılır. */
export async function storedPdf(db: Db, store: DocumentStore, documentId: string, render: () => Promise<Buffer>): Promise<{ number: string; type: DocumentType; content: Buffer }> {
  const document = await db.document.findUniqueOrThrow({ where: { id: documentId }, include: { file: true } });
  if (document.file) return { number: document.number, type: document.type, content: await store.get(document.file.storageKey) };
  const content = await render();
  const file = await store.put(`documents/${document.issuedAt.getUTCFullYear()}/${crypto.randomUUID()}.pdf`, content);
  await db.$transaction(async (tx) => {
    const saved = await tx.privateFile.create({ data: { ...file, contentType: "application/pdf", originalName: `${document.number}.pdf` } });
    await tx.document.update({ where: { id: documentId }, data: { fileId: saved.id } });
  });
  return { number: document.number, type: document.type, content };
}

/** bookingId verilirse belge yalnız o rezervasyona aitse açılır; yanıt belgenin varlığını sızdırmaz. */
export async function openDocument(db: Db, store: DocumentStore, id: string, bookingId?: string): Promise<{ number: string; content: Buffer }> {
  const document = await db.document.findFirst({ where: { id, ...(bookingId && { bookingId }) }, include: { file: { select: { storageKey: true } } } });
  if (!document) throw new ApiError(404, "NOT_FOUND");
  if (!document.file) throw new ApiError(409, "DOCUMENT_NOT_READY");
  return { number: document.number, content: await store.get(document.file.storageKey) };
}

export const pdfResponse = ({ number, content }: { number: string; content: Buffer }) =>
  new Response(new Uint8Array(content), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${number}.pdf"`, "cache-control": "private, no-store", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff" } });

export const documentView = (document: { id: string; type: DocumentType; number: string; totalCents: number; issuedAt: Date; fileId: string | null; rideId: string | null }) => ({
  id: document.id,
  type: document.type,
  number: document.number,
  // Düzeltme belgesi müşteriye dönen tutardır; listelerde eksi görünür.
  totalCents: document.type === "CREDIT_NOTE" ? -document.totalCents : document.totalCents,
  issuedAt: document.issuedAt.toISOString(),
  rideId: document.rideId,
  ready: document.fileId !== null,
});
export type DocumentView = ReturnType<typeof documentView>;
