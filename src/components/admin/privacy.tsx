"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { TextArea } from "@/components/ui/field";
import { Card, DetailRow } from "@/components/ui/surface";
import { toLocal } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";
import type { PrivacyRow } from "@/server/member";
import { onSubmit } from "./auth-forms";
import { useSubmit } from "./use-submit";

export function PrivacyList({ rows }: { rows: PrivacyRow[] }) {
  const t = useTranslations("privacyAdmin");
  if (!rows.length) return <Alert tone="success" title={t("none")} />;
  return (
    <ul className="grid max-w-3xl gap-4">
      {rows.map((row) => (
        <li key={row.id}>
          <Request row={row} />
        </li>
      ))}
    </ul>
  );
}

function Request({ row }: { row: PrivacyRow }) {
  const t = useTranslations();
  const format = useFormat();
  const router = useRouter();
  const { submit, pending, message, fieldError } = useSubmit();
  const [note, setNote] = useState("");
  const wrong = fieldError("note");
  const done = async () => {
    if (await submit({ method: "POST", path: `/admin/privacy-requests/${row.id}`, body: { note } })) router.refresh();
  };
  return (
    <Card>
      <form noValidate onSubmit={onSubmit(done)} className="grid gap-4">
        <div>
          <h2 className="text-section">
            {t(`privacyAdmin.kinds.${row.kind}`)}: {row.name}
          </h2>
          <p className="text-muted">{t(`privacyAdmin.hints.${row.kind}`)}</p>
        </div>
        <dl>
          <DetailRow label={t("forms.email")}>{row.email}</DetailRow>
          <DetailRow label={t("privacyAdmin.due")} strong>
            {format.dateNumeric(toLocal(row.dueAt).date)}
          </DetailRow>
        </dl>
        {message && !wrong && <Alert tone="danger" live title={message} />}
        <TextArea label={t("privacyAdmin.note")} rows={2} maxLength={1000} value={note} error={wrong} onChange={(event) => setNote(event.target.value)} />
        <div className="grid gap-2 md:flex">
          <Button type="submit" loading={pending}>
            {t("privacyAdmin.done")}
          </Button>
          {row.customerId && (
            <ButtonLink href={`/admin/customers/${row.customerId}`} variant="secondary">
              {t("common.open")}
              <span className="sr-only">: {row.name}</span>
            </ButtonLink>
          )}
        </div>
      </form>
    </Card>
  );
}
