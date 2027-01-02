"use client";

import { Check, Ellipsis, Download, Plus, RotateCw, Share, Smartphone, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PageHeader } from "@/components/admin/page-header";
import { Benefits } from "@/components/member/auth";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Logo } from "@/components/ui/logo";
import { Card } from "@/components/ui/surface";

interface InstallPrompt extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}
interface State {
  prompt?: InstallPrompt;
  waiting?: ServiceWorker;
  installed?: boolean;
}
let state: State = {};
const empty: State = {};
const listeners = new Set<() => void>();
const change = (next: State) => {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const usePwa = () => useSyncExternalStore(subscribe, () => state, () => empty);

/** Tarayıcının kurulum penceresi yakalanır ve yalnız müşteri düğmeye basınca açılır. */
export function PwaSetup() {
  useEffect(() => {
    const capture = (event: Event) => {
      event.preventDefault();
      change({ prompt: event as InstallPrompt });
    };
    const installed = () => change({ prompt: undefined, installed: true });
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", installed);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((registration) => {
          // İlk kurulumda denetleyen sürüm yoktur; yalnız güncelleme duyurulur.
          const check = () => registration.waiting && navigator.serviceWorker.controller && change({ waiting: registration.waiting });
          check();
          registration.addEventListener("updatefound", () => registration.installing?.addEventListener("statechange", check));
        })
        .catch(() => undefined);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  return null;
}

/** Yenileme yalnız müşteri isteyince olur; yarım kalan form kendiliğinden kapanmaz. */
export function UpdateNotice() {
  const t = useTranslations("pwa.update");
  const { waiting } = usePwa();
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const update = () => {
    setBusy(true);
    navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
    waiting?.postMessage("update");
  };
  if (busy) {
    return (
      <div role="status" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-canvas text-center">
        <Logo size={96} />
        <p className="text-section">{t("busy")}</p>
        <p className="text-muted">{t("busyText")}</p>
      </div>
    );
  }
  if (!waiting || later) return null;
  return (
    <Card role="status" className="mb-4 grid gap-3">
      <div className="flex gap-3">
        <RotateCw aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
        <div>
          <p className="font-semibold">{t("title")}</p>
          <p className="text-muted">{t("text")}</p>
        </div>
      </div>
      <div className="grid gap-2 md:flex">
        <Button onClick={update}>{t("now")}</Button>
        <Button variant="secondary" onClick={() => setLater(true)}>
          {t("later")}
        </Button>
      </div>
    </Card>
  );
}

const watchConnection = (listener: () => void) => {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
};

/** Bağlantı dönünce açık sayfanın sunucu verisi yenilenir. */
export function ConnectionNotice() {
  const t = useTranslations();
  const router = useRouter();
  const online = useSyncExternalStore(watchConnection, () => navigator.onLine, () => true);
  const wasOffline = useRef(false);
  const [back, setBack] = useState(false);
  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    setBack(true);
    router.refresh();
    const timer = setTimeout(() => setBack(false), 8_000);
    return () => clearTimeout(timer);
  }, [online, router]);
  if (!online) return <div className="mb-4"><Alert tone="warning" live title={t("states.offline.title")}>{t("states.offline.text")}</Alert></div>;
  return back ? <div className="mb-4"><Alert tone="success" live title={t("pwa.online")}>{t("pwa.onlineText")}</Alert></div> : null;
}

type Device = "loading" | "installed" | "prompt" | "guide" | "unavailable";
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

const steps = {
  android: [["menu", Ellipsis], ["add", Plus], ["install", Download], ["open", Check]],
  iphone: [["share", Share], ["home", Plus], ["webapp", Smartphone], ["confirm", Check]],
} as const satisfies Record<string, readonly (readonly [string, LucideIcon])[]>;

function Steps({ device, icons }: { device: keyof typeof steps; icons?: boolean }) {
  const t = useTranslations("pwa.steps");
  return (
    <ol className="grid gap-3">
      {steps[device].map(([key, Icon], index) => (
        <li key={key} className="flex items-center gap-3">
          <span aria-hidden className="numeric flex size-8 shrink-0 items-center justify-center rounded-pill bg-primary text-label font-semibold text-on-primary">
            {index + 1}
          </span>
          <span className="flex-1">{t(`${device}.${key}` as "android.menu")}</span>
          {icons && <Icon aria-hidden className="size-5 shrink-0 text-muted" />}
        </li>
      ))}
    </ol>
  );
}

/** Kurulum hiç kendiliğinden sorulmaz. Desteklenmeyen tarayıcıda site aynı şekilde çalışır (EC-19). */
export function InstallPage() {
  const t = useTranslations();
  const router = useRouter();
  const { prompt, installed } = usePwa();
  const device = useSyncExternalStore<Device>(
    subscribe,
    () => {
      if (installed || standalone()) return "installed";
      if (prompt) return "prompt";
      return /Android|iPhone|iPad/.test(navigator.userAgent) || "onbeforeinstallprompt" in window ? "guide" : "unavailable";
    },
    () => "loading",
  );
  const back = { href: "/mijn/profiel", label: t("member.tabs.profile") };
  if (device === "installed") {
    return (
      <div className="grid gap-4">
        <PageHeader back={back} title={t("pwa.installed.title")} />
        <Alert tone="success" title={t("pwa.installed.nothing")}>
          {t("pwa.installed.text")}
        </Alert>
        <Card className="grid gap-3">
          <Logo size={96} />
          <p className="text-muted">{t("pwa.installed.remove")}</p>
        </Card>
        <div className="grid md:flex">
          <ButtonLink href="/mijn">{t("member.toRides")}</ButtonLink>
        </div>
      </div>
    );
  }
  if (device === "unavailable") {
    return (
      <div className="grid gap-4">
        <PageHeader back={back} title={t("pwa.unavailable.title")} subtitle={t("pwa.unavailable.text")} />
        <Alert title={t("pwa.unavailable.keep")}>{t("pwa.unavailable.keepText")}</Alert>
        <Card>
          <p>{t("pwa.unavailable.other")}</p>
        </Card>
        <div className="grid md:flex">
          <ButtonLink href="/mijn">{t("pwa.unavailable.action")}</ButtonLink>
        </div>
      </div>
    );
  }
  if (device === "prompt") {
    const install = async () => {
      const result = await prompt!.prompt();
      // Tarayıcı aynı pencereyi ikinci kez açmaz.
      change({ prompt: undefined, installed: result.outcome === "accepted" });
    };
    return (
      <div className="grid gap-4">
        <PageHeader back={back} title={t("pwa.title")} subtitle={t("pwa.intro")} />
        <Card className="grid justify-items-start gap-3">
          <Logo size={96} />
          <h2 className="text-section">EasyGo Vervoer</h2>
          <Benefits items={[t("pwa.benefit1"), t("pwa.benefit2"), t("pwa.benefit3")]} />
          <div className="grid w-full gap-2 md:justify-items-start">
            <Button variant="accent" onClick={() => void install()}>
              {t("pwa.install")}
            </Button>
            <Button variant="secondary" onClick={() => router.push("/mijn/profiel")}>
              {t("pwa.notNow")}
            </Button>
          </div>
        </Card>
        <Card className="grid gap-2">
          <h2 className="text-section">{t("pwa.trouble")}</h2>
          <div className="grid gap-2 md:flex">
            <ButtonLink href="/mijn/profiel/telefoon/android" variant="quiet">
              {t("pwa.forAndroid")}
            </ButtonLink>
            <ButtonLink href="/mijn/profiel/telefoon/iphone" variant="quiet">
              {t("pwa.forIphone")}
            </ButtonLink>
          </div>
        </Card>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <PageHeader back={back} title={t("pwa.title")} subtitle={t("pwa.noStore")} />
      <div className="grid items-start gap-4 md:grid-cols-2">
        {(["android", "iphone"] as const).map((kind) => (
          <Card key={kind} className="grid gap-4">
            <h2 className="text-section">{t(`pwa.with.${kind}`)}</h2>
            <Steps device={kind} />
          </Card>
        ))}
      </div>
    </div>
  );
}

export function InstallGuide({ device }: { device: "android" | "iphone" }) {
  const t = useTranslations("pwa");
  return (
    <div className="grid gap-4">
      <PageHeader back={{ href: "/mijn/profiel/telefoon", label: t("title") }} title={t(`guide.${device}.title`)} subtitle={t(`guide.${device}.text`)} />
      <Card className="grid gap-4">
        <h2 className="text-section">{t("follow")}</h2>
        <Steps device={device} icons />
      </Card>
      <div className="grid md:flex">
        <ButtonLink href="/mijn/profiel" variant="secondary">
          {t("done")}
        </ButtonLink>
      </div>
    </div>
  );
}
