import type { Prisma } from "@/generated/prisma/client";

const series = { booking: ["EG", 1001], "quote-request": ["OF", 1001] } as const;

/** Sıradaki referans. Satır kilidi işlem bitene kadar sürer; aynı numara iki kez verilmez. */
export async function nextRef(tx: Prisma.TransactionClient, key: keyof typeof series): Promise<string> {
  const [prefix, first] = series[key];
  const [row] = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO number_sequences (key, next_value) VALUES (${key}, ${first + 1})
    ON CONFLICT (key) DO UPDATE SET next_value = number_sequences.next_value + 1, updated_at = now()
    RETURNING next_value - 1 AS value`;
  return `${prefix}-${row!.value}`;
}
