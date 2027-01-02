"use client";

import { Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { PlaceOption } from "@/components/patterns/address-autocomplete";
import { RouteLabel } from "@/components/patterns/ride";
import { Button, ButtonLink } from "@/components/ui/button";
import { RadioCards } from "@/components/ui/choice";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Card, DetailRow, SkeletonCard } from "@/components/ui/surface";
import { normalizePhone, PHONE } from "@/domain/contact";
import { useFormat } from "@/i18n/use-format";
import { saveDraft, useDraft, type DraftContact, type OpenQuote } from "./draft";
import { Validity } from "./price-panel";

export const nameIn = (popular: PlaceOption[]) => (point: { id: string | null; label: string }) => popular.find((place) => place.id === point.id)?.label ?? point.label;
export const emptyContact: DraftContact = { name: "", email: "", phone: "" };

type Field = "name" | "email" | "phone" | "payment" | "method";
/** Gönderilecek bilgiler; aynı kurallar sunucuda yeniden denetlenir. */
export function contactProblems({ name, email, phone, payment, method }: DraftContact): Field[] {
  return [
    !name.trim() && "name",
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && "email",
    !PHONE.test(normalizePhone(phone)) && "phone",
    !payment && "payment",
    payment === "IN_VEHICLE" && !method && "method",
  ].filter((field): field is Field => Boolean(field));
}

/** Teklif yoksa ilk adıma döner. Süresi bitmiş teklif yerinde kalır; yenileme yolu gösterilir. */
export function useStep() {
  const draft = useDraft();
  const router = useRouter();
  const missing = draft && !draft.quote;
  useEffect(() => {
    if (missing) router.replace("/reserveren");
  }, [missing, router]);
  return draft?.quote ? { ...draft, quote: draft.quote } : undefined;
}

/** member: girişli müşterinin bilgileri; taslakta yazılmış bilgi önceliklidir. */
export function DetailsForm({ popular, member = emptyContact }: { popular: PlaceOption[]; member?: DraftContact }) {
  const t = useTranslations();
  const router = useRouter();
  const draft = useStep();
  const top = useRef<HTMLDivElement>(null);
  const [checked, setChecked] = useState(false);
  if (!draft) return <SkeletonCard />;

  const values = draft.contact ?? member;
  const problems = checked ? contactProblems(values) : [];
  const change = (next: Partial<DraftContact>) => saveDraft({ contact: { ...values, ...next } });
  const error = (field: Field, text: string) => (problems.includes(field) ? text : undefined);
  return (
    <div ref={top} className="grid scroll-mt-4 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <form
        noValidate
        aria-label={t("booking.detailsTitle")}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setChecked(true);
          if (contactProblems(values).length) top.current?.scrollIntoView({ block: "start" });
          else router.push("/reserveren/controleren");
        }}
      >
        {problems.length > 0 && (
          <Alert tone="danger" live title={t("trip.check", { count: problems.length })}>
            {t("trip.kept")}
          </Alert>
        )}
        <Card className="grid gap-4 md:p-7">
          <h2 className="text-section">{t("trip.step2")}</h2>
          <ContactFields values={values} onChange={change} error={(field) => error(field, t(`errors.fields.${field}`))} />
        </Card>
        <Card className="grid gap-4 md:p-7">
          <div>
            <h2 className="text-section">{t("booking.payTitle")}</h2>
            <p className="mt-1 text-muted">{t("booking.payText")}</p>
          </div>
          <RadioCards
            legend={t("booking.payTitle")}
            hideLegend
            value={values.payment}
            error={error("payment", t("forms.paymentError"))}
            onChange={(payment) => change({ payment, method: undefined })}
            options={[
              { value: "ONLINE", label: t("forms.payOnline"), hint: t("forms.payOnlineHint") },
              { value: "IN_VEHICLE", label: t("forms.payInTaxi"), hint: t("forms.payInTaxiHint") },
            ]}
          />
          {values.payment === "IN_VEHICLE" && (
            <RadioCards
              legend={t("booking.methodTitle")}
              value={values.method}
              error={error("method", t("forms.paymentError"))}
              onChange={(method) => change({ method })}
              className="grid gap-3 md:grid-cols-2"
              options={[
                { value: "CASH", label: t("booking.cash"), hint: t("booking.cashHint") },
                { value: "PIN", label: t("booking.pin"), hint: t("booking.pinHint") },
              ]}
            />
          )}
        </Card>
        <div className="grid gap-3 md:flex">
          <Button type="submit" variant="accent">
            {t("booking.toReview")}
          </Button>
          <ButtonLink href="/reserveren" variant="secondary">
            {t("common.back")}
          </ButtonLink>
        </div>
      </form>
      <TripSummary quote={draft.quote} popular={popular} />
    </div>
  );
}

interface ContactFieldsProps {
  values: Pick<DraftContact, "name" | "email" | "phone">;
  onChange: (next: Partial<DraftContact>) => void;
  error: (field: "name" | "email" | "phone") => string | undefined;
}

export function ContactFields({ values, onChange, error }: ContactFieldsProps) {
  const t = useTranslations("forms");
  const booking = useTranslations("booking");
  return (
    <>
      <TextField label={t("name")} hint={t("nameHint")} autoComplete="name" maxLength={120} value={values.name} error={error("name")} onChange={(event) => onChange({ name: event.target.value })} />
      <TextField label={t("email")} hint={booking("emailHint")} type="email" icon={Mail} autoComplete="email" maxLength={254} value={values.email} error={error("email")} onChange={(event) => onChange({ email: event.target.value })} />
      <TextField label={t("phone")} hint={t("phoneHint")} type="tel" autoComplete="tel" maxLength={40} placeholder="+31 6 12 34 56 78" value={values.phone} error={error("phone")} onChange={(event) => onChange({ phone: event.target.value })} />
    </>
  );
}

function TripSummary({ quote, popular }: { quote: OpenQuote; popular: PlaceOption[] }) {
  const t = useTranslations();
  const format = useFormat();
  const nameOf = nameIn(popular);
  return (
    <Card className="grid gap-4">
      <h2 className="text-section">{quote.rides.length > 1 ? t("booking.summary") : t("trip.out")}</h2>
      {quote.rides.map((ride, index) => (
        <div key={index} className="border-b border-hairline pb-3">
          <p className="font-semibold">
            <RouteLabel from={nameOf(ride.points[0]!)} to={nameOf(ride.points.at(-1)!)} />
          </p>
          <dl>
            <DetailRow label={t("dateTime.pickupTime")}>{format.dateTime(ride.pickupAt)}</DetailRow>
            <DetailRow label={t("price.distance")}>{t("common.km", { value: format.number(ride.metres / 1000, ride.metres % 1000 ? 1 : 0) })}</DetailRow>
          </dl>
        </div>
      ))}
      <div>
        <p className="text-muted">{t("price.total")}</p>
        <p className="numeric text-heading">{format.money(quote.totalCents)}</p>
      </div>
      <Validity quote={quote} />
    </Card>
  );
}
