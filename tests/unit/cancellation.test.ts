import { expect, it } from "vitest";
import { decisionLimit, freezeTerms, isFreeCancellation, refundDue, refundState, refundTaken, splitRefund, type CancellationPolicy } from "@/domain/cancellation";

const policy: CancellationPolicy = { enabled: true, freeMinutes: 120, rateBps: 1500, capsCents: [1500, 2000, 3000, 5000] };
const pickupAt = new Date("2027-02-10T13:00:00Z");
const limit = (gross: number, changes: Partial<CancellationPolicy> = {}) => freezeTerms({ ...policy, ...changes }, gross, pickupAt).visibleLimitCents;

it.each([
  [1000, 1, 150, 850], [9999, 1, 1499, 8500], [10_000, 2, 1500, 8500], [10_001, 2, 1500, 8501], [17_000, 2, 2000, 15_000], [19_999, 2, 2000, 17_999],
  [20_000, 3, 3000, 17_000], [20_001, 3, 3000, 17_001], [49_999, 3, 3000, 46_999], [50_000, 4, 5000, 45_000], [50_001, 4, 5000, 45_001],
])("AC-15–17: %i sent, K%i, kesinti %i, iade %i", (gross, tier, fee, refund) => {
  const terms = freezeTerms(policy, gross, pickupAt);
  expect(terms.tierIndex).toBe(tier);
  expect(decisionLimit(terms.visibleLimitCents, 10_000)).toBe(fee);
  expect(refundDue(gross, fee)).toBe(refund);
});

it("AT-1: kesinti kanıtlı zararı geçmez; zarar yoksa tam iade", () => {
  expect(decisionLimit(limit(50_000), 800)).toBe(800);
  expect(decisionLimit(limit(50_000), null)).toBe(0);
  expect(decisionLimit(limit(50_000), 0)).toBe(0);
});

it("AT-2: iki ayrı ritin bedeli kademe için toplanmaz", () => {
  expect(limit(9000)).toBe(1350);
  expect(refundDue(9000, 1350)).toBe(7650);
  expect(refundDue(9000, 1350, 7650)).toBe(0);
});

it("AT-3: son ücretsiz an dahildir", () => {
  const terms = freezeTerms(policy, 5000, pickupAt);
  expect(["10:59:59", "11:00:00", "11:00:01"].map((time) => isFreeCancellation(terms, new Date(`2027-02-10T${time}Z`)))).toEqual([true, true, false]);
});

it("AT-4 ve AT-5: süre, oran ve dört tavan birbirinden bağımsızdır", () => {
  const changed = freezeTerms({ ...policy, freeMinutes: 90, rateBps: 1000, capsCents: [1500, 2000, 3000, 3500] }, 50_000, pickupAt);
  expect([changed.freeUntil.toISOString(), changed.visibleLimitCents]).toEqual(["2027-02-10T11:30:00.000Z", 3500]);
  const rides = [5000, 15_000, 30_000, 60_000];
  const before = rides.map((gross) => limit(gross));
  for (let tier = 0; tier < 4; tier++) {
    const capsCents = policy.capsCents.with(tier, 0) as CancellationPolicy["capsCents"];
    expect(rides.map((gross) => limit(gross, { capsCents }))).toEqual(before.with(tier, 0));
  }
  expect(limit(50_000, { enabled: false })).toBe(0);
});

it("iade son ödemeden başlayarak bölünür; başarısız iade hak tüketmez", () => {
  const split = splitRefund(700, [{ id: "a", available: 500 }, { id: "b", available: 400 }]);
  expect(split.map((item) => [item.part.id, item.amountCents])).toEqual([["b", 400], ["a", 300]]);
  expect(splitRefund(50, [{ available: 0 }])).toEqual([]);
  expect(refundTaken([{ status: "FAILED", amountCents: 100 }, { status: "REQUESTED", amountCents: 20 }, { status: "REVIEW", amountCents: 3 }])).toBe(23);
});

it("iade durumu paraya göre okunur; ödeme yoksa iade sözü yoktur", () => {
  const base = { decided: true, paidCents: 6000, feeCents: 0, refunds: [] };
  const refund = (status: "REQUESTED" | "PENDING" | "SUCCEEDED" | "FAILED" | "REVIEW", amountCents = 6000) => ({ ...base, refunds: [{ status, amountCents }] });
  expect(refundState({ ...base, paidCents: 0 })).toBeNull();
  expect(refundState({ ...base, decided: false })).toBe("reviewing");
  expect(refundState({ ...base, feeCents: 6000 })).toBeNull();
  expect((["REQUESTED", "PENDING", "SUCCEEDED", "FAILED", "REVIEW"] as const).map((status) => refundState(refund(status)))).toEqual(["requested", "pending", "full", "failed", "manual"]);
  expect(refundState({ ...refund("SUCCEEDED", 5200), feeCents: 800 })).toBe("partial");
});
