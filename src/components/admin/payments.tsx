"use client";

import { Banknote, CheckCheck, ChevronLeft, ChevronRight, CreditCard, ExternalLink, FileText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { RouteLabel } from "@/components/patterns/ride";
import { PaymentStatus, RideStatus } from "@/components/ui/badge";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { Checkbox, RadioCards } from "@/components/ui/choice";
import { DataTable, FilterChip } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { TextArea, TextField } from "@/components/ui/field";
import { Card, DetailRow } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { addDays } from "@/domain/local-time";
import { moneyInput, parseMoney } from "@/i18n/format";
import { useFormat } from "@/i18n/use-format";
import type { BookingFinance, DayOverview, DocumentDetail, DocumentRow, PaymentRow, ReviewRow } from "@/server/finance";
import { rideStatusKey } from "./planning";
import { OpenLink, RecordCard, TableFrame } from "./record-card";
import { Nothing } from "./requests";
import { PageFooter, SearchField, useQuery } from "./search-field";
import { useSubmit } from "./use-submit";

const PAYMENTS = "/admin/payments";
const INVOICES = "/admin/invoices";

function usePaymentMethod() {
  const t = useTranslations();
  return (row: { choice: "ONLINE" | "IN_VEHICLE"; inVehicleMethod: "CASH" | "PIN" | null }) =>
    row.choice === "ONLINE" ? t("finance.methods.ONLINE") : row.inVehicleMethod ? `${t("finance.inTaxi")}, ${t(`finance.methods.${row.inVehicleMethod === "PIN" ? "POS" : "CASH"}`).toLowerCase()}` : t("finance.inTaxi");
}

interface PaymentListProps {
  rows: PaymentRow[];
  total: number;
  page: number;
  size: number;
  counts: Record<"open" | "review" | "paid", number>;
}

export function PaymentList({ rows, total, page, size, counts }: PaymentListProps) {
  const t = useTranslations();
  const format = useFormat();
  const { get, set } = useQuery();
  const method = usePaymentMethod();
  const chosen = get("state");
  const action = (row: PaymentRow, block?: boolean) =>
    row.choice === "IN_VEHICLE" && row.state === "inVehicle" ? (
      <ButtonLink href={`${PAYMENTS}/${row.id}/record`} block={block}>
        {t("finance.recordShort")}
        <span className="sr-only">: {row.ref}</span>
      </ButtonLink>
    ) : (
      <ButtonLink href={`${PAYMENTS}/${row.id}`} variant="secondary" block={block}>
        {t("requests.view")}
        <span className="sr-only">: {row.ref}</span>
      </ButtonLink>
    );
  return (
    <>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <SearchField placeholder={t("finance.search")} />
        <div className="flex flex-wrap gap-2">
          {(["open", "review", "paid"] as const).map((state) => (
            <FilterChip key={state} selected={chosen === state} onToggle={() => set({ state: chosen === state ? "" : state, page: "" })}>
              {t(`finance.states.${state}`)} ({counts[state]})
            </FilterChip>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <Nothing />
      ) : (
        <>
          <TableFrame>
            <DataTable
              caption={t("admin.payments")}
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "ref", header: t("ride.reference"), cell: (row) => <span className="font-semibold">{row.ref}</span> },
                { key: "customer", header: t("finance.customer"), cell: (row) => row.customer },
                { key: "method", header: t("finance.method"), cell: method },
                { key: "amount", header: t("ride.amount"), cell: (row) => format.money(row.totalCents) },
                { key: "status", header: t("ride.statusLabel"), cell: (row) => <PaymentStatus status={row.state} /> },
                { key: "action", header: t("common.action"), cell: (row) => action(row) },
              ]}
              card={(row) => (
                <RecordCard
                  title={row.ref}
                  rows={[
                    [t("finance.customer"), row.customer],
                    [t("finance.method"), method(row)],
                    [t("ride.amount"), format.money(row.totalCents)],
                    [t("ride.statusLabel"), <PaymentStatus key="status" status={row.state} />],
                  ]}
                >
                  {action(row, true)}
                </RecordCard>
              )}
            />
          </TableFrame>
          <PageFooter page={page} pages={Math.ceil(total / size)} total={total} size={size} />
        </>
      )}
    </>
  );
}

export function PaymentDetail({ finance }: { finance: BookingFinance }) {
  const t = useTranslations();
  const format = useFormat();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  const method = usePaymentMethod();
  const payable = finance.openCents > 0;
  const entries = [
    ...finance.settlements.map((item) => ({
      id: item.id,
      at: item.receivedAt,
      title: t("finance.receivedBy", { amount: format.money(item.amountCents), method: t(`finance.methods.${item.method}`) }),
      text: [item.recordedBy ? t("finance.by", { name: item.recordedBy }) : t("finance.byProvider"), item.terminalRef && t("finance.terminal", { number: item.terminalRef })].filter(Boolean).join(" · "),
    })),
    ...finance.attempts.map((item) => ({ id: item.id, at: item.createdAt, title: `${t(`finance.attempt.${item.status}`)} · ${format.money(item.amountCents)}`, text: item.providerId ? `${t("finance.providerId")}: ${item.providerId}` : "" })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="grid min-w-0 gap-5">
        {finance.reviews
          .filter((item) => item.open)
          .map((item) => (
            <Alert key={item.id} tone="warning" title={t(`finance.review.${item.kind}`)}>
              <Link href={`${PAYMENTS}/reviews/${item.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline">
                {t("finance.reviewTitle")}
              </Link>
            </Alert>
          ))}
        <Card className="grid gap-4">
          <h2 className="text-section">{t("finance.payment")}</h2>
          <div>
            <PaymentStatus status={finance.state} />
          </div>
          <dl>
            <DetailRow label={t("price.total")} strong>
              {format.money(finance.totalCents)}
            </DetailRow>
            <DetailRow label={t("finance.paidTotal")}>{format.money(finance.paidCents)}</DetailRow>
            <DetailRow label={t("finance.due")}>{format.money(finance.openCents)}</DetailRow>
            <DetailRow label={t("finance.method")}>{method(finance)}</DetailRow>
          </dl>
          {message && <Alert tone="danger" live title={message} />}
          {payable && (
            <div className="grid gap-2 md:flex md:flex-wrap">
              <ButtonLink href={`${PAYMENTS}/${finance.id}/record`} variant={finance.choice === "ONLINE" ? "secondary" : "accent"}>
                {t("finance.record")}
              </ButtonLink>
              {finance.choice === "ONLINE" && (
                <Button
                  variant="secondary"
                  loading={pending}
                  onClick={async () => {
                    if (await submit({ method: "POST", path: `/admin/bookings/${finance.id}/payment-link` })) toast({ message: t("finance.linkSent") });
                    router.refresh();
                  }}
                >
                  {t("finance.sendLink")}
                </Button>
              )}
            </div>
          )}
        </Card>
        <Card className="grid gap-3">
          <h2 className="text-section">{t("finance.history")}</h2>
          {entries.length === 0 && <p className="text-muted">{t("finance.noHistory")}</p>}
          <ol className="grid gap-3">
            {entries.map((item) => (
              <li key={item.id}>
                <span className="block font-semibold">{item.title}</span>
                {item.text && <span className="block text-label wrap-anywhere text-muted">{item.text}</span>}
                <span className="block text-label text-muted">{format.dateTimeNumeric(item.at)}</span>
              </li>
            ))}
          </ol>
          {finance.reviews
            .filter((item) => !item.open)
            .map((item) => (
              <p key={item.id} className="text-label wrap-anywhere text-muted">
                {t("finance.resolvedBy", { name: item.resolvedBy ?? "–", text: item.resolution ?? "" })}
              </p>
            ))}
        </Card>
      </div>
      <div className="grid min-w-0 gap-5">
        <Card className="grid gap-3">
          <h2 className="text-section">{t("finance.documents")}</h2>
          {finance.documents.length === 0 && <p className="text-muted">{t("finance.noDocuments")}</p>}
          <ul className="grid gap-3">
            {finance.documents.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  <span className="block font-semibold">
                    {t(`finance.invoices.types.${item.type}`)} {item.number}
                  </span>
                  <span className="numeric block text-label text-muted">{format.money(item.totalCents)}</span>
                </span>
                <OpenLink href={`${INVOICES}/${item.id}`} name={item.number} />
              </li>
            ))}
          </ul>
        </Card>
        <Card className="grid gap-4">
          <h2 className="text-section">{t(finance.rides.length > 1 ? "booking.yourRidesAdmin" : "ride.ride")}</h2>
          {finance.rides.map((ride) => (
            <div key={ride.id} className="grid gap-1 border-b border-hairline pb-3 last:border-b-0 last:pb-0">
              <p className="font-semibold">
                <RouteLabel from={ride.from} to={ride.to} />
              </p>
              <p className="text-muted">{format.dateTime(ride.pickupAt)}</p>
              <p>
                <RideStatus status={rideStatusKey[ride.status]} />
              </p>
              <dl>
                <DetailRow label={t("ride.fare")}>{format.money(ride.grossCents)}</DetailRow>
                <DetailRow label={t("finance.due")}>{format.money(ride.openCents)}</DetailRow>
              </dl>
            </div>
          ))}
          <dl>
            <DetailRow label={t("finance.customer")}>{finance.customer.name}</DetailRow>
            <DetailRow label={t("forms.phone")}>{finance.customer.phone}</DetailRow>
          </dl>
          <ButtonLink href={`/admin/requests/${finance.id}`} variant="secondary">
            {t("finance.openRide")}
          </ButtonLink>
        </Card>
      </div>
    </div>
  );
}

/** AC-14: yalnız gerçekleşen tahsilat yazılır; başarısız kart ödemesi kaydedilmez. */
export function RecordPayment({ finance }: { finance: BookingFinance }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const router = useRouter();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const due = finance.rides.filter((ride) => ride.openCents > 0);
  const [rideId, setRideId] = useState(due[0]?.id);
  const ride = due.find((item) => item.id === rideId) ?? due[0];
  const [method, setMethod] = useState<"CASH" | "POS">(finance.inVehicleMethod === "PIN" ? "POS" : "CASH");
  const [amount, setAmount] = useState(() => moneyInput(ride?.openCents ?? 0, locale));
  const [terminalRef, setTerminalRef] = useState("");
  const [received, setReceived] = useState(false);
  const [checked, setChecked] = useState(false);
  const [done, setDone] = useState<number>();
  const back = (
    <ButtonLink href={PAYMENTS} variant="secondary">
      {t("finance.take.back")}
    </ButtonLink>
  );
  if (done !== undefined) {
    return (
      <div className="grid max-w-xl gap-5">
        <Alert tone="success" live title={t("finance.take.doneTitle", { amount: format.money(done) })}>
          {t("finance.take.doneText", { email: finance.customer.email })}
        </Alert>
        <div className="grid gap-3 md:flex">
          <ButtonLink href={`${PAYMENTS}/${finance.id}`}>{t("finance.openPayment")}</ButtonLink>
          {back}
        </div>
      </div>
    );
  }
  if (!ride || error?.code === "ALREADY_PAID") {
    return (
      <div className="grid max-w-xl gap-5">
        <Alert tone="success" title={t("finance.take.paidTitle")}>
          {t("finance.take.paidText")}
        </Alert>
        <div>{back}</div>
      </div>
    );
  }
  const cents = parseMoney(amount, locale);
  const invalid = { amount: !cents || cents < 1, terminal: method === "POS" && !terminalRef.trim(), received: !received };
  const save = async () => {
    setChecked(true);
    if (Object.values(invalid).some(Boolean)) return;
    const result = await submit({ method: "POST", path: `/admin/rides/${ride.id}/settle`, body: { method, amountCents: cents, terminalRef: method === "POS" ? terminalRef : null, received } });
    if (!result) return router.refresh();
    setDone(cents);
  };
  return (
    <form
      noValidate
      className="grid max-w-xl gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {message && !error?.field && <Alert tone="danger" live title={message} />}
      {due.length > 1 && (
        <RadioCards
          legend={t("finance.take.which")}
          value={ride.id}
          onChange={(id) => {
            setRideId(id);
            setAmount(moneyInput(due.find((item) => item.id === id)!.openCents, locale));
          }}
          options={due.map((item) => ({ value: item.id, label: format.dateTime(item.pickupAt), hint: `${item.from} → ${item.to} · ${format.money(item.openCents)}` }))}
        />
      )}
      <Card>
        <p className="text-muted">{t("finance.take.due")}</p>
        <p className="numeric text-heading">{format.money(ride.openCents)}</p>
        <p className="text-label text-muted">
          {finance.customer.name} · {ride.from} → {ride.to}
        </p>
      </Card>
      <RadioCards
        legend={t("finance.take.how")}
        value={method}
        onChange={(value) => {
          setMethod(value);
          setReceived(false);
        }}
        className="grid gap-3 md:grid-cols-2"
        options={[
          { value: "CASH", label: <MethodLabel icon={Banknote} text={t("finance.methods.CASH")} />, hint: t("finance.take.cashHint") },
          { value: "POS", label: <MethodLabel icon={CreditCard} text={t("finance.methods.POS")} />, hint: t("finance.take.posHint") },
        ]}
      />
      <TextField
        label={t("finance.take.amount")}
        prefix="€"
        inputMode="decimal"
        maxLength={12}
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        hint={cents && cents < ride.openCents ? t("finance.take.less") : undefined}
        error={fieldError("amountCents") ?? (checked && invalid.amount ? t("errors.fields.amountCents") : undefined)}
      />
      {method === "POS" && (
        <TextField
          label={t("finance.take.terminal")}
          hint={t("finance.take.terminalHint")}
          maxLength={40}
          autoComplete="off"
          value={terminalRef}
          onChange={(event) => setTerminalRef(event.target.value)}
          error={fieldError("terminalRef") ?? (checked && invalid.terminal ? t("errors.fields.terminalRef") : undefined)}
        />
      )}
      <Checkbox label={t(method === "CASH" ? "finance.take.cashDone" : "finance.take.posDone")} checked={received} onChange={(event) => setReceived(event.target.checked)} error={checked && invalid.received ? t("errors.fields.received") : undefined} />
      {method === "POS" && (
        <Alert title={t("finance.take.failed")}>{t("finance.take.failedText")}</Alert>
      )}
      <div>
        <Button type="submit" variant="accent" loading={pending}>
          {t("finance.take.submit")}
        </Button>
      </div>
    </form>
  );
}

function MethodLabel({ icon: Icon, text }: { icon: typeof Banknote; text: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Icon aria-hidden className="size-5 text-primary" />
      {text}
    </span>
  );
}

export function ReviewPayment({ review }: { review: ReviewRow }) {
  const t = useTranslations();
  const format = useFormat();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, fieldError } = useSubmit();
  const [text, setText] = useState("");
  return (
    <div className="grid max-w-xl gap-5">
      <Alert tone={review.open ? "warning" : "success"} title={review.open ? t(`finance.review.${review.kind}`) : t("finance.resolved")}>
        {review.open ? t("finance.reviewText") : t("finance.resolvedBy", { name: review.resolvedBy ?? "–", text: review.resolution ?? "" })}
      </Alert>
      <Card className="grid gap-3">
        <h2 className="text-section">{t("finance.whatsWrong")}</h2>
        <dl>
          <DetailRow label={t("ride.reference")}>{review.booking?.ref ?? "–"}</DetailRow>
          {review.booking && <DetailRow label={t("finance.customer")}>{review.booking.customer}</DetailRow>}
          <DetailRow label={t("finance.expected")}>{review.expectedCents === null ? "–" : format.money(review.expectedCents)}</DetailRow>
          <DetailRow label={t("finance.received")} strong>
            {review.receivedCents === null ? "–" : review.currency === "EUR" ? format.money(review.receivedCents) : `${format.number(review.receivedCents / 100, 2)} ${review.currency}`}
          </DetailRow>
          <DetailRow label={t("finance.receivedOn")}>{format.dateTimeNumeric(review.createdAt)}</DetailRow>
          {review.providerId && (
            <DetailRow label={t("finance.providerId")}>
              <span className="wrap-anywhere">{review.providerId}</span>
            </DetailRow>
          )}
        </dl>
      </Card>
      {review.open && (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await submit({ method: "POST", path: `/admin/payment-reviews/${review.id}`, body: { resolution: text } })) toast({ message: t("finance.resolved") });
            router.refresh();
          }}
        >
          {message && !fieldError("resolution") && <Alert tone="danger" live title={message} />}
          <TextArea label={t("finance.resolution")} hint={t("finance.resolutionHint")} maxLength={600} value={text} onChange={(event) => setText(event.target.value)} error={fieldError("resolution")} />
          <div>
            <Button type="submit" loading={pending}>
              {t("finance.resolve")}
            </Button>
          </div>
        </form>
      )}
      {review.booking && (
        <div>
          <ButtonLink href={`${PAYMENTS}/${review.booking.id}`} variant="secondary">
            {t("finance.openPayment")}
          </ButtonLink>
        </div>
      )}
    </div>
  );
}

export function DayClosing({ day, today }: { day: DayOverview; today: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const router = useRouter();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const [counted, setCounted] = useState("");
  const [explanation, setExplanation] = useState("");
  const [checked, setChecked] = useState(false);
  const cents = counted.trim() ? parseMoney(counted, locale) : undefined;
  const valid = cents !== undefined && cents >= 0;
  const difference = valid ? cents - day.cashCents : 0;
  const count = (method: string) => day.rows.filter((row) => row.method === method).length;
  const tiles = [
    { key: "CASH", name: t("finance.methods.CASH"), cents: day.cashCents, count: count("CASH") },
    { key: "POS", name: t("finance.methods.POS"), cents: day.posCents, count: count("POS") },
    { key: "ONLINE", name: t("finance.methods.ONLINE"), cents: day.online.cents, count: day.online.count },
    { key: "total", name: t("finance.day.total"), cents: day.cashCents + day.posCents + day.online.cents, count: day.rows.length + day.online.count },
  ];
  const { closing } = day;
  const arrow = "inline-flex size-12 items-center justify-center rounded-field border border-outline bg-surface hover:bg-subtle";
  return (
    <div className="grid gap-5">
      <nav aria-label={t("finance.day.date")} className="flex items-center gap-3">
        <Link className={arrow} href={`${PAYMENTS}/day?date=${addDays(day.date, -1)}`} aria-label={t("finance.day.previous")}>
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
        <p className="font-semibold">{format.dateFull(day.date)}</p>
        {day.date < today && (
          <Link className={arrow} href={`${PAYMENTS}/day?date=${addDays(day.date, 1)}`} aria-label={t("finance.day.next")}>
            <ChevronRight aria-hidden className="size-5" />
          </Link>
        )}
      </nav>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile) => (
          <li key={tile.key} className="rounded-card border border-hairline bg-surface p-4 md:p-5">
            <p className="text-muted">{tile.name}</p>
            <p className="numeric text-section md:text-heading">{format.money(tile.cents)}</p>
            <p className="text-label text-muted">{t("finance.day.count", { count: tile.count })}</p>
          </li>
        ))}
      </ul>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {closing ? (
          <div className="grid gap-5">
            <Alert tone="success" title={t("finance.day.closed")}>
              {t("finance.day.closedBy", { name: closing.closedBy, when: format.dateTimeNumeric(closing.closedAt) })}
            </Alert>
            <Card>
              <dl>
                <DetailRow label={t("finance.day.expected")}>{format.money(closing.expectedCents)}</DetailRow>
                <DetailRow label={t("finance.day.counted")}>{format.money(closing.countedCents)}</DetailRow>
                <DetailRow label={t("finance.day.difference")} strong>
                  {format.money(closing.differenceCents)}
                </DetailRow>
              </dl>
              {closing.explanation && <p className="mt-2 wrap-anywhere text-muted">{closing.explanation}</p>}
            </Card>
          </div>
        ) : (
          <Card>
            <form
              noValidate
              className="grid gap-4"
              onSubmit={async (event) => {
                event.preventDefault();
                setChecked(true);
                if (!valid || (difference !== 0 && !explanation.trim())) return;
                await submit({ method: "POST", path: "/admin/day-closings", body: { date: day.date, countedCents: cents, expectedCents: day.cashCents, explanation: difference === 0 ? null : explanation } });
                router.refresh();
              }}
            >
              <h2 className="text-section">{t("finance.day.countTitle")}</h2>
              {message && !error?.field && <Alert tone="danger" live title={message} />}
              <dl>
                <DetailRow label={t("finance.day.expected")}>{format.money(day.cashCents)}</DetailRow>
              </dl>
              <TextField label={t("finance.day.counted")} prefix="€" inputMode="decimal" maxLength={12} value={counted} onChange={(event) => setCounted(event.target.value)} error={fieldError("countedCents") ?? (checked && !valid ? t("errors.fields.countedCents") : undefined)} />
              <dl aria-live="polite">
                <DetailRow label={t("finance.day.difference")} strong>
                  {valid ? format.money(difference) : "–"}
                </DetailRow>
              </dl>
              {difference !== 0 && <TextArea label={t("finance.day.explanation")} maxLength={600} value={explanation} onChange={(event) => setExplanation(event.target.value)} error={fieldError("explanation") ?? (checked && !explanation.trim() ? t("errors.fields.explanation") : undefined)} />}
              <Button type="submit" loading={pending}>
                {t("finance.day.close")}
              </Button>
              <p className="text-label text-muted">{t("finance.day.carry")}</p>
            </form>
          </Card>
        )}
        <Card className="grid gap-3">
          <h2 className="text-section">{t("finance.day.list")}</h2>
          {day.rows.length === 0 && <p className="text-muted">{t("finance.day.none")}</p>}
          <ul className="grid gap-2">
            {day.rows.map((row) => (
              <li key={row.id}>
                <Link href={`${PAYMENTS}/${row.bookingId}`} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 rounded-field px-2 hover:bg-subtle">
                  <span>
                    <span className="font-semibold">{row.ref}</span> · {t(`finance.methods.${row.method}`)}
                    <span className="block text-label text-muted">
                      {format.dateTimeCompact(row.receivedAt)}
                      {row.recordedBy && ` · ${row.recordedBy}`}
                    </span>
                  </span>
                  <span className="numeric font-semibold">{format.money(row.amountCents)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

export function InvoiceList({ rows, total, page, size }: { rows: DocumentRow[]; total: number; page: number; size: number }) {
  const t = useTranslations();
  const format = useFormat();
  const { get, set } = useQuery();
  const chosen = get("type");
  const kind = (row: DocumentRow) => t(`finance.invoices.types.${row.type}`);
  return (
    <>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <SearchField placeholder={t("finance.search")} />
        <div className="flex flex-wrap gap-2">
          {(["INVOICE", "RIDE_RECEIPT", "CREDIT_NOTE"] as const).map((type) => (
            <FilterChip key={type} selected={chosen === type} onToggle={() => set({ type: chosen === type ? "" : type, page: "" })}>
              {t(`finance.invoices.filter.${type}`)}
            </FilterChip>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <Nothing />
      ) : (
        <>
          <TableFrame>
            <DataTable
              caption={t("admin.invoices")}
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "number", header: t("finance.invoices.number"), cell: (row) => <span className="font-semibold">{row.number}</span> },
                { key: "kind", header: t("finance.invoices.kind"), cell: kind },
                { key: "customer", header: t("finance.customer"), cell: (row) => row.customer },
                { key: "date", header: t("finance.invoices.date"), cell: (row) => format.dateTimeNumeric(row.issuedAt) },
                { key: "amount", header: t("ride.amount"), cell: (row) => format.money(row.totalCents) },
                { key: "action", header: t("common.action"), cell: (row) => <OpenLink href={`${INVOICES}/${row.id}`} name={row.number} /> },
              ]}
              card={(row) => (
                <RecordCard
                  title={row.number}
                  rows={[
                    [t("finance.invoices.kind"), kind(row)],
                    [t("finance.customer"), row.customer],
                    [t("finance.invoices.date"), format.dateTimeNumeric(row.issuedAt)],
                    [t("ride.amount"), format.money(row.totalCents)],
                  ]}
                >
                  <OpenLink href={`${INVOICES}/${row.id}`} name={row.number} block />
                </RecordCard>
              )}
            />
          </TableFrame>
          <PageFooter page={page} pages={Math.ceil(total / size)} total={total} size={size} />
        </>
      )}
    </>
  );
}

export function InvoiceDetail({ document: item }: { document: DocumentDetail }) {
  const t = useTranslations();
  const format = useFormat();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card className="grid gap-5 md:p-7">
        <div className="flex items-start gap-3">
          <FileText aria-hidden className="mt-1 size-6 shrink-0 text-primary" />
          <div>
            <p className="font-semibold">EasyGo Vervoer</p>
            {(["address", "coc", "vat"] as const).map((key) => (
              <p key={key} className="text-label text-muted">
                {t(`pdf.company.${key}`)}: {t("pdf.company.soon")}
              </p>
            ))}
          </div>
        </div>
        <dl>
          <DetailRow label={t("finance.customer")}>{item.booking.customer}</DetailRow>
          <DetailRow label={t("finance.invoices.date")}>{format.dateTimeNumeric(item.issuedAt)}</DetailRow>
          <DetailRow label={t("ride.reference")}>{item.booking.ref}</DetailRow>
        </dl>
        {item.lines.map((line) => (
          <div key={line.id} className="flex flex-wrap justify-between gap-x-4 border-t border-hairline pt-4">
            <div className="min-w-0">
              <p className="font-semibold">
                {t("finance.invoices.ride")} <RouteLabel from={line.from} to={line.to} />
              </p>
              <p className="text-label text-muted">
                {format.dateTime(line.pickupAt)} · {t("common.km", { value: format.number(line.metres / 1000, 1) })}
              </p>
            </div>
            <p className="numeric ml-auto">{format.money(line.amountCents)}</p>
          </div>
        ))}
        <dl className="border-t border-hairline pt-3">
          <DetailRow label={t("pdf.net")}>{format.money(item.totalCents - item.vatCents)}</DetailRow>
          <DetailRow label={t("pdf.vat", { rate: format.number(item.vatBps / 100) })}>{format.money(item.vatCents)}</DetailRow>
          <DetailRow label={t("finance.invoices.gross")} total>
            {format.money(item.totalCents)}
          </DetailRow>
          {item.previous && (
            <DetailRow label={t("pdf.credit.original")}>
              <Link href={`${INVOICES}/${item.previous.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline">
                {item.previous.number}
              </Link>
            </DetailRow>
          )}
          {item.method && <DetailRow label={t("finance.invoices.paidWith")}>{t(`finance.methods.${item.method}`)}</DetailRow>}
        </dl>
        <p className="text-muted">{t(item.type === "RIDE_RECEIPT" ? "pdf.receipt.note" : item.type === "CREDIT_NOTE" ? "pdf.credit.note" : "pdf.invoice.note")}</p>
      </Card>
      <div className="grid min-w-0 gap-5">
        <Alert tone="warning" title={t("finance.invoices.companyMissing")} />
        <Card className="grid gap-3">
          <h2 className="text-section">{t("finance.invoices.actions")}</h2>
          {message && <Alert tone="danger" live title={message} />}
          {item.ready ? (
            <a href={`/api/v1/admin/documents/${item.id}`} target="_blank" rel="noreferrer" className={buttonClass()}>
              <ExternalLink aria-hidden className="size-5" />
              {t("finance.invoices.pdf")}
            </a>
          ) : (
            <p className="text-muted">{t("finance.invoices.preparing")}</p>
          )}
          <Button
            variant="secondary"
            loading={pending}
            onClick={async () => {
              if (await submit({ method: "POST", path: `/admin/documents/${item.id}/resend` })) toast({ message: t("finance.invoices.resent") });
              router.refresh();
            }}
          >
            {t("finance.invoices.resend")}
          </Button>
          <ButtonLink href={`${PAYMENTS}/${item.booking.id}`} variant="quiet">
            {t("finance.openPayment")}
          </ButtonLink>
        </Card>
        <Card className="grid gap-3">
          <h2 className="text-section">{t("finance.invoices.sent")}</h2>
          <ul className="grid gap-2">
            {item.mails.map((mail) => (
              <li key={mail.id}>
                <span className="block wrap-anywhere">{mail.target}</span>
                <span className="block text-label text-muted">{mail.sentAt ? format.dateTimeNumeric(mail.sentAt) : t(mail.failed ? "finance.invoices.notSent" : "finance.invoices.sending")}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

/** Yolculuğun başlaması ve bitmesi; ödeme ayrı kaydedilir. */
export function RideProgress({ ride, title }: { ride: { id: string; status: string; revision: number }; title?: string }) {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  const [asking, setAsking] = useState(false);
  const act = async (step: "start" | "complete") => {
    const done = await submit({ method: "POST", path: `/admin/rides/${ride.id}/${step}`, revision: ride.revision });
    setAsking(false);
    if (done) toast({ message: t(step === "start" ? "finance.progress.started" : "finance.progress.completed") });
    router.refresh();
  };
  return (
    <Card className="grid gap-3">
      <h2 className="text-section">
        {t("finance.progress.title")}
        {title && ` · ${title}`}
      </h2>
      {message && <Alert tone="danger" live title={message} />}
      {ride.status === "CONFIRMED" ? (
        <Button loading={pending} onClick={() => void act("start")}>
          {t("finance.progress.start")}
        </Button>
      ) : (
        <Button icon={CheckCheck} onClick={() => setAsking(true)}>
          {t("finance.progress.complete")}
        </Button>
      )}
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        busy={pending}
        title={t("finance.progress.completeTitle")}
        actions={
          <>
            <Button loading={pending} onClick={() => void act("complete")}>
              {t("finance.progress.complete")}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setAsking(false)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        {t("finance.progress.completeText")}
      </Dialog>
    </Card>
  );
}
