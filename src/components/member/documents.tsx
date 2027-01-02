"use client";

import { Download, FileText, ReceiptText } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import { Button, IconButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { toLocal } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";
import type { MemberDocument } from "@/server/member";

function useTexts() {
  const t = useTranslations("documents");
  const format = useFormat();
  const date = (item: MemberDocument) => format.dateNumeric(toLocal(item.issuedAt).date);
  return (item: MemberDocument) => ({
    name: item.type === "CREDIT_NOTE" ? t("correction", { number: item.previous ?? item.number }) : t(item.type === "INVOICE" ? "invoice" : "receipt", { number: item.number, ref: item.ref }),
    detail: item.type === "CREDIT_NOTE" ? t("correctionText") : item.type === "INVOICE" ? `${item.ref} · ${date(item)}` : t("receiptText", { date: date(item) }),
    amount: item.type === "RIDE_RECEIPT" ? null : item.type === "CREDIT_NOTE" ? t("refunded", { amount: format.money(Math.abs(item.totalCents)) }) : format.money(item.totalCents),
  });
}

/** Belge oturumla indirilir; adreste kişisel anahtar yoktur. */
export function DocumentList({ documents }: { documents: MemberDocument[] }) {
  const t = useTranslations();
  const texts = useTexts();
  const toast = useToast();
  const mail = useSubmit();
  const [busy, setBusy] = useState<string>();
  const [failed, setFailed] = useState<{ item: MemberDocument; code: "OFFLINE" | "UNEXPECTED" | "DOCUMENT_NOT_READY" }>();
  const download = async (item: MemberDocument) => {
    setBusy(item.id);
    setFailed(undefined);
    try {
      const response = await fetch(`/api/v1/me/documents/${item.id}`);
      if (!response.ok) return setFailed({ item, code: response.status === 409 ? "DOCUMENT_NOT_READY" : "UNEXPECTED" });
      const url = URL.createObjectURL(await response.blob());
      const link = window.document.createElement("a");
      link.href = url;
      link.download = `${item.number}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setFailed({ item, code: "OFFLINE" });
    } finally {
      setBusy(undefined);
    }
  };
  const send = async (item: MemberDocument) => {
    if (!(await mail.submit({ method: "POST", path: `/me/documents/${item.id}` }))) return;
    setFailed(undefined);
    toast({ message: t("member.documents.mailed") });
  };
  return (
    <div className="grid gap-2.5">
      {failed && (
        <div className="grid gap-3">
          <Alert tone="danger" live title={t("member.documents.failed")}>
            {failed.code === "UNEXPECTED" ? t("member.documents.failedText", { name: texts(failed.item).name }) : t(`errors.${failed.code}`)}
          </Alert>
          {mail.message && <Alert tone="danger" live title={mail.message} />}
          <div className="grid gap-2 md:flex">
            <Button onClick={() => void download(failed.item)}>{t("common.retry")}</Button>
            <Button variant="secondary" loading={mail.pending} onClick={() => void send(failed.item)}>
              {t("member.documents.mail")}
            </Button>
          </div>
        </div>
      )}
      <ul className="grid gap-2.5">
        {documents.map((item) => {
          const { name, detail, amount } = texts(item);
          const Icon = item.type === "RIDE_RECEIPT" ? ReceiptText : FileText;
          return (
            <li key={item.id} className="grid gap-3 rounded-card border border-hairline p-3 md:flex md:items-center">
              <div className="flex min-w-0 flex-1 gap-3 md:items-center">
                <Icon aria-hidden className="size-5 shrink-0 text-muted" />
                <div className="min-w-0 flex-1 md:flex md:items-center md:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold wrap-anywhere">{name}</p>
                    <p className="text-label text-muted">{detail}</p>
                  </div>
                  {amount && <p className="numeric font-semibold">{amount}</p>}
                </div>
              </div>
              <IconButton icon={Download} loading={busy === item.id} label={t("documents.download", { name })} onClick={() => void download(item)} className="max-md:hidden" />
              <Button variant="secondary" loading={busy === item.id} onClick={() => void download(item)} aria-label={t("documents.download", { name })} className="md:hidden">
                {t("member.documents.download")}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
