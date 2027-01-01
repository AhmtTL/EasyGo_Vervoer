"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import { useDraft, type DraftRide } from "@/components/booking/draft";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { TextArea, TextField } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/surface";
import { useFormat } from "@/i18n/use-format";

const subjects = {
  QUESTION: ["ride", "payment", "cancellation", "quote", "other"],
  COMPLAINT: ["refund", "ride", "payment", "cancellation", "other"],
} as const;
type Subject = (typeof subjects)[keyof typeof subjects][number];

/** Teklif isteğinde formdaki rota mesaja yazılır; müşteri göndermeden önce görür ve değiştirebilir. */
function useTripText() {
  const t = useTranslations();
  const format = useFormat();
  return (rides: DraftRide[]) => {
    const unknown = t("trip.unknown");
    const lines = rides.map((ride) => {
      const name = ride.kind === "RETURN" ? t("trip.return") : ride.kind === "EXTRA" ? t("trip.addRide") : t("trip.out");
      const route = ride.points.map(({ place, text }) => (place ? [place.label, place.detail].filter(Boolean).join(", ") : text || unknown)).join(" → ");
      const when = [ride.date && format.dateFull(ride.date), ride.time].filter(Boolean).join(" ") || unknown;
      return t("trip.summary", { name, route, when, passengers: ride.passengers });
    });
    return [t("trip.quoteIntro"), ...lines].join("\n");
  };
}

export function ContactForm({ kind, quote }: { kind: "QUESTION" | "COMPLAINT"; quote?: boolean }) {
  const draft = useDraft();
  const text = useTripText();
  const used = quote && draft?.rides.some((ride) => ride.points.some((point) => point.place || point.text));
  // Taslak tarayıcıda okunur; okununca form bir kez dolu hâliyle kurulur.
  return <Form key={used ? "trip" : "empty"} kind={kind} subject={quote ? "quote" : subjects[kind][0]} message={draft && used ? text(draft.rides) : ""} />;
}

function Form({ kind, subject, message: initial }: { kind: "QUESTION" | "COMPLAINT"; subject: Subject; message: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const { submit, pending, error, message, fieldError } = useSubmit();
  const empty = { name: "", email: "", subject, reference: "", message: initial };
  const [values, setValues] = useState(empty);
  const [sentTo, setSentTo] = useState<string>();
  const change = (next: Partial<typeof values>) => setValues({ ...values, ...next });
  const complaint = kind === "COMPLAINT";

  if (sentTo) {
    return (
      <Card className="grid gap-4">
        <Alert tone="success" live title={complaint ? t("complaint.sent") : t("contact.sent")}>
          {t("contact.sentText", { email: sentTo })}
        </Alert>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/">{t("contact.home")}</ButtonLink>
          <Button
            variant="secondary"
            onClick={() => {
              setValues({ ...empty, name: values.name, email: values.email, message: "" });
              setSentTo(undefined);
            }}
          >
            {t("contact.another")}
          </Button>
        </div>
      </Card>
    );
  }
  return (
    <Card className="md:p-7">
      <form
        noValidate
        aria-label={complaint ? t("complaint.form") : t("contact.title")}
        className="grid gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await submit({ method: "POST", path: "/contact", body: { ...values, kind, locale: locale.toUpperCase() } })) setSentTo(values.email);
        }}
      >
        {error && (
          <Alert tone="danger" live title={error.fields ? t("trip.check", { count: error.fields.length }) : message}>
            {error.fields && t("trip.kept")}
          </Alert>
        )}
        <TextField label={t("forms.name")} autoComplete="name" maxLength={120} value={values.name} error={fieldError("name")} onChange={(event) => change({ name: event.target.value })} />
        <TextField label={t("forms.email")} type="email" autoComplete="email" maxLength={254} value={values.email} error={fieldError("email")} onChange={(event) => change({ email: event.target.value })} />
        <Select label={complaint ? t("complaint.about") : t("contact.subject")} value={values.subject} onChange={(next: Subject) => change({ subject: next })} options={subjects[kind].map((value) => ({ value, label: t(`contact.subjects.${value}`) }))} />
        <TextField label={t("contact.reference")} autoComplete="off" maxLength={40} value={values.reference} onChange={(event) => change({ reference: event.target.value })} />
        <TextArea label={complaint ? t("complaint.message") : t("contact.message")} rows={6} maxLength={4000} hint={t("contact.messageHint")} value={values.message} error={fieldError("message")} onChange={(event) => change({ message: event.target.value })} />
        <Button type="submit" loading={pending}>
          {complaint ? t("complaint.send") : t("contact.send")}
        </Button>
        <p className="text-label text-muted">{t("contact.purpose")}</p>
      </form>
    </Card>
  );
}
