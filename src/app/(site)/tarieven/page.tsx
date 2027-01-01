import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { siteFacts } from "@/components/site/facts";
import { CallToAction, NoSurprises, PageIntro, PriceSection, Section } from "@/components/site/sections";
import { Card, DetailRow } from "@/components/ui/surface";

export const generateMetadata = titled("nav.fares");

export default async function FaresPage() {
  const [{ t, format, price, tariff, base, insideCents }, all] = await Promise.all([siteFacts(), getTranslations()]);
  const row = (name: string, km: number, minutes: number, inside = false) => {
    const result = price(km, minutes, { inside });
    const how = result.source === "FIXED" ? t("fares.fixed") : result.minimumApplied ? t("fares.minimum") : all("price.perKm", { km, rate: format.money(tariff.perKmCents) });
    return { name, km: all("common.km", { value: km }), how, total: format.money(result.grossCents) };
  };
  const rows = [row(t("fares.short"), 2, 6), ...(insideCents === null ? [] : [row(t("fares.inside", { place: base }), 5, 10, true)]), row(t("fares.other"), 5, 10), row(`${base} → Utrecht`, 20, 30)];
  const [out, back] = [price(5, 12, { stops: 1 }), price(2, 6, { isReturn: true })];
  return (
    <>
      <PageIntro title={all("nav.fares")} text={t("fares.intro")} />
      <div className="pt-8">
        <PriceSection />
      </div>
      <Section title={t("fares.examples")}>
        <table className="hidden w-full border-collapse overflow-hidden rounded-card bg-surface md:table">
          <thead className="bg-subtle text-left text-label">
            <tr>
              {(["trip", "distance", "calculation", "total"] as const).map((key) => (
                <th key={key} scope="col" className="px-4 py-3 font-semibold last:text-right">
                  {t(`fares.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, km, how, total }) => (
              <tr key={name} className="numeric border-t border-hairline">
                <th scope="row" className="px-4 py-4 text-left font-semibold">
                  {name}
                </th>
                <td className="px-4">{km}</td>
                <td className="px-4">{how}</td>
                <td className="px-4 text-right font-semibold">{total}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid gap-3 md:hidden">
          {rows.map(({ name, km, how, total }) => (
            <Card key={name}>
              <h3 className="font-semibold">{name}</h3>
              <dl>
                <DetailRow label={t("fares.distance")}>{km}</DetailRow>
                <DetailRow label={t("fares.calculation")}>{how}</DetailRow>
                <DetailRow label={t("fares.total")} strong>
                  {total}
                </DetailRow>
              </dl>
            </Card>
          ))}
        </div>
        <p className="mt-4 text-muted">{t("fares.note")}</p>
      </Section>
      <Section title={t("fares.returnTitle")} tone="surface">
        <div className="max-w-2xl">
          <p className="mb-4 text-muted">{t("fares.returnText")}</p>
          <dl>
            <DetailRow label={`${t("fares.out")} · 2 + 3 = ${all("common.km", { value: 5 })}`}>{format.money(out.grossCents)}</DetailRow>
            <DetailRow label={`${t("fares.back")} · ${all("common.km", { value: 2 })}`}>{format.money(back.grossCents)}</DetailRow>
            <DetailRow label={t("fares.sum")} total>
              {format.money(out.grossCents + back.grossCents)}
            </DetailRow>
          </dl>
        </div>
      </Section>
      <NoSurprises />
      <CallToAction />
    </>
  );
}
