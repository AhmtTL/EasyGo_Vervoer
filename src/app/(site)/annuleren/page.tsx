import { titled } from "@/components/admin/server";
import { siteFacts } from "@/components/site/facts";
import { InfoCards, PageIntro, Section } from "@/components/site/sections";
import { ButtonLink } from "@/components/ui/button";
import { Card, DetailRow } from "@/components/ui/surface";
import { decisionLimit, freezeTerms, TIER_BOUNDS } from "@/domain/cancellation";

export const generateMetadata = titled("site.cancel.title");

export default async function CancellationPage() {
  const { t, format, policy, free } = await siteFacts();
  const pickup = new Date("2027-01-15T13:00:00Z");
  const limit = (cents: number) => freezeTerms(policy, cents, pickup).visibleLimitCents;
  const until = freezeTerms(policy, 6000, pickup).freeUntil;
  const loss = 800;
  const fee = decisionLimit(limit(50_000), loss);
  return (
    <>
      <PageIntro title={t("cancel.title")} text={policy.enabled ? t("cancel.intro", { free }) : `${t("cancelAlways")}.`} />
      <Section>
        <h2 className="sr-only">{t("cancel.title")}</h2>
        <InfoCards items={(policy.enabled ? (["c1", "c2", "c3"] as const) : (["c1", "c3"] as const)).map((key) => ({ title: t(`cancel.${key}.title`), text: t(`cancel.${key}.text`) }))} />
        {policy.enabled && <p className="mt-6">{t("cancel.example", { pickup: format.dateTime(pickup.toISOString()), until: format.dateTime(until.toISOString()) })}</p>}
      </Section>
      {policy.enabled && (
        <Section title={t("cancel.maxTitle")} tone="surface">
          <div className="grid gap-8 xl:grid-cols-2">
            <div>
              <p className="mb-4 text-muted">{t("cancel.maxText", { rate: format.number(policy.rateBps / 100, policy.rateBps % 100 ? 2 : 0) })}</p>
              <Card>
                <p className="flex justify-between border-b border-hairline pb-2 text-label font-semibold">
                  <span>{t("cancel.fare")}</span>
                  <span>{t("cancel.cap")}</span>
                </p>
                <dl>
                  {TIER_BOUNDS.map((from, index) => {
                    const next = TIER_BOUNDS[index + 1];
                    return (
                      <DetailRow key={from} label={next ? t("cancel.range", { from: format.money(from), to: format.money(next - 1) }) : t("cancel.above", { from: format.money(from) })} strong>
                        {format.money(policy.capsCents[index]!)}
                      </DetailRow>
                    );
                  })}
                </dl>
              </Card>
              <p className="mt-3 text-label text-muted">{t("cancel.current")}</p>
            </div>
            <div>
              <h3 className="mb-4 text-section">{t("cancel.examples")}</h3>
              <ul className="grid gap-3">
                {[6000, 17_000].map((fare) => (
                  <li key={fare}>{t("cancel.exampleRow", { fare: format.money(fare), max: format.money(limit(fare)) })}</li>
                ))}
                <li>{t("cancel.exampleLoss", { fare: format.money(50_000), loss: format.money(loss), fee: format.money(fee), back: format.money(50_000 - fee) })}</li>
              </ul>
            </div>
          </div>
        </Section>
      )}
      <Section>
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <h2 className="text-section">{t("cancel.oneWay")}</h2>
            <p className="mt-1 text-muted">{t("cancel.oneWayText")}</p>
          </Card>
          <Card>
            <h2 className="text-section">{t("cancel.disagree")}</h2>
            <p className="mt-1 mb-4 text-muted">{t("cancel.disagreeText")}</p>
            <ButtonLink href="/klachten" variant="secondary">
              {t("cancel.object")}
            </ButtonLink>
          </Card>
        </div>
      </Section>
    </>
  );
}
