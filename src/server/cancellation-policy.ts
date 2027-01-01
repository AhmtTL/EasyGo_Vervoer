import type { Prisma } from "@/generated/prisma/client";
import { decisionLimit, freezeTerms, rateLimit, TIER_BOUNDS, type CancellationPolicy } from "@/domain/cancellation";
import { toLocal } from "@/domain/local-time";
import { ApiError } from "@/server/api-error";
import { audit, type Actor } from "@/server/audit";
import type { Db } from "@/server/db";

type Tx = Prisma.TransactionClient;
const include = { tiers: { orderBy: { tierIndex: "asc" } }, createdBy: { select: { name: true } }, publishedBy: { select: { name: true } } } satisfies Prisma.PolicyVersionInclude;
type Loaded = Prisma.PolicyVersionGetPayload<{ include: typeof include }>;

/** Dört satır tam değilse politika kullanılmaz ve yayımlanmaz. */
export function toPolicy({ enabled, freeMinutes, rateBps, tiers }: Loaded): CancellationPolicy {
  if (tiers.length !== TIER_BOUNDS.length || tiers.some((tier, index) => tier.tierIndex !== index + 1 || tier.lowerCents !== TIER_BOUNDS[index])) throw new ApiError(422, "TIERS_INCOMPLETE");
  return { enabled, freeMinutes, rateBps, capsCents: tiers.map((tier) => tier.capCents) as CancellationPolicy["capsCents"] };
}

const view = (version: Loaded, activeId: string | undefined) => ({
  id: version.id,
  number: version.number,
  revision: version.revision,
  state: version.status === "DRAFT" ? ("draft" as const) : version.id === activeId ? ("active" as const) : ("old" as const),
  publishedDate: version.publishedAt && toLocal(version.publishedAt.toISOString()).date,
  by: (version.publishedBy ?? version.createdBy)?.name ?? null,
  ...toPolicy(version),
});
export type PolicyView = ReturnType<typeof view>;

const latest = { where: { status: "PUBLISHED" as const }, orderBy: [{ publishedAt: "desc" as const }, { number: "desc" as const }], include };

/** Yeni teklifler bu sürümü dondurur; önceki teklif ve kabuller kendi değerlerini korur. */
export async function currentPolicy(db: Pick<Db, "policyVersion">): Promise<{ id: string; number: number; policy: CancellationPolicy }> {
  const version = await db.policyVersion.findFirst(latest);
  if (!version) throw new ApiError(409, "NO_POLICY");
  return { id: version.id, number: version.number, policy: toPolicy(version) };
}

export async function listPolicies(db: Db) {
  const [current, all] = await Promise.all([db.policyVersion.findFirst(latest), db.policyVersion.findMany({ include, orderBy: { number: "desc" } })]);
  const versions = all.map((version) => view(version, current?.id));
  return { versions, active: versions.find((version) => version.state === "active"), draft: versions.find((version) => version.state === "draft") };
}

const lock = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('cancellation-policy'))`;
const facts = ({ enabled, freeMinutes, rateBps, capsCents: [k1, k2, k3, k4] }: CancellationPolicy) => ({ enabled, freeMinutes, rateBps, k1Cents: k1, k2Cents: k2, k3Cents: k3, k4Cents: k4 });

export async function createPolicyDraft(tx: Tx, actor: Actor): Promise<string> {
  await lock(tx);
  const open = await tx.policyVersion.findFirst({ where: { status: "DRAFT" }, select: { id: true } });
  if (open) return open.id;
  const source = await tx.policyVersion.findFirstOrThrow(latest);
  const { capsCents, ...rules } = toPolicy(source);
  const last = await tx.policyVersion.aggregate({ _max: { number: true } });
  const draft = await tx.policyVersion.create({
    data: { number: last._max.number! + 1, ...rules, createdById: actor.id, tiers: { create: capsCents.map((capCents, index) => ({ tierIndex: index + 1, lowerCents: TIER_BOUNDS[index]!, capCents })) } },
  });
  await audit(tx, actor, { action: "policy.draft_created", targetType: "policy", targetId: draft.id });
  return draft.id;
}

async function draftFor(tx: Tx, id: string, revision: number): Promise<Loaded> {
  await lock(tx);
  const version = await tx.policyVersion.findUnique({ where: { id }, include });
  if (!version) throw new ApiError(404, "NOT_FOUND");
  if (version.status !== "DRAFT") throw new ApiError(409, "VERSION_PUBLISHED");
  if (version.revision !== revision) throw new ApiError(412, "STALE");
  return version;
}

export async function savePolicyDraft(tx: Tx, actor: Actor, id: string, revision: number, input: CancellationPolicy): Promise<string> {
  const draft = await draftFor(tx, id, revision);
  const { enabled, freeMinutes, rateBps, capsCents } = input;
  await tx.policyVersion.update({ where: { id }, data: { enabled, freeMinutes, rateBps, revision: { increment: 1 } } });
  for (const [index, capCents] of capsCents.entries()) await tx.policyTier.update({ where: { policyVersionId_tierIndex: { policyVersionId: id, tierIndex: index + 1 } }, data: { capCents } });
  await audit(tx, actor, { action: "policy.draft_saved", targetType: "policy", targetId: id, before: facts(toPolicy(draft)), after: facts(input) });
  return id;
}

export async function deletePolicyDraft(tx: Tx, actor: Actor, id: string, revision: number): Promise<string> {
  await draftFor(tx, id, revision);
  await audit(tx, actor, { action: "policy.draft_deleted", targetType: "policy", targetId: id });
  await tx.policyTier.deleteMany({ where: { policyVersionId: id } });
  await tx.policyVersion.delete({ where: { id } });
  return id;
}

/** Yalnız Owner. Yayın anında geçerli olur. */
export async function publishPolicy(tx: Tx, actor: Actor, id: string, revision: number): Promise<string> {
  const draft = await draftFor(tx, id, revision);
  const before = await tx.policyVersion.findFirst(latest);
  const after = toPolicy(draft);
  await tx.policyVersion.update({ where: { id }, data: { status: "PUBLISHED", publishedAt: new Date(), publishedById: actor.id, revision: { increment: 1 } } });
  await audit(tx, actor, { action: "policy.published", targetType: "policy", targetId: id, before: before ? facts(toPolicy(before)) : undefined, after: facts(after) });
  return id;
}

/** Kaydetmez. Sonuç üst sınırdır; kesinti hiçbir zaman kendiliğinden uygulanmaz. */
export async function previewPolicies(db: Db, input: { grossCents: number; netLossCents: number }) {
  const { active, draft } = await listPolicies(db);
  const run = (version: PolicyView, grossCents: number, netLossCents: number) => {
    const terms = freezeTerms(version, grossCents, new Date());
    return { grossCents, netLossCents, rateCents: rateLimit(grossCents, version.rateBps), tierIndex: terms.tierIndex, capCents: terms.capCents, limitCents: decisionLimit(terms.visibleLimitCents, netLossCents) };
  };
  const side = (version: PolicyView | undefined) => version && { number: version.number, rateBps: version.rateBps, enabled: version.enabled, ...run(version, input.grossCents, input.netLossCents) };
  const shown = draft ?? active;
  const examples = shown ? ([[6000, 3000], [30_000, 4500], [50_000, 800]] as const).map(([gross, loss]) => run(shown, gross, loss)) : [];
  return { active: side(active), draft: side(draft), shown: shown && { number: shown.number, rateBps: shown.rateBps }, examples };
}
export type PolicyPreview = Awaited<ReturnType<typeof previewPolicies>>;
