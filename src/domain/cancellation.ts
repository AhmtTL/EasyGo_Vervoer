/** BR-09 ve BR-10. Alt sınırlar sabittir; dört tavan birbirinden bağımsızdır. */
export const TIER_BOUNDS = [0, 10_000, 20_000, 50_000] as const;
const tierIndexes = [1, 2, 3, 4] as const;
export type TierIndex = (typeof tierIndexes)[number];

export interface CancellationPolicy {
  enabled: boolean;
  freeMinutes: number;
  rateBps: number;
  /** K1–K4 sırasıyla tavanlar, sent. */
  capsCents: [number, number, number, number];
}

/** Kademeyi tek ritin KDV dahil bedeli belirler; gidiş ve dönüş toplanmaz. */
export const tierOf = (grossCents: number): TierIndex => tierIndexes.findLast((index) => grossCents >= TIER_BOUNDS[index - 1]!) ?? 1;

/** Teklifte dondurulan koşullar. Sonraki politika sürümü bunları değiştirmez. */
export function freezeTerms(policy: CancellationPolicy, grossCents: number, pickupAt: Date) {
  const tierIndex = tierOf(grossCents);
  const capCents = policy.capsCents[tierIndex - 1]!;
  return {
    tierIndex,
    policyEnabled: policy.enabled,
    freeMinutes: policy.freeMinutes,
    rateBps: policy.rateBps,
    capCents,
    freeUntil: new Date(pickupAt.getTime() - policy.freeMinutes * 60_000),
    visibleLimitCents: policy.enabled ? Math.min(rateLimit(grossCents, policy.rateBps), capCents) : 0,
  };
}
export type FrozenTerms = ReturnType<typeof freezeTerms>;

/** Yüzde sınırı aşağı yuvarlanır. */
export const rateLimit = (grossCents: number, rateBps: number) => Number((BigInt(grossCents) * BigInt(rateBps)) / 10_000n);

/** Bildirimin ulaştığı an geçerlidir; son ücretsiz an dahildir. */
export const isFreeCancellation = (terms: Pick<FrozenTerms, "freeUntil">, receivedAt: Date) => receivedAt <= terms.freeUntil;

/** Zarar belgelenemiyorsa (null) kesinti olmaz. */
export const decisionLimit = (visibleLimitCents: number, netLossCents: number | null) => Math.min(visibleLimitCents, Math.max(0, netLossCents ?? 0));

/** İadeyi tahsilat paylarına böler; son ödeme önce geri verilir. available: payda henüz iade edilmemiş tutar. */
export function splitRefund<T extends { available: number }>(cents: number, parts: T[]): { part: T; amountCents: number }[] {
  let left = cents;
  return parts.toReversed().flatMap((part) => {
    const amountCents = Math.min(left, part.available);
    left -= amountCents;
    return amountCents > 0 ? [{ part, amountCents }] : [];
  });
}

type RefundRow = { status: "REQUESTED" | "PENDING" | "SUCCEEDED" | "FAILED" | "REVIEW" | "CANCELED"; amountCents: number };
/** Başarısız ve vazgeçilen iade hakkı tüketmez; sonucu bilinmeyen tüketir. */
export const refundTaken = (refunds: RefundRow[]) => refunds.filter((item) => item.status !== "FAILED" && item.status !== "CANCELED").reduce((sum, item) => sum + item.amountCents, 0);

export type RefundState = "reviewing" | "requested" | "pending" | "partial" | "full" | "failed" | "manual";
/** Müşterinin ve yöneticinin gördüğü tek iade durumu. Ödeme alınmadıysa iade vaadi yoktur. */
export function refundState({ decided, paidCents, feeCents, refunds }: { decided: boolean; paidCents: number; feeCents: number; refunds: RefundRow[] }): RefundState | null {
  if (paidCents === 0) return null;
  if (!decided) return "reviewing";
  const due = refundDue(paidCents, feeCents);
  if (due === 0) return null;
  if (refunds.some((item) => item.status === "REVIEW")) return "manual";
  if (refundTaken(refunds) < due) return refunds.some((item) => item.status === "FAILED") ? "failed" : "manual";
  if (refunds.some((item) => item.status === "PENDING")) return "pending";
  if (refunds.some((item) => item.status === "REQUESTED")) return "requested";
  return feeCents > 0 ? "partial" : "full";
}

/** Yalnız ilgili rite dağıtılmış tahsilat; önceki başarılı ve bekleyen iadeler düşülür. */
export const refundDue = (allocatedCents: number, feeCents: number, refundedCents = 0) => Math.max(0, Math.max(0, allocatedCents - feeCents) - refundedCents);
