"use client";

import { useLocale } from "next-intl";
import { useRef, useState } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import type { QuoteView } from "@/server/trips";
import { readDraft, saveDraft, toTrip } from "./draft";

/** Taslaktaki yolculuk için sunucudan yeni teklif alır ve sekmede saklar. */
export function useQuote() {
  const locale = useLocale();
  const { submit, pending, error } = useSubmit();
  const [failed, setFailed] = useState(false);
  const turn = useRef(0);
  return {
    pending,
    error: failed ? error : undefined,
    /** Rota değişince bekleyen yanıt ve eski hata düşer. */
    reset() {
      turn.current += 1;
      setFailed(false);
    },
    /** keep: kontrol adımında yenilenirken eski teklif yanıt gelene kadar durur. */
    async calculate(keep = false): Promise<boolean> {
      const mine = ++turn.current;
      setFailed(false);
      if (!keep) saveDraft({ quote: undefined, calculate: undefined });
      const asked = Date.now();
      const quote = await submit<QuoteView & { attribution: boolean }>({ method: "POST", path: "/quotes", body: { locale: locale.toUpperCase(), rides: toTrip(readDraft().rides) } });
      if (mine !== turn.current) return false;
      if (quote) saveDraft({ quote: { ...quote, until: asked + quote.validSeconds * 1000 } });
      else setFailed(true);
      return Boolean(quote);
    },
  };
}
