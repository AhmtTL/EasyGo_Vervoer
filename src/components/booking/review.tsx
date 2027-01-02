"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import type { PlaceOption } from "@/components/patterns/address-autocomplete";
import { RouteLabel } from "@/components/patterns/ride";
import { Button, ButtonLink } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Card, DetailRow, SkeletonCard } from "@/components/ui/surface";
import { normalizePhone, paymentLabel, TERMS_VERSION } from "@/domain/contact";
import { momentOf } from "@/domain/moment";
import { useFormat } from "@/i18n/use-format";
import { ArrivalNotice } from "./airport";
import { contactProblems, emptyContact, nameIn, useStep } from "./details-form";
import { saveDraft, useMinutesLeft } from "./draft";
import { Validity } from "./price-panel";
import { RideFacts, RoutePoints, useRideTitle } from "./ride-details";
import { useQuote } from "./use-quote";

/** Son adım. Tutar gönderilmez; sunucu yalnız teklif kimliğini alır. */
export function Review({ popular }: { popular: PlaceOption[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const router = useRouter();
  const draft = useStep();
  const renewal = useQuote();
  const { submit, pending, error: lastError, message } = useSubmit();
  const [sentQuote, setSentQuote] = useState<string>();
  const [accepted, setAccepted] = useState(false);
  const [asked, setAsked] = useState(false);
  const [done, setDone] = useState(false);
  const minutes = useMinutesLeft(draft?.quote.until);
  const title = useRideTitle(draft?.quote.rides ?? []);
  const contact = draft?.contact ?? emptyContact;
  const incomplete = Boolean(draft) && contactProblems(contact).length > 0;
  useEffect(() => {
    if (incomplete) router.replace("/reserveren/gegevens");
  }, [incomplete, router]);
  if (!draft || incomplete) return <SkeletonCard />;

  const { quote } = draft;
  const nameOf = nameIn(popular);
  // Yenilenen teklifte önceki gönderimin hatası geçmez.
  const error = sentQuote === quote.quoteId ? lastError : undefined;
  const expired = minutes === 0 || error?.code === "QUOTE_EXPIRED";
  const taken = error?.code === "TIME_TAKEN" ? error : undefined;
  /** Yakın saat seçilince yalnız o yolculuk değişir ve yeni fiyat alınır. */
  const pick = async (at: string) => {
    setAccepted(false);
    setAsked(false);
    saveDraft({ rides: draft.rides.map((ride, index) => (index === taken!.ride ? { ...ride, occurrence: undefined, ...momentOf(at) } : ride)) });
    if (!(await renewal.calculate(true))) saveDraft({ quote: undefined, calculate: true });
  };
  const used = error?.code === "QUOTE_USED" || error?.code === "IDEMPOTENCY_MISMATCH";
  const send = async () => {
    setAsked(true);
    if (!accepted || expired || used) return;
    setSentQuote(quote.quoteId);
    const result = await submit<{ token: string }>({
      method: "POST",
      path: "/bookings",
      // Teklif başına tek anahtar: sayfa yenilense de aynı gönderim ikinci talep açmaz.
      key: `quote-${quote.quoteId}`,
      body: {
        quoteId: quote.quoteId,
        name: contact.name.trim(),
        email: contact.email.trim(),
        phone: normalizePhone(contact.phone),
        locale: locale.toUpperCase(),
        paymentChoice: contact.payment,
        inVehicleMethod: contact.method ?? null,
        termsVersion: TERMS_VERSION,
        accepted: true,
      },
    });
    if (!result) return;
    setDone(true);
    router.replace(`/reserveren/ontvangen#${result.token}`);
  };
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="grid gap-4">
        {quote.rides.map((ride, index) => (
          <div key={index} className="grid gap-4">
            <ArrivalNotice ride={ride} />
            <Card className="grid gap-4 md:p-7">
              <div className="flex min-h-11 items-center justify-between gap-3">
                <h2 className="text-section">{quote.rides.length > 1 ? title(index) : <RouteLabel from={nameOf(ride.points[0]!)} to={nameOf(ride.points.at(-1)!)} />}</h2>
                <ButtonLink href="/reserveren" variant="quiet" aria-label={`${title(index)}: ${t("booking.change")}`}>
                  {t("booking.change")}
                </ButtonLink>
              </div>
              <RoutePoints ride={ride} nameOf={nameOf} />
              <RideFacts ride={ride} />
            </Card>
          </div>
        ))}
        <Card className="grid gap-3 md:p-7">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 className="text-section">{t("booking.detailsAndPay")}</h2>
            <ButtonLink href="/reserveren/gegevens" variant="quiet" aria-label={`${t("booking.detailsAndPay")}: ${t("booking.change")}`}>
              {t("booking.change")}
            </ButtonLink>
          </div>
          <dl>
            <DetailRow label={t("forms.name")}>
              <span className="wrap-anywhere">{contact.name}</span>
            </DetailRow>
            <DetailRow label={t("forms.email")}>
              <span className="wrap-anywhere">{contact.email}</span>
            </DetailRow>
            <DetailRow label={t("forms.phone")}>{normalizePhone(contact.phone)}</DetailRow>
            <DetailRow label={t("forms.payment")}>{t(`forms.${paymentLabel(contact.payment, contact.method)}`)}</DetailRow>
          </dl>
        </Card>
        {quote.rides.some((ride) => ride.limitCents > 0) && <p className="text-muted">{t("booking.damageOnly")}</p>}
      </div>
      <Card className="grid gap-4">
        <h2 className="text-section">{t("booking.summary")}</h2>
        <dl>
          {quote.rides.map((ride, index) => (
            <DetailRow key={index} label={title(index)}>
              {format.money(ride.grossCents)}
            </DetailRow>
          ))}
        </dl>
        <div>
          <p className="text-muted">{t("price.total")}</p>
          <p className="numeric text-heading">{format.money(quote.totalCents)}</p>
        </div>
        {expired ? (
          <>
            <Alert tone="warning" live title={t("booking.expired")}>
              {t("booking.expiredText")}
            </Alert>
            <Button
              block
              loading={renewal.pending}
              onClick={async () => {
                // Yeni tutar yeni kabul ister.
                setAccepted(false);
                setAsked(false);
                if (await renewal.calculate(true)) return;
                // Saat artık uygun değilse ilk adım hatayı gösterir; girilenler kalır.
                saveDraft({ quote: undefined, calculate: true });
              }}
            >
              {t("booking.renew")}
            </Button>
          </>
        ) : (
          <Validity quote={quote} />
        )}
        {!expired && (
          <Checkbox
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
            label={t("forms.accept")}
            error={asked && !accepted ? t("booking.acceptError") : undefined}
          />
        )}
        <p className="text-label text-muted">
          {t.rich("booking.termsLinks", {
            terms: (text) => (
              <a href="/voorwaarden" target="_blank" className="inline-flex min-h-11 items-center text-primary underline">
                {text}
              </a>
            ),
            cancel: (text) => (
              <a href="/annuleren" target="_blank" className="inline-flex min-h-11 items-center text-primary underline">
                {text}
              </a>
            ),
          })}
        </p>
        {taken && (
          <div className="grid gap-3">
            <Alert tone="warning" live title={t("booking.taken", { time: format.time(quote.rides[taken.ride ?? 0]!.pickupAt) })}>
              {t(draft.rides[taken.ride ?? 0]?.arrival || !taken.starts?.length ? "booking.takenOther" : "booking.takenText")}
            </Alert>
            {!draft.rides[taken.ride ?? 0]?.arrival &&
              taken.starts?.map((at) => (
                <Button key={at} variant="secondary" loading={renewal.pending} onClick={() => void pick(at)}>
                  {format.dateTime(at)}
                </Button>
              ))}
            <ButtonLink href="/reserveren" variant="quiet">
              {t("booking.otherTime")}
            </ButtonLink>
          </div>
        )}
        {error && !expired && !taken && (
          <Alert tone="danger" live title={used ? t("booking.used") : t("booking.failed")}>
            {used ? t("booking.usedText") : error.code === "OFFLINE" || error.code === "UNEXPECTED" ? t("booking.failedText") : message}
          </Alert>
        )}
        {used ? (
          <ButtonLink href="/aanvraag/link" block>
            {t("booking.newLink")}
          </ButtonLink>
        ) : (
          <Button variant="accent" block disabled={expired || Boolean(taken)} loading={pending || done} onClick={() => void send()}>
            {t("actions.request")}
          </Button>
        )}
        <p className="text-center text-label text-muted">{t("booking.payNothing")}</p>
      </Card>
      <Dialog open={pending || done} onOpenChange={() => undefined} busy title={t("booking.sending")}>
        {t("booking.sendingText")}
      </Dialog>
    </div>
  );
}
