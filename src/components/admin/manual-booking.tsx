"use client";

import { Trash2, UserRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { newRide, repeatOf, returnOf, toTrip, type DraftRide } from "@/components/booking/draft";
import { Steps } from "@/components/booking/progress";
import { useRideTitle } from "@/components/booking/ride-details";
import { RideFields } from "@/components/booking/trip-form";
import type { PlaceOption } from "@/components/patterns/address-autocomplete";
import { RouteLabel } from "@/components/patterns/ride";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Checkbox, RadioCards } from "@/components/ui/choice";
import { Alert } from "@/components/ui/feedback";
import { TextArea, TextField } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Card, DetailRow } from "@/components/ui/surface";
import { normalizePhone, PHONE } from "@/domain/contact";
import type { Assignment } from "@/domain/planning";
import { checkTrip, MAX_RIDES, type TripIssue, type TripLimits } from "@/domain/trip";
import { localeNames, locales } from "@/i18n/config";
import { moneyInput, parseMoney } from "@/i18n/format";
import { useFormat } from "@/i18n/use-format";
import type { CustomerRow } from "@/server/customers";
import type { QuotePlan } from "@/server/requests";
import type { QuoteView } from "@/server/trips";
import { AssignmentFields, ConflictAlert, CostRows, PlanningRows } from "./planning";
import { useSubmit } from "./use-submit";

const stepKeys = ["customer", "rides", "planning", "price", "agreement"] as const;
type Customer = Pick<CustomerRow, "name" | "email" | "phone" | "locale"> & { id: string | null };
type Payment = "ONLINE" | "CASH" | "PIN";

/** BR-07: telefonla alınan rit. Bilgiler yalnız bu sayfada tutulur; son adımda tek işlemde kaydedilir. */
export function ManualBooking({ limits, popular, today }: { limits: TripLimits; popular: PlaceOption[]; today: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const api = useSubmit();
  const top = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(1);
  const [customer, setCustomer] = useState<Customer>();
  const [fresh, setFresh] = useState<Customer>();
  const [asked, setAsked] = useState(false);
  const [rides, setRides] = useState<DraftRide[]>(() => [{ ...newRide("OUT"), date: today }]);
  const [issues, setIssues] = useState<TripIssue[]>([]);
  const [note, setNote] = useState("");
  const [quote, setQuote] = useState<QuoteView>();
  /** Özel fiyattan önceki tarife tutarları. */
  const [standards, setStandards] = useState<number[]>([]);
  const [plan, setPlan] = useState<QuotePlan>();
  const [chosen, setChosen] = useState<Assignment[]>([]);
  const [prices, setPrices] = useState<{ text?: string; reason: string }[]>([]);
  const [payment, setPayment] = useState<Payment>();
  const [method, setMethod] = useState<"PHONE" | "EMAIL" | "IN_PERSON">("PHONE");
  const [methodNote, setMethodNote] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [sendMail, setSendMail] = useState(true);
  const [done, setDone] = useState<string>();
  const title = useRideTitle(quote?.rides ?? []);

  const go = (next: number) => {
    setAsked(false);
    setStep(next);
    setTimeout(() => top.current?.focus());
  };
  const text = (issue: TripIssue | undefined) => issue && (issue.problem === "CAPACITY" ? t("forms.passengersTooMany", { count: limits.capacity }) : t(`trip.problems.${issue.problem}`));
  const setRide = (index: number, ride: DraftRide) => {
    const next = rides.map((item, at) => (at === index ? ride : item));
    setRides(next);
    if (issues.length) setIssues(checkTrip(toTrip(next), limits, new Date()));
  };
  const standard = (index: number) => standards[index] ?? 0;
  const special = (index: number) => {
    const row = prices[index];
    const cents = row?.text === undefined ? undefined : parseMoney(row.text, locale);
    return cents == null || cents === standard(index) ? null : { cents, reason: row!.reason.trim() };
  };
  const wrongPrice = (index: number) => prices[index]?.text !== undefined && (parseMoney(prices[index].text, locale) ?? 0) < 100;
  const price = (withPrices: boolean) => api.submit<QuoteView>({ method: "POST", path: "/admin/quotes", body: { locale: (customer?.locale ?? "NL").toUpperCase(), rides: toTrip(rides), prices: withPrices ? rides.map((_, index) => special(index)) : undefined } });
  const assess = async (quoteId: string, assignments: (Assignment | null)[]) => {
    const result = await api.submit<QuotePlan>({ method: "POST", path: `/admin/quotes/${quoteId}/plan`, body: { assignments } });
    if (!result) return false;
    setPlan(result);
    setChosen(result.rides.map(({ vehicleId, driverId }) => ({ vehicleId, driverId })));
    return true;
  };

  const problems = fresh && {
    name: !fresh.name.trim() && t("errors.fields.name"),
    email: !/^\S+@\S+\.\S+$/.test(fresh.email.trim()) && t("errors.fields.email"),
    phone: !PHONE.test(normalizePhone(fresh.phone)) && t("errors.fields.phone"),
  };
  const next = async () => {
    setAsked(true);
    if (step === 1) {
      if (fresh) {
        if (Object.values(problems!).some(Boolean)) return;
        setCustomer({ ...fresh, name: fresh.name.trim(), email: fresh.email.trim(), phone: normalizePhone(fresh.phone) });
      } else if (!customer) return;
      return go(2);
    }
    if (step === 2) {
      const found = checkTrip(toTrip(rides), limits, new Date());
      setIssues(found);
      if (found.length) return;
      const result = await price(false);
      if (!result) return;
      setQuote(result);
      setStandards(result.rides.map((ride) => ride.grossCents));
      setPrices(result.rides.map(() => ({ reason: "" })));
      if (await assess(result.quoteId, result.rides.map(() => null))) go(3);
      return;
    }
    if (step === 3) return plan?.rides.every((ride) => !ride.conflicts.length) ? go(4) : undefined;
    if (step === 4) {
      if (rides.some((_, index) => wrongPrice(index) || (special(index) && !special(index)!.reason))) return;
      if (rides.some((_, index) => special(index) || prices[index]?.text !== undefined)) {
        const result = await price(true);
        if (!result) return;
        setQuote(result);
      }
      return go(5);
    }
    if (!payment || !accepted) return;
    const result = await api.submit({
      method: "POST",
      path: "/admin/bookings",
      body: {
        quoteId: quote!.quoteId,
        customerId: customer!.id,
        name: customer!.name,
        email: customer!.email,
        phone: customer!.phone,
        locale: customer!.locale,
        paymentChoice: payment === "ONLINE" ? "ONLINE" : "IN_VEHICLE",
        inVehicleMethod: payment === "ONLINE" ? null : payment,
        acceptanceMethod: method,
        acceptanceNote: methodNote,
        internalNote: note,
        accepted: true,
        sendMail,
        assignments: chosen,
      },
    });
    if (result) {
      setDone(result.id);
      go(5);
    }
  };
  const renew = async () => {
    const result = await price(true);
    if (!result) return;
    setQuote(result);
    setAccepted(false);
  };
  const expired = api.error?.code === "QUOTE_EXPIRED" || api.error?.code === "QUOTE_USED";
  const shown = api.error?.issues ?? issues;
  const summary = (
    <dl>
      {customer && <DetailRow label={t("requests.customer")}>{customer.name}</DetailRow>}
      {rides.map((ride, index) => {
        const ends = [ride.points[0]!.place, ride.points.at(-1)!.place];
        return (
          ends[0] &&
          ends[1] && (
            <div key={ride.key}>
              <DetailRow label={t("ride.ride")}>
                <RouteLabel from={ends[0].label} to={ends[1].label} />
              </DetailRow>
              {ride.date && ride.time && (
                <DetailRow label={t(ride.arrival ? "dateTime.arrivalTime" : "ride.pickup")}>
                  {format.dateNumeric(ride.date)} · {ride.time}
                </DetailRow>
              )}
              {step > 2 && plan?.rides[index] && (
                <DetailRow label={t("plan.carAndDriver")}>
                  {plan.rides[index].vehicle}, {plan.rides[index].driver}
                </DetailRow>
              )}
            </div>
          )
        );
      })}
      {step > 3 && quote && (
        <DetailRow label={t("price.total")} strong>
          {format.money(quote.totalCents)}
        </DetailRow>
      )}
      {done && payment && <DetailRow label={t("forms.payment")}>{t(payment === "ONLINE" ? "forms.payOnline" : payment === "CASH" ? "forms.payCash" : "forms.payCard")}</DetailRow>}
    </dl>
  );

  if (done) {
    return (
      <div className="grid gap-5">
        <h2 ref={top} tabIndex={-1} className="sr-only">
          {t("manual.done")}
        </h2>
        <Alert tone="success" live title={t("manual.done")}>
          {t("manual.doneText")}
        </Alert>
        <Card className="grid gap-4">
          <h2 className="text-section">{t("manual.summary")}</h2>
          {summary}
          <div className="grid gap-3 md:flex">
            <ButtonLink href={`/admin/requests/${done}`}>{t("manual.viewRide")}</ButtonLink>
            <Button variant="secondary" onClick={() => window.location.reload()}>
              {t("manual.another")}
            </Button>
          </div>
        </Card>
      </div>
    );
  }
  return (
    <>
      <Steps step={step} labels={stepKeys.map((key) => t(`manual.steps.${key}`))} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <form
          noValidate
          className="grid min-w-0 gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void next();
          }}
        >
          <h2 ref={top} tabIndex={-1} className="text-section outline-none">
            {t(`manual.heads.${stepKeys[step - 1]!}`)}
          </h2>
          {api.error?.conflicts ? <ConflictAlert conflicts={api.error.conflicts} live /> : api.message && !api.error?.issues && <Alert tone="danger" live title={api.message} />}
          {step === 1 && (
            <Card className="grid gap-4">
              {fresh ? (
                <>
                  <TextField label={t("forms.name")} maxLength={120} value={fresh.name} error={(asked && problems!.name) || undefined} onChange={(event) => setFresh({ ...fresh, name: event.target.value })} />
                  <TextField type="tel" label={t("forms.phone")} value={fresh.phone} error={(asked && problems!.phone) || undefined} onChange={(event) => setFresh({ ...fresh, phone: event.target.value })} />
                  <TextField type="email" label={t("forms.email")} hint={t("manual.emailHint")} value={fresh.email} error={(asked && problems!.email) || undefined} onChange={(event) => setFresh({ ...fresh, email: event.target.value })} />
                  <Select label={t("customers.language")} value={fresh.locale} onChange={(value) => setFresh({ ...fresh, locale: value })} options={locales.map((value) => ({ value: value.toUpperCase() as Customer["locale"], label: localeNames[value] }))} />
                  <Button variant="quiet" className="justify-self-start" onClick={() => setFresh(undefined)}>
                    {t("manual.searchInstead")}
                  </Button>
                </>
              ) : (
                <CustomerPicker
                  chosen={customer}
                  error={asked && !customer ? t("manual.pickError") : undefined}
                  onChoose={setCustomer}
                  onNew={(query) => {
                    setAsked(false);
                    setCustomer(undefined);
                    setFresh({ id: null, name: /[\d@]/.test(query) ? "" : query, phone: /^[\d+]/.test(query) ? query : "", email: query.includes("@") ? query : "", locale: "NL" });
                  }}
                />
              )}
            </Card>
          )}
          {step === 2 && (
            <>
              {shown.length > 0 && <Alert tone="danger" live title={t("trip.check", { count: shown.length })} />}
              {rides.map((ride, index) => (
                <Card key={ride.key} className="grid gap-4">
                  <div className="flex min-h-12 items-center justify-between">
                    <h3 className="text-section">{t("manual.ride", { number: index + 1 })}</h3>
                    {index > 0 && <IconButton icon={Trash2} label={t("trip.removeRide", { name: t("manual.ride", { number: index + 1 }) })} onClick={() => setRides(rides.filter((_, at) => at !== index))} />}
                  </div>
                  <RideFields ride={ride} onChange={(value) => setRide(index, value)} limits={limits} popular={popular} issueOf={(field) => (field === "passengers" && ride.passengers > limits.capacity ? { ride: index, field, problem: "CAPACITY" } : shown.find((item) => item.ride === index && item.field === field))} text={text} />
                </Card>
              ))}
              {rides.length < MAX_RIDES && (
                <div className="grid gap-3 md:flex md:flex-wrap">
                  {rides.at(-1)!.kind !== "RETURN" && (
                    <Button variant="secondary" onClick={() => setRides([...rides, returnOf(rides.at(-1)!)])}>
                      {t("trip.addReturn")}
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => setRides([...rides, newRide("EXTRA", undefined, rides[0]!.passengers)])}>
                    {t("trip.addRide")}
                  </Button>
                  <Button variant="secondary" onClick={() => setRides([...rides, repeatOf(rides.at(-1)!)])}>
                    {t("trip.repeat")}
                  </Button>
                </div>
              )}
              <Card>
                <TextArea label={t("manual.note")} hint={t("manual.noteHint")} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
              </Card>
            </>
          )}
          {step === 3 &&
            plan?.rides.map((ride, index) => (
              <Card key={index} className="grid gap-4">
                {rides.length > 1 && <h3 className="font-semibold">{title(index)}</h3>}
                <AssignmentFields
                  resources={plan.resources}
                  planning={ride}
                  value={chosen[index]!}
                  onChange={(value) => {
                    const list = chosen.map((item, at) => (at === index ? value : item));
                    setChosen(list);
                    void assess(quote!.quoteId, list);
                  }}
                />
                {ride.conflicts.length > 0 ? (
                  <ConflictAlert conflicts={ride.conflicts} live />
                ) : (
                  <Alert tone="success" title={t("plan.allFree", { names: `${ride.vehicle} + ${ride.driver}` })}>
                    {t("plan.enoughTime")}
                  </Alert>
                )}
                <PlanningRows planning={ride} />
              </Card>
            ))}
          {step === 4 &&
            quote?.rides.map((ride, index) => (
              <Card key={index} className="grid gap-4">
                {rides.length > 1 && <h3 className="font-semibold">{title(index)}</h3>}
                <dl>
                  <DetailRow label={t("requests.distance")}>
                    {t("common.km", { value: format.number(ride.metres / 1000, 1) })}, {t("common.minutes", { value: Math.round(ride.seconds / 60) })}
                  </DetailRow>
                  <DetailRow label={t("requests.standardPrice")}>{format.money(standard(index))}</DetailRow>
                </dl>
                <TextField
                  label={t("ride.fare")}
                  prefix="€"
                  inputMode="decimal"
                  hint={t("proposal.priceHint")}
                  value={prices[index]?.text ?? moneyInput(standard(index), locale)}
                  error={wrongPrice(index) ? t("proposal.priceError") : undefined}
                  onChange={(event) => setPrices(prices.map((item, at) => (at === index ? { ...item, text: event.target.value } : item)))}
                />
                {special(index) && (
                  <TextField label={t("requests.priceReason")} maxLength={300} value={prices[index]!.reason} error={asked && !special(index)!.reason ? t("errors.fields.reason") : undefined} onChange={(event) => setPrices(prices.map((item, at) => (at === index ? { ...item, reason: event.target.value } : item)))} />
                )}
                {plan?.rides[index] && !special(index) && (
                  <div className="border-t border-hairline pt-4">
                    <h3 className="mb-2 font-semibold">{t("plan.internalCosts")}</h3>
                    <CostRows planning={plan.rides[index]} />
                  </div>
                )}
              </Card>
            ))}
          {step === 5 && quote && (
            <Card className="grid gap-5">
              <div>
                <h3 className="mb-2 font-semibold">{t("manual.readAloud")}</h3>
                {quote.rides.map((ride, index) => (
                  <dl key={index} className={quote.rides.length > 1 ? "border-b border-hairline pb-2" : undefined}>
                    <DetailRow label={t("ride.pickup")}>{format.dateTime(ride.pickupAt)}</DetailRow>
                    <DetailRow label={t("ride.fare")} strong>
                      {format.money(ride.grossCents)}
                    </DetailRow>
                    <DetailRow label={t("booking.freeUntil")}>{ride.limitCents ? format.dateTimeNumeric(ride.freeUntil) : t("price.cancellationFree")}</DetailRow>
                    {ride.limitCents > 0 && <DetailRow label={t("booking.limit")}>{format.money(ride.limitCents)}</DetailRow>}
                  </dl>
                ))}
              </div>
              <RadioCards
                legend={t("forms.payment")}
                value={payment}
                onChange={setPayment}
                error={asked && !payment ? t("forms.paymentError") : undefined}
                options={[
                  { value: "ONLINE", label: t("forms.payOnline"), hint: t("forms.payOnlineHint") },
                  { value: "CASH", label: t("forms.payCash") },
                  { value: "PIN", label: t("forms.payCard") },
                ]}
              />
              <Select label={t("manual.method")} value={method} onChange={setMethod} options={(["PHONE", "EMAIL", "IN_PERSON"] as const).map((value) => ({ value, label: t(`manual.methods.${value}`) }))} />
              <TextField label={t("manual.methodNote")} hint={t("common.optional")} maxLength={600} value={methodNote} onChange={(event) => setMethodNote(event.target.value)} />
              <Checkbox label={t("manual.accepted")} checked={accepted} onChange={(event) => setAccepted(event.target.checked)} error={asked && !accepted ? t("manual.acceptedError") : undefined} />
              <Checkbox label={t("manual.sendMail")} checked={sendMail || payment === "ONLINE"} disabled={payment === "ONLINE"} onChange={(event) => setSendMail(event.target.checked)} />
            </Card>
          )}
          <div className="flex flex-col gap-3 md:flex-row">
            {expired ? (
              <Button loading={api.pending} onClick={() => void renew()}>
                {t("booking.renew")}
              </Button>
            ) : (
              <Button type="submit" variant="accent" loading={api.pending} disabled={step === 3 && plan?.rides.some((ride) => ride.conflicts.length > 0)}>
                {t(`manual.next.${stepKeys[step - 1]!}`)}
              </Button>
            )}
            {step > 1 && (
              <Button variant="secondary" disabled={api.pending} onClick={() => go(step - 1)}>
                {t("common.back")}
              </Button>
            )}
          </div>
        </form>
        <Card>
          <h2 className="mb-2 text-section">{t("manual.newRide")}</h2>
          {summary}
          <p className="mt-2 text-label font-semibold text-muted">{t("manual.notConfirmed")}</p>
        </Card>
      </div>
    </>
  );
}

function CustomerPicker({ chosen, error, onChoose, onNew }: { chosen?: Customer; error?: string; onChoose: (customer: Customer) => void; onNew: (query: string) => void }) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<CustomerRow[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (query.trim().length < 2) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/v1/admin/customers?${new URLSearchParams({ q: query.trim() })}`, { signal: stop.signal });
        if (!response.ok) throw new Error(String(response.status));
        setRows(((await response.json()) as { rows: CustomerRow[] }).rows);
        setFailed(false);
      } catch {
        if (!stop.signal.aborted) setFailed(true);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [query]);
  const list = query.trim().length < 2 ? (chosen?.id ? [{ ...chosen, id: chosen.id, rides: undefined }] : []) : rows;
  return (
    <>
      <TextField type="search" label={t("manual.find")} placeholder={t("customers.search")} value={query} error={error} maxLength={100} onChange={(event) => setQuery(event.target.value)} />
      {failed && <Alert tone="danger" live title={t("errors.OFFLINE")} />}
      {list && (
        <ul aria-live="polite" className="grid">
          {list.map((row) => (
            <li key={row.id} className="flex items-center gap-3 border-b border-hairline py-3">
              <UserRound aria-hidden className="size-5 shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold wrap-anywhere">{row.name}</span>
                <span className="block text-label text-muted">
                  {row.phone}
                  {row.rides !== undefined && `, ${t("requests.rides", { count: row.rides })}`}
                </span>
              </span>
              <Button variant={chosen?.id === row.id ? "primary" : "secondary"} aria-pressed={chosen?.id === row.id} onClick={() => onChoose({ id: row.id, name: row.name, email: row.email, phone: row.phone, locale: row.locale })}>
                {t(chosen?.id === row.id ? "manual.chosen" : "manual.choose")}
                <span className="sr-only">: {row.name}</span>
              </Button>
            </li>
          ))}
          {list.length === 0 && query.trim().length >= 2 && <li className="text-muted">{t("manual.unknown")}</li>}
        </ul>
      )}
      <Button variant="secondary" className="justify-self-start" onClick={() => onNew(query.trim())}>
        {t("manual.createCustomer")}
      </Button>
    </>
  );
}
