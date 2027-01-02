"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SkeletonCard } from "@/components/ui/surface";
import type { BookingView as Booking } from "@/server/bookings";
import { clearDraft } from "./draft";

type State = { status: "loading" } | { status: "ready"; booking: Booking } | { status: "failed"; code: string };

/** Misafirin kişisel bağlantısı. Anahtar adresin # bölümündedir; sayfayı açmak hiçbir şeyi değiştirmez. */
export function BookingGate({ received, children }: { received?: boolean; children: (booking: Booking, token: string, onChange: (booking: Booking) => void) => ReactNode }) {
  const t = useTranslations();
  const [state, setState] = useState<State>({ status: "loading" });
  const [token, setToken] = useState("");
  const load = useCallback(async () => {
    const key = window.location.hash.slice(1);
    setToken(key);
    setState({ status: "loading" });
    if (key.length < 20) return setState({ status: "failed", code: "LINK_UNKNOWN" });
    try {
      const response = await fetch("/api/v1/bookings/view", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: key }) });
      const body = (await response.json()) as Booking & { error?: { code: string } };
      setState(response.ok ? { status: "ready", booking: body } : { status: "failed", code: body.error?.code ?? "UNEXPECTED" });
    } catch {
      setState({ status: "failed", code: "OFFLINE" });
    }
  }, []);
  useEffect(() => {
    // Talep ulaştı; yolculuk ve iletişim bilgisi sekmede tutulmaz.
    if (received) clearDraft();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- anahtar yalnız tarayıcıda okunabilir
    void load();
    window.addEventListener("hashchange", load);
    return () => window.removeEventListener("hashchange", load);
  }, [load, received]);

  if (state.status === "loading") {
    return (
      <div role="status">
        <h1 className="mb-5 text-display-mobile md:text-heading">{t("booking.loading")}</h1>
        <SkeletonCard />
      </div>
    );
  }
  if (state.status === "failed") {
    const known = state.code === "LINK_EXPIRED" ? "expired" : state.code === "LINK_UNKNOWN" || state.code === "INVALID_INPUT" ? "unknown" : undefined;
    return (
      <div className="max-w-xl">
        <h1 className="text-display-mobile md:text-heading">{known ? t(`booking.link.${known}.title`) : t("states.error.title")}</h1>
        <p className="mt-3 mb-5 text-muted">{known ? t(`booking.link.${known}.text`) : t(state.code === "OFFLINE" ? "errors.OFFLINE" : state.code === "RATE_LIMITED" ? "errors.RATE_LIMITED" : "errors.UNEXPECTED")}</p>
        <div className="grid gap-3 md:flex">
          {known ? <ButtonLink href="/aanvraag/link">{t("booking.newLink")}</ButtonLink> : <Button onClick={() => void load()}>{t("common.retry")}</Button>}
          <ButtonLink href="/contact" variant="secondary">
            {t("common.contact")}
          </ButtonLink>
        </div>
      </div>
    );
  }
  return children(state.booking, token, (booking) => setState({ status: "ready", booking }));
}
