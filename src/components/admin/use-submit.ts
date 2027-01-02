"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import type { TripIssue } from "@/domain/trip";
import type { PlanConflict } from "@/server/requests";
import type { AffectedRide } from "@/server/resources";

export interface SubmitError {
  code: string;
  field?: string;
  fields?: string[];
  rides?: AffectedRide[];
  issues?: TripIssue[];
  /** Takvimdeki engeller ve önerilen başlangıçlar. */
  conflicts?: PlanConflict[];
  starts?: string[];
  ride?: number;
  matches?: { id: string; name: string }[];
  /** Çakışan sabit rota. */
  route?: { id: string; label: string; priceCents: number; from: string | null; to: string | null };
}
interface Request {
  method: "POST" | "PUT" | "DELETE";
  path: string;
  body?: unknown;
  revision?: number;
  /** İşin kendi tekillik anahtarı; sayfa yenilense de aynı kalır. */
  key?: string;
}

/**
 * Panel yazmaları. Aynı içerik yeniden gönderilirse aynı tekillik anahtarı kullanılır;
 * yanıt yolda kaybolsa da ikinci kayıt oluşmaz. Hata olunca form durumu korunur.
 */
export function useSubmit() {
  const t = useTranslations("errors");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<SubmitError>();
  const last = useRef<{ content: string; key: string }>(undefined);

  async function submit<T = { id: string }>({ method, path, body, revision, key }: Request): Promise<T | undefined> {
    const content = JSON.stringify([method, path, body, revision]);
    if (last.current?.content !== content) last.current = { content, key: crypto.randomUUID() };
    setPending(true);
    setError(undefined);
    try {
      const response = await fetch(`/api/v1${path}`, {
        method,
        headers: { "content-type": "application/json", "idempotency-key": key ?? last.current.key, ...(revision !== undefined && { "if-match": `"${revision}"` }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const result = (await response.json().catch(() => ({}))) as T & { error?: SubmitError };
      if (response.ok) {
        last.current = undefined;
        return result;
      }
      // Kesin yanıt geldi; düzeltilen işlem yeni istektir.
      if (response.status < 500) last.current = undefined;
      setError(result.error ?? { code: "UNEXPECTED" });
    } catch {
      setError({ code: "OFFLINE" });
    } finally {
      setPending(false);
    }
    return undefined;
  }

  const text = (code: string) => t((t.has(code as "UNEXPECTED") ? code : "UNEXPECTED") as "UNEXPECTED");
  const known = (field: string) => t.has(`fields.${field}` as "fields.name");
  return {
    pending,
    error,
    submit,
    /** Formun üstünde gösterilecek genel hata. */
    message: error && text(error.code),
    fieldError(field: string) {
      if (!error || (error.field !== field && !error.fields?.includes(field))) return undefined;
      return error.code === "INVALID_INPUT" && known(field) ? t(`fields.${field}` as "fields.name") : text(error.code);
    },
  };
}
