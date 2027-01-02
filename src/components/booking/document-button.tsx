"use client";

import { FileText } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldNote } from "@/components/ui/field";
import type { DocumentView } from "@/server/documents";

/** Anahtar adrese yazılmadan belgeyi indirir. */
export function DocumentButton({ document: item, token, name }: { document: DocumentView; token: string; name: string }) {
  const t = useTranslations();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<"OFFLINE" | "UNEXPECTED" | "DOCUMENT_NOT_READY">();
  const download = async () => {
    setPending(true);
    setError(undefined);
    try {
      const response = await fetch(`/api/v1/documents/${item.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
      if (!response.ok) return setError(response.status === 409 ? "DOCUMENT_NOT_READY" : "UNEXPECTED");
      const url = URL.createObjectURL(await response.blob());
      const link = window.document.createElement("a");
      link.href = url;
      link.download = `${item.number}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setError("OFFLINE");
    } finally {
      setPending(false);
    }
  };
  return (
    <div>
      <Button variant="secondary" icon={FileText} loading={pending} onClick={() => void download()}>
        {t("documents.download", { name })}
      </Button>
      {error && <FieldNote tone="error">{t(`errors.${error}`)}</FieldNote>}
    </div>
  );
}

export const useDocumentName = () => {
  const t = useTranslations("documents");
  return (item: DocumentView) => t(item.type === "RIDE_RECEIPT" ? "receipt" : item.type === "INVOICE" ? "invoice" : "correction", { number: item.number, ref: item.number });
};
