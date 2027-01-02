import type { Prisma } from "@/generated/prisma/client";

const series = { booking: ["EG", 1001], "quote-request": ["OF", 1001], "ride-receipt": ["RB", 1001] } as const;

/** Sıradaki referans. Satır kilidi işlem bitene kadar sürer; aynı numara iki kez verilmez. */
export async function nextRef(tx: Prisma.TransactionClient, key: keyof typeof series): Promise<string> {
  const [prefix, first] = series[key];
  return `${prefix}-${await nextValue(tx, key, first)}`;
}

/** Satış belgesi yıl içinde sıralıdır: 2027-0053. */
export async function nextInvoiceNumber(tx: Prisma.TransactionClient, year: string): Promise<string> {
  return `${year}-${String(await nextValue(tx, `invoice:${year}`, 1)).padStart(4, "0")}`;
}

/** Düzeltme belgesinin kendi yıllık sırası vardır: C2027-0001. */
export async function nextCreditNumber(tx: Prisma.TransactionClient, year: string): Promise<string> {
  return `C${year}-${String(await nextValue(tx, `credit:${year}`, 1)).padStart(4, "0")}`;
}

async function nextValue(tx: Prisma.TransactionClient, key: string, first: number): Promise<number> {
  const [row] = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO number_sequences (key, next_value) VALUES (${key}, ${first + 1})
    ON CONFLICT (key) DO UPDATE SET next_value = number_sequences.next_value + 1, updated_at = now()
    RETURNING next_value - 1 AS value`;
  return row!.value;
}
