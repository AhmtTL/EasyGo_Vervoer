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

/** Yalnız ilgili rite dağıtılmış tahsilat; önceki başarılı ve bekleyen iadeler düşülür. */
export const refundDue = (allocatedCents: number, feeCents: number, refundedCents = 0) => Math.max(0, Math.max(0, allocatedCents - feeCents) - refundedCents);
