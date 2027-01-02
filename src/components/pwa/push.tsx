"use client";

import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/page-header";
import { useSubmit } from "@/components/admin/use-submit";
import { Benefits } from "@/components/member/auth";
import { Button, ButtonLink } from "@/components/ui/button";
import { Switch } from "@/components/ui/choice";
import { Alert } from "@/components/ui/feedback";
import { Card } from "@/components/ui/surface";

type PushState = "loading" | "unsupported" | "denied" | "off" | "on";

/** İzin yalnız müşteri "Ja, graag" deyince istenir; reddedilirse yeniden sorulmaz (EC-19). */
function usePush(serverKey: string | null) {
  const { submit, pending, message } = useSubmit();
  const [state, setState] = useState<PushState>("loading");
  const read = useCallback(async (): Promise<PushState> => {
    if (!serverKey || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
    if (Notification.permission === "denied") return "denied";
    const registration = await navigator.serviceWorker.getRegistration();
    return registration && (await registration.pushManager.getSubscription()) ? "on" : "off";
  }, [serverKey]);
  useEffect(() => {
    void read().then(setState);
  }, [read]);
  const turnOn = async () => {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return setState(permission === "denied" ? "denied" : "off");
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey! });
    const { endpoint, keys } = subscription.toJSON();
    if (await submit({ method: "POST", path: "/me/push-subscriptions", body: { endpoint, keys } })) setState("on");
    else await subscription.unsubscribe();
  };
  const turnOff = async () => {
    const subscription = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (subscription) {
      if (!(await submit({ method: "DELETE", path: "/me/push-subscriptions", body: { endpoint: subscription.endpoint } }))) return;
      await subscription.unsubscribe();
    }
    setState("off");
  };
  return { state, turnOn, turnOff, pending, message };
}

/** Meldingen sekmesindeki cihaz anahtarı; açmak önce açıklama ekranına götürür. */
export function PushCard({ serverKey }: { serverKey: string | null }) {
  const t = useTranslations("member.notify");
  const router = useRouter();
  const { state, turnOff, pending, message } = usePush(serverKey);
  return (
    <>
      {state === "denied" && (
        <div className="order-first">
          <Alert tone="warning" title={t("blocked")}>
            {t("blockedText")}
          </Alert>
        </div>
      )}
      <Card className="grid gap-2">
        <h2 className="text-section">{t("device")}</h2>
        <Switch label={t("push")} checked={state === "on"} disabled={state === "denied" || state === "unsupported" || state === "loading"} saving={pending} onChange={(next) => (next ? router.push("/mijn/profiel/meldingen") : void turnOff())} />
        <p className="text-muted">{t(state === "unsupported" ? "unavailable" : "pushText")}</p>
        {message && <p role="alert" className="font-semibold text-danger">{message}</p>}
      </Card>
    </>
  );
}

export function PushPage({ serverKey }: { serverKey: string | null }) {
  const t = useTranslations("pwa.push");
  const member = useTranslations("member");
  const { state, turnOn, turnOff, pending, message } = usePush(serverKey);
  const back = { href: "/mijn/profiel?tab=meldingen", label: member("notify.title") };
  const problem = message && <Alert tone="danger" live title={message} />;
  if (state === "on") {
    return (
      <div className="grid gap-4">
        <PageHeader back={back} title={t("onTitle")} />
        {problem}
        <Alert tone="success" live title={t("on")}>
          {t("onText")}
        </Alert>
        <div className="grid md:flex">
          <Button variant="secondary" loading={pending} onClick={() => void turnOff()}>
            {t("turnOff")}
          </Button>
        </div>
      </div>
    );
  }
  if (state === "denied" || state === "unsupported") {
    return (
      <div className="grid gap-4">
        <PageHeader back={back} title={t("offTitle")} />
        <Alert title={t("off")}>{t(state === "denied" ? "offText" : "unavailable")}</Alert>
        <div className="grid md:flex">
          <ButtonLink href="/mijn">{member("toRides")}</ButtonLink>
        </div>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <PageHeader back={back} title={t("askTitle")} subtitle={t("askText")} />
      {problem}
      <Card className="grid justify-items-start gap-3">
        <Bell aria-hidden className="size-7 text-primary" strokeWidth={1.5} />
        <Benefits items={[t("when1"), t("when2"), t("when3")]} />
        <div className="grid w-full gap-2 md:justify-items-start">
          <Button loading={pending || state === "loading"} onClick={() => void turnOn()}>
            {t("yes")}
          </Button>
          <ButtonLink href="/mijn/profiel?tab=meldingen" variant="secondary">
            {t("no")}
          </ButtonLink>
        </div>
      </Card>
    </div>
  );
}
