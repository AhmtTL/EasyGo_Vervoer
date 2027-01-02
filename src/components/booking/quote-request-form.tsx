"use client";

import { Check, Euro, Mail } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import type { PlaceOption } from "@/components/patterns/address-autocomplete";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { TextArea } from "@/components/ui/field";
import { Card, DetailRow, SkeletonCard } from "@/components/ui/surface";
import { ContactFields, emptyContact, nameIn } from "./details-form";
import { clearDraft, saveDraft, useDraft, type DraftContact, type DraftPoint } from "./draft";
import { RideSummary } from "./trip-form";

const pointText = ({ place, text }: DraftPoint) => (place ? [place.label, place.detail].filter(Boolean).join(", ") : text.trim());

/** Otomatik fiyat verilemeyen rota. Yolculuk oluşturmaz ve tutar göstermez. */
export function QuoteRequestForm({ popular, member = emptyContact }: { popular: PlaceOption[]; member?: DraftContact }) {
  const t = useTranslations();
  const locale = useLocale();
  const draft = useDraft();
  const { submit, pending, error, message, fieldError } = useSubmit();
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<{ ref: string; email: string }>();
  if (sent) {
    return (
      <>
        <div role="status">
          <h1 className="text-display-mobile md:text-heading">{t("quote.sent")}</h1>
          <p className="mt-1 mb-6 text-muted">{t("quote.sentText", { email: sent.email })}</p>
        </div>
        <Card className="max-w-xl">
          <dl>
            <DetailRow label={t("ride.reference")} strong>
              {sent.ref}
            </DetailRow>
          </dl>
          <div className="mt-4 grid gap-3 md:flex">
            <ButtonLink href="/">{t("states.notFound.action")}</ButtonLink>
            <ButtonLink href="/reserveren" variant="secondary">
              {t("quote.another")}
            </ButtonLink>
          </div>
        </Card>
      </>
    );
  }
  const head = (
    <>
      <h1 className="text-display-mobile md:text-heading">{t("quote.title")}</h1>
      <p className="mt-1 mb-6 text-muted">{t("quote.intro")}</p>
    </>
  );
  if (!draft) {
    return (
      <>
        {head}
        <SkeletonCard />
      </>
    );
  }
  const values = draft.contact ?? member;
  const empty = draft.rides.some((ride) => ride.points.some((point) => !pointText(point)));
  return (
    <>
      {head}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <form
          noValidate
          aria-label={t("quote.title")}
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const result = await submit<{ ref: string }>({
              method: "POST",
              path: "/quote-requests",
              body: {
                name: values.name,
                email: values.email.trim(),
                phone: values.phone,
                locale: locale.toUpperCase(),
                message: note,
                rides: draft.rides.map(({ points, date, time, occurrence, arrival, passengers }) => ({ points: points.map((point) => ({ id: point.place?.id ?? null, text: pointText(point) })), date, time, occurrence, arrival, passengers })),
              },
            });
            if (!result) return;
            setSent({ ref: result.ref, email: values.email.trim() });
            clearDraft();
          }}
        >
          {error && (
            <Alert tone="danger" live title={error.fields ? t("trip.check", { count: error.fields.length }) : message}>
              {error.fields && t("trip.kept")}
            </Alert>
          )}
          <Card className="grid gap-4 md:p-7">
            <h2 className="text-section">{draft.rides.length > 1 ? t("booking.yourRides") : t("trip.out")}</h2>
            {draft.rides.map((ride) => (
              <RideSummary key={ride.key} ride={ride} nameOf={nameIn(popular)} />
            ))}
            {empty && <Alert tone="warning" title={t("quote.incomplete")} />}
            <div>
              <ButtonLink href="/reserveren" variant="quiet" className="-ml-3">
                {t("booking.change")}
              </ButtonLink>
            </div>
            <TextArea label={t("quote.note")} hint={t("contact.messageHint")} rows={4} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
          </Card>
          <Card className="grid gap-4 md:p-7">
            <h2 className="text-section">{t("trip.step2")}</h2>
            <ContactFields values={values} onChange={(next) => saveDraft({ contact: { ...values, ...next } })} error={fieldError} />
          </Card>
          <div>
            <Button type="submit" variant="accent" loading={pending} disabled={empty} className="max-md:w-full">
              {t("price.askQuote")}
            </Button>
          </div>
        </form>
        <Card>
          <h2 className="text-section">{t("quote.after")}</h2>
          <ul className="mt-3 grid gap-3">
            {(
              [
                [Mail, "after1"],
                [Check, "after2"],
                [Euro, "after3"],
              ] as const
            ).map(([Icon, key]) => (
              <li key={key} className="flex gap-3">
                <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                {t(`quote.${key}`)}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
