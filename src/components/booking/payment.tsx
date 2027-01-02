"use client";

import { CreditCard } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import { RouteLabel } from "@/components/patterns/ride";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { QrCode } from "@/components/ui/qr-code";
import { Spinner } from "@/components/ui/spinner";
import { Card, DetailRow, SkeletonCard } from "@/components/ui/surface";
import { useFormat } from "@/i18n/use-format";
import type { AttemptStatus, PaymentView } from "@/server/payments";
import { DocumentButton, useDocumentName } from "./document-button";

/** Ödeme sayfasından dönüşte aynı sekmede kullanılır; adrese yazılmaz. */
const STORED = "easygo_payment";
const stored = () => {
  try {
    return window.sessionStorage.getItem(STORED) ?? "";
  } catch {
    return "";
  }
};

async function readView(token: string): Promise<PaymentView | { code: string }> {
  try {
    const response = await fetch("/api/v1/payments/view", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
    const body = (await response.json()) as PaymentView & { error?: { code: string } };
    return response.ok ? body : { code: body.error?.code ?? "UNEXPECTED" };
  } catch {
    return { code: "OFFLINE" };
  }
}

function useStart(token: string) {
  const api = useSubmit();
  const [leaving, setLeaving] = useState(false);
  return {
    ...api,
    pending: api.pending || leaving,
    async start() {
      const result = await api.submit<{ url: string }>({ method: "POST", path: "/payments/start", body: { token } });
      if (!result) return false;
      try {
        window.sessionStorage.setItem(STORED, token);
      } catch {
        // Saklama kapalıysa dönüş sayfası yine sonucu gösterir.
      }
      setLeaving(true);
      window.location.assign(result.url);
      return true;
    },
  };
}

function Result({ title, text, children, side, live }: { title: string; text: string; children?: ReactNode; side?: ReactNode; live?: boolean }) {
  return (
    <div className={side ? "grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : "max-w-2xl"}>
      <div className="grid gap-5">
        <div role={live ? "status" : undefined}>
          <h1 className="text-display-mobile md:text-heading">{title}</h1>
          <p className="mt-1 text-muted">{text}</p>
        </div>
        {children}
      </div>
      {side}
    </div>
  );
}

function YourRides({ view }: { view: PaymentView }) {
  const t = useTranslations();
  const format = useFormat();
  return (
    <Card className="grid gap-3">
      <h2 className="text-section">{t(view.rides.length > 1 ? "pay.yourRides" : "pay.yourRide")}</h2>
      {view.rides.map((ride) => (
        <div key={ride.pickupAt} className="border-b border-hairline pb-3">
          <p className="font-semibold">
            <RouteLabel from={ride.from} to={ride.to} />
          </p>
          <p className="text-muted">{format.dateTime(ride.pickupAt)}</p>
          {view.rides.length > 1 && <p className="numeric text-muted">{format.money(ride.grossCents)}</p>}
        </div>
      ))}
      <dl>
        <DetailRow label={t("ride.reference")}>{view.ref}</DetailRow>
        <DetailRow label={t("price.total")} strong>
          {format.money(view.rides.reduce((sum, ride) => sum + ride.grossCents, 0))}
        </DetailRow>
      </dl>
    </Card>
  );
}

/** Kişisel ödeme bağlantısı. Sayfayı açmak ödeme başlatmaz. */
export function PaymentPage() {
  const t = useTranslations();
  const format = useFormat();
  const [token, setToken] = useState("");
  const [view, setView] = useState<PaymentView | { code: string }>();
  const { start, pending, message } = useStart(token);
  const nameOf = useDocumentName();
  const load = useCallback(async () => {
    const key = window.location.hash.slice(1);
    setToken(key);
    setView(key.length < 20 ? { code: "LINK_UNKNOWN" } : await readView(key));
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- anahtar yalnız tarayıcıda okunabilir
    void load();
    window.addEventListener("hashchange", load);
    return () => window.removeEventListener("hashchange", load);
  }, [load]);

  if (!view) {
    return (
      <div role="status">
        <h1 className="mb-5 text-display-mobile md:text-heading">{t("pay.loading")}</h1>
        <SkeletonCard />
      </div>
    );
  }
  const contact = (
    <ButtonLink href="/contact" variant="secondary">
      {t("common.contact")}
    </ButtonLink>
  );
  if ("code" in view) {
    const link = ["LINK_UNKNOWN", "LINK_EXPIRED", "INVALID_INPUT"].includes(view.code);
    return (
      <Result title={t(link ? "pay.link.title" : "states.error.title")} text={link ? t("pay.link.text") : t(view.code === "OFFLINE" ? "errors.OFFLINE" : view.code === "RATE_LIMITED" ? "errors.RATE_LIMITED" : "errors.UNEXPECTED")}>
        <div className="grid gap-3 md:flex">
          {link ? <ButtonLink href="/aanvraag/link">{t("booking.newLink")}</ButtonLink> : <Button onClick={() => void load()}>{t("common.retry")}</Button>}
          {contact}
        </div>
      </Result>
    );
  }
  const side = <YourRides view={view} />;
  if (view.state === "checking") {
    return (
      <Result title={t("pay.checking.title")} text={t("pay.checking.text")} side={side} live>
        <div>
          <Button variant="secondary" onClick={() => void load()}>
            {t("pay.checking.again")}
          </Button>
        </div>
      </Result>
    );
  }
  if (view.state !== "onlineDue" && view.state !== "failed") {
    const key = view.state === "inVehicle" ? "inTaxi" : view.state;
    return (
      <Result title={t(`pay.${key}.title`)} text={t(`pay.${key}.text`, { ref: view.ref })} side={side}>
        <div className="flex flex-wrap gap-3">
          {view.invoices.map((item) => (
            <DocumentButton key={item.id} document={item} token={token} name={nameOf(item)} />
          ))}
          {contact}
        </div>
      </Result>
    );
  }
  return (
    <Result title={t("pay.start.title", { amount: format.money(view.openCents) })} text={t("pay.start.text")} side={side}>
      {message && <Alert tone="danger" live title={message} />}
      <Card className="grid gap-4 md:p-7">
        <h2 className="text-section">{t("pay.start.how")}</h2>
        <p className="flex gap-3">
          <CreditCard aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
          {t("pay.start.methods")}
        </p>
        <div>
          <Button
            variant="accent"
            loading={pending}
            onClick={async () => {
              // Kaybeden istekten sonra güncel durum gösterilir.
              if (!(await start())) await load();
            }}
          >
            {t("pay.start.button")}
          </Button>
        </div>
      </Card>
      <Card className="hidden items-center gap-6 md:flex md:p-7">
        <div className="flex-1">
          <h2 className="text-section">{t("pay.start.phone")}</h2>
          <p className="text-muted">{t("pay.start.phoneText")}</p>
        </div>
        <div>
          <QrCode value={`${window.location.origin}/betalen#${token}`} label={t("pay.start.qr")} />
        </div>
      </Card>
    </Result>
  );
}

const POLL_MS = 3_000;
const POLLS = 40;

/** Sağlayıcıdan dönüş ödeme kanıtı değildir; yalnız sunucunun doğruladığı sonuç gösterilir (EC-13). */
export function PaymentReturn({ attemptId }: { attemptId: string }) {
  const t = useTranslations();
  const [status, setStatus] = useState<AttemptStatus>();
  const [problem, setProblem] = useState<"OFFLINE" | "NOT_FOUND" | "UNEXPECTED">();
  const [round, setRound] = useState(0);
  const [token, setToken] = useState("");
  const [view, setView] = useState<PaymentView>();
  const { start, pending, message } = useStart(token);
  const nameOf = useDocumentName();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- yalnız tarayıcıda okunabilir
    setToken(stored());
  }, []);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async (left: number) => {
      let next: AttemptStatus | undefined;
      try {
        const response = await fetch(`/api/v1/payments/status/${encodeURIComponent(attemptId)}`);
        if (!active) return;
        if (response.ok) setStatus((next = (await response.json()) as AttemptStatus));
        setProblem(response.ok ? undefined : response.status === 404 ? "NOT_FOUND" : "UNEXPECTED");
        if (response.status === 404) return;
      } catch {
        if (active) setProblem("OFFLINE");
      }
      if (active && left > 0 && (!next || next.state === "checking")) timer = setTimeout(() => void ask(left - 1), POLL_MS);
    };
    void ask(POLLS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [attemptId, round]);
  const paid = status?.state === "paid";
  useEffect(() => {
    if (!paid || !token) return;
    void readView(token).then((next) => !("code" in next) && setView(next));
  }, [paid, token]);

  const contact = (
    <ButtonLink href="/contact" variant="secondary">
      {t("common.contact")}
    </ButtonLink>
  );
  if (problem === "NOT_FOUND") {
    return (
      <Result title={t("pay.link.title")} text={t("pay.link.text")}>
        <div className="grid gap-3 md:flex">
          <ButtonLink href="/aanvraag/link">{t("booking.newLink")}</ButtonLink>
          {contact}
        </div>
      </Result>
    );
  }
  if (!status || status.state === "checking") {
    return (
      <Result title={t("pay.checking.title")} text={t("pay.checking.text")} live>
        <Spinner className="size-8 text-info" />
        {problem && <Alert tone="danger" live title={t(`errors.${problem}`)} />}
        <div>
          <Button variant="secondary" onClick={() => setRound(round + 1)}>
            {t("pay.checking.again")}
          </Button>
        </div>
      </Result>
    );
  }
  if (status.state === "failed") {
    const key = status.reason === "CANCELED" ? "cancelled" : status.reason === "EXPIRED" ? "expired" : "failed";
    return (
      <Result title={t(`pay.${key}.title`)} text={t(`pay.${key}.text`)} live>
        {message && <Alert tone="danger" live title={message} />}
        {!token && <p>{t("pay.failed.noLink")}</p>}
        <div className="grid gap-3 md:flex">
          {token && (
            <Button variant="accent" loading={pending} onClick={() => void start()}>
              {t(key === "cancelled" ? "pay.cancelled.button" : "pay.failed.button")}
            </Button>
          )}
          {contact}
        </div>
      </Result>
    );
  }
  return (
    <Result title={t(`pay.${status.state}.title`)} text={t(`pay.${status.state}.text`, { ref: status.ref })} side={view && <YourRides view={view} />} live>
      <div className="flex flex-wrap gap-3">
        {view?.invoices.map((item) => (
          <DocumentButton key={item.id} document={item} token={token} name={nameOf(item)} />
        ))}
        {status.state === "review" && contact}
      </div>
    </Result>
  );
}

const outcomes = ["PAID", "FAILED", "CANCELED", "EXPIRED", "PENDING"] as const;

/** Yalnız sahte sağlayıcının sayfası. */
export function TestPayment({ id, amountCents, description }: { id: string; amountCents: number; description: string }) {
  const t = useTranslations();
  const format = useFormat();
  const { submit, pending, message } = useSubmit();
  return (
    <div className="grid max-w-md gap-5">
      <Alert tone="warning" title={t("pay.test.title")}>
        {t("pay.test.text")}
      </Alert>
      <div>
        <h1 className="text-heading">{format.money(amountCents)}</h1>
        <p className="text-muted">{description}</p>
      </div>
      {message && <Alert tone="danger" live title={message} />}
      {outcomes.map((outcome) => (
        <Button
          key={outcome}
          variant={outcome === "PAID" ? "primary" : "secondary"}
          disabled={pending}
          onClick={async () => {
            const result = await submit<{ url: string }>({ method: "POST", path: `/payments/test/${id}`, body: { outcome } });
            if (result) window.location.assign(result.url);
          }}
        >
          {t(`pay.test.outcomes.${outcome}`)}
        </Button>
      ))}
    </div>
  );
}
