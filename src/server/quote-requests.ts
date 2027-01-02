import type { Locale, Prisma } from "@/generated/prisma/client";
import { pickupInstant } from "@/domain/trip";
import { enqueue } from "@/server/outbox";
import { nextRef } from "@/server/sequence";

export interface QuoteRequestInput {
  name: string;
  email: string;
  phone: string;
  locale: Locale;
  message: string | null;
  rides: { points: { id: string | null; text: string }[]; date: string; time: string; occurrence?: "first" | "second"; arrival?: boolean; passengers: number }[];
}

/** Otomatik fiyat verilemeyen rota. Yolculuk kaydı oluşmaz; adres yazıldığı gibi saklanır ve fiyat elle verilir. */
export async function createQuoteRequest(tx: Prisma.TransactionClient, { rides, ...contact }: QuoteRequestInput, capacity: number): Promise<string> {
  const reasonCode = rides.some((ride) => ride.points.some((point) => !point.id)) ? "ADDRESS_UNKNOWN" : rides.some((ride) => ride.passengers > capacity) ? "CAPACITY" : "ROUTE";
  const { id } = await tx.quoteRequest.create({
    data: {
      ...contact,
      email: contact.email.toLowerCase(),
      ref: await nextRef(tx, "quote-request"),
      reasonCode,
      rides: {
        create: rides.map((ride, index) => {
          const at = pickupInstant(ride);
          return {
            seq: index + 1,
            passengers: ride.passengers,
            [ride.arrival ? "targetArrivalAt" : "pickupAt"]: at ?? null,
            stops: {
              create: ride.points.map(({ id: ref, text }, position) => ({ seq: position + 1, source: ref ? (ref.startsWith("place:") ? "POPULAR" : "ADDRESS") : "TEXT", sourceRef: ref?.slice(ref.indexOf(":") + 1) ?? null, address: text })),
            },
          };
        }),
      },
    },
  });
  await enqueue(tx, { eventKey: `quote-requested:${id}`, type: "quote.requested", payload: { quoteRequestId: id } });
  return id;
}
