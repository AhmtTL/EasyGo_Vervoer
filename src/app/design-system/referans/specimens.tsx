"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/patterns/navigation";
import { ThemeSwitcher } from "@/components/patterns/preferences";
import { NotificationItem, RideCard, RouteLabel } from "@/components/patterns/ride";
import { PaymentStatus, RefundStatus, RideStatus } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { ToastCard } from "@/components/ui/toast";
import { useSiteNav } from "../samples";

function Specimen({ name, width, children }: { name: string; width?: number; children: ReactNode }) {
  return (
    <div data-specimen={name} className="w-fit" style={{ width }}>
      {children}
    </div>
  );
}

export function ReferenceSpecimens() {
  const t = useTranslations();
  const items = useSiteNav();
  const ride = { route: { from: "Baarn, Stationsplein", to: "Utrecht Centraal" }, pickupAt: "2027-01-15T13:00:00Z", grossCents: 6000 };
  return (
    <>
      <div data-specimen="header">
        <SiteHeader items={items} current="#home" account={{ href: "#login", label: t("nav.signIn") }} requestHref="#aanvraag" />
      </div>
      <main id="inhoud" className="grid justify-items-start gap-10 p-4">
        <h1 className="sr-only">{t("common.components")}</h1>
        <Specimen name="button-primary">
          <Button>{t("actions.request")}</Button>
        </Specimen>
        <Specimen name="ride-status">
          <RideStatus status="pending" />
        </Specimen>
        <Specimen name="payment-status">
          <PaymentStatus status="notDue" />
        </Specimen>
        <Specimen name="refund-status">
          <RefundStatus status="reviewing" />
        </Specimen>
        <Specimen name="ride-card-pending" width={358}>
          <RideCard {...ride} status="pending" payment="notDue" note={t("ride.next.pending")} />
        </Specimen>
        <Specimen name="ride-card-confirmed" width={358}>
          <RideCard {...ride} status="confirmed" payment="onlineDue" note={t("ride.next.confirmed")} action={<Button block>{t("ride.payNow")}</Button>} />
        </Specimen>
        <div className="hidden justify-items-start gap-10 md:grid">
          <Specimen name="alert-info" width={440}>
            <Alert title={t("feedback.confirmEach")}>{t("feedback.confirmEachText")}</Alert>
          </Specimen>
          <Specimen name="toast-success" width={460}>
            <ToastCard message={t("feedback.draftSaved")} onClose={() => undefined} />
          </Specimen>
          <Specimen name="notification-new" width={440}>
            <NotificationItem
              state="new"
              title={t("feedback.newRequest", { ref: "EG-1047" })}
              detail={
                <>
                  <RouteLabel from="Baarn" to="Utrecht" /> · 08:12
                </>
              }
            />
          </Specimen>
          <Specimen name="theme-switcher">
            <ThemeSwitcher />
          </Specimen>
        </div>
      </main>
    </>
  );
}
