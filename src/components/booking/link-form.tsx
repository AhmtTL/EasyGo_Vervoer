"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/surface";

/** Yanıt, böyle bir başvurunun var olup olmadığını belli etmez. */
export function LinkForm() {
  const t = useTranslations();
  const { submit, pending, error, message, fieldError } = useSubmit();
  const [values, setValues] = useState({ reference: "", email: "" });
  const [sent, setSent] = useState(false);
  return (
    <Card className="max-w-xl md:p-7">
      <form
        noValidate
        aria-label={t("booking.newLink")}
        className="grid gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setSent(Boolean(await submit({ method: "POST", path: "/bookings/link", body: values })));
        }}
      >
        {sent && (
          <Alert tone="success" live title={t("booking.link.sent")}>
            {t("booking.link.sentText")}
          </Alert>
        )}
        {error && !error.fields && <Alert tone="danger" live title={message} />}
        <TextField label={t("ride.reference")} hint={t("booking.link.referenceHint")} autoComplete="off" maxLength={40} value={values.reference} error={fieldError("reference")} onChange={(event) => setValues({ ...values, reference: event.target.value })} />
        <TextField label={t("forms.email")} type="email" autoComplete="email" maxLength={254} value={values.email} error={fieldError("email")} onChange={(event) => setValues({ ...values, email: event.target.value })} />
        <Button type="submit" loading={pending}>
          {t("booking.newLink")}
        </Button>
      </form>
    </Card>
  );
}
