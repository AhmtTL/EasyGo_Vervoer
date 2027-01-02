import { CarFront, Check, ClipboardPen, MapPin, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { RouteLabel } from "@/components/patterns/ride";
import { ButtonLink } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Card, DetailRow } from "@/components/ui/surface";
import type { Question } from "./faq";
import { siteFacts } from "./facts";

export function Section({ title, children, tone = "plain", id }: { title?: ReactNode; children: ReactNode; tone?: "plain" | "surface" | "navy"; id?: string }) {
  return (
    <section id={id} className={cx(tone === "surface" && "border-y border-hairline bg-surface", tone === "navy" && "bg-navy text-on-navy")}>
      <div className="page-gutter mx-auto max-w-[90rem] py-10 md:py-14">
        {title && <h2 className="mb-6 text-heading">{title}</h2>}
        {children}
      </div>
    </section>
  );
}

export function PageIntro({ title, text, children }: { title: ReactNode; text: ReactNode; children?: ReactNode }) {
  return (
    <div className="page-gutter mx-auto max-w-[90rem] pt-10 pb-2 md:pt-14">
      <h1 className="text-display-mobile md:text-display">{title}</h1>
      <p className="mt-3 max-w-3xl text-section font-normal! text-muted">{text}</p>
      {children && <div className="mt-6">{children}</div>}
    </div>
  );
}

export function CheckList({ items, className }: { items: ReactNode[]; className?: string }) {
  return (
    <ul className={cx("grid gap-3", className)}>
      {items.map((item, index) => (
        <li key={index} className="flex gap-3">
          <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function InfoCards({ items, columns = 3 }: { items: { title: ReactNode; text: ReactNode; icon?: LucideIcon; href?: string; link?: ReactNode }[]; columns?: 2 | 3 }) {
  return (
    <div className={cx("grid gap-4", columns === 3 ? "md:grid-cols-2 xl:grid-cols-3" : "md:grid-cols-2")}>
      {items.map(({ title, text, icon: Icon, href, link }, index) => (
        <Card key={index} className="flex flex-col">
          {Icon && <Icon aria-hidden className="mb-3 size-6 text-primary" />}
          <h3 className="text-section">{title}</h3>
          <p className="mt-1 text-muted">{text}</p>
          {href && (
            <Link href={href} className="mt-auto inline-flex min-h-11 w-fit items-center pt-2 font-semibold text-primary hover:underline">
              {link}
            </Link>
          )}
        </Card>
      ))}
    </div>
  );
}

export function NumberedSteps({ items }: { items: { title: ReactNode; text: ReactNode; icon?: LucideIcon }[] }) {
  return (
    <ol className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
      {items.map(({ title, text, icon: Icon }, index) => (
        <li key={index}>
          <div aria-hidden className="flex items-center gap-2">
            <span className={cx("numeric flex size-12 shrink-0 items-center justify-center rounded-pill font-semibold", Icon && index === items.length - 1 ? "bg-accent text-on-accent" : "bg-primary text-on-primary")}>{Icon ? <Icon className="size-5" /> : index + 1}</span>
            {index < items.length - 1 && <span className="hidden h-0.5 flex-1 rounded-pill bg-primary/60 xl:block" />}
          </div>
          <h3 className="mt-3 text-section">{Icon ? `${index + 1}. ` : ""}{title}</h3>
          <p className="mt-1 text-muted">{text}</p>
        </li>
      ))}
    </ol>
  );
}

const stepIcons = { s1: Search, s2: ClipboardPen, s3: Check, s4: CarFront };

export async function HowItWorks() {
  const { t } = await siteFacts();
  return (
    <Section title={t("steps.title")}>
      <NumberedSteps items={(["s1", "s2", "s3", "s4"] as const).map((key) => ({ title: t(`steps.${key}.title`), text: t(`steps.${key}.text`), icon: stepIcons[key] }))} />
    </Section>
  );
}

export async function PriceSection({ linked }: { linked?: boolean }) {
  const { t, format, tariff, price, base, insideCents, extras } = await siteFacts();
  const all = await getTranslations();
  const example = price(20, 30);
  const rates: [string, string][] = [
    [format.money(tariff.perKmCents), t("price.perKm")],
    [format.money(tariff.minimumCents), t("price.minimum")],
    ...(insideCents === null ? [] : [[format.money(insideCents), t("price.inside", { place: base })] as [string, string]]),
  ];
  return (
    <Section title={t("price.title")} tone="surface">
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <p className="max-w-2xl text-muted">{t("price.text")}</p>
          <dl className="mt-6 max-w-2xl divide-y divide-hairline border-b border-hairline">
            {rates.map(([amount, label]) => (
              <div key={label} className="flex flex-row-reverse items-center justify-end gap-6 py-3">
                <dt className="text-muted">{label}</dt>
                <dd className="numeric min-w-28 text-heading text-primary">{amount}</dd>
              </div>
            ))}
          </dl>
          {extras && <p className="mt-4 max-w-2xl text-muted">{t("price.extras")}</p>}
          {linked && (
            <Link href="/tarieven" className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
              {t("price.all")}
            </Link>
          )}
        </div>
        <Card className="overflow-hidden">
          <div className="-mx-5 -mt-5 bg-navy px-5 py-4 text-on-navy">
          <p className="text-label font-semibold text-on-navy-muted">{t("price.example")}</p>
          <h3 className="text-section">
            <RouteLabel from={base} to="Utrecht" />
          </h3>
          </div>
          <dl className="mt-3">
            <DetailRow label={all("price.distance")}>{all("common.km", { value: 20 })}</DetailRow>
            <DetailRow label={all("price.duration")}>{all("common.minutes", { value: 30 })}</DetailRow>
            <DetailRow label={all("price.perKm", { km: 20, rate: format.money(tariff.perKmCents) })}>{format.money(example.lines.distanceCents)}</DetailRow>
            <DetailRow label={all("price.total")} total>
              {format.money(example.grossCents)}
            </DetailRow>
          </dl>
        </Card>
      </div>
    </Section>
  );
}

export async function NoSurprises() {
  const { t, free, policy } = await siteFacts();
  return (
    <Section title={t("sure.title")}>
      <InfoCards
        items={[
          { title: t("sure.pay.title"), text: t("sure.pay.text") },
          policy.enabled ? { title: t("sure.cancel.title", { free }), text: t("sure.cancel.text") } : { title: t("cancelAlways"), text: t("cancel.c1.text") },
          { title: t("sure.account.title"), text: t("sure.account.text") },
        ]}
      />
    </Section>
  );
}

export async function AreaChips() {
  const { areas } = await siteFacts();
  return (
    <ul className="flex flex-wrap gap-2">
      {areas.map((name) => (
        <li key={name} className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-hairline bg-surface px-4">
          <MapPin aria-hidden className="size-4 text-primary" />
          {name}
        </li>
      ))}
    </ul>
  );
}

/** 00:20 varış bir önceki akşam alınmayı gösterir; pay işletme ayarından gelir. */
export async function AirportExample() {
  const { t, format, operation } = await siteFacts();
  const arrival = Date.parse("2027-01-14T23:20:00Z");
  const drive = 45;
  const margin = operation.airportMarginMinutes;
  const pickup = new Date(arrival - (drive + margin) * 60_000).toISOString();
  const row = (label: string, instant: string) => (
    <div>
      <p className="text-on-navy-muted">{label}</p>
      <p className="numeric text-heading">{format.time(instant)}</p>
      <p>{format.dateTime(instant).split(" · ")[0]}</p>
    </div>
  );
  return (
    <div className="rounded-panel bg-navy-active p-6 text-on-navy">
      <div className="grid gap-6 md:grid-cols-2">
        {row(t("airport.pickup"), pickup)}
        {row(t("airport.arrive"), new Date(arrival).toISOString())}
      </div>
      <div aria-hidden className="mt-5 flex h-2 gap-1">
        <span className="rounded-pill bg-[#68c6ff]" style={{ flex: drive }} />
        <span className="rounded-pill bg-accent" style={{ flex: margin }} />
      </div>
      <p className="mt-2 text-on-navy-muted">{t("airport.sum", { drive, margin })}</p>
    </div>
  );
}

export async function CallToAction({ title, text, button, href = "/reserveren" }: { title?: string; text?: string; button?: string; href?: string }) {
  const { t } = await siteFacts();
  return (
    <Section tone="navy">
      <div className="flex flex-col items-start gap-5 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h2 className="text-heading">{title ?? t("cta.ready")}</h2>
          <p className="mt-1 text-on-navy-muted">{text ?? t("cta.readyText")}</p>
        </div>
        <ButtonLink href={href} variant="accent" className="outline-accent">
          {button ?? t("calculate")}
        </ButtonLink>
      </div>
    </Section>
  );
}

type QuestionKey = "final" | "account" | "ahead" | "price" | "pay" | "invoice" | "cost" | "oneWay" | "proposal";

export async function questions(keys: QuestionKey[]): Promise<Question[]> {
  const { t, format, tariff, operation, free, notice, policy } = await siteFacts();
  const values = { free, notice, days: operation.maximumAdvanceDays, perKm: format.money(tariff.perKmCents), minimum: format.money(tariff.minimumCents) };
  return keys.map((key) => ({ key, q: t(`faq.items.${key}.q`), a: key === "cost" && !policy.enabled ? `${t("cancelAlways")}.` : t(`faq.items.${key}.a`, values) }));
}
