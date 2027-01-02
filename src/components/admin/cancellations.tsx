"use client";

import { ExternalLink, FileText, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { RouteLabel } from "@/components/patterns/ride";
import { RefundStatus, RideStatus } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Checkbox, RadioCards } from "@/components/ui/choice";
import { DataTable } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { TextArea, TextField } from "@/components/ui/field";
import { Card, DetailRow } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { decisionLimit } from "@/domain/cancellation";
import { resolveLocalTime, toLocal, today } from "@/domain/local-time";
import { moneyInput, parseMoney } from "@/i18n/format";
import { useFormat } from "@/i18n/use-format";
import type { CancellationDetail, CancellationRow, IncidentDetail, RefundRow, Reviewable } from "@/server/cancellations";
import { OpenLink, RecordCard, TableFrame } from "./record-card";
import { PageFooter } from "./search-field";
import { useSubmit } from "./use-submit";

const PAYMENTS = "/admin/payments";
const REVIEW = `${PAYMENTS}/cancellations`;

/** Kaybeden işlemden sonra kayıt yenilenir, ileti ekranda kalır. */
function useAction() {
  const router = useRouter();
  const toast = useToast();
  const api = useSubmit();
  return {
    ...api,
    async act(request: Parameters<typeof api.submit>[0], done: string): Promise<boolean> {
      const result = await api.submit(request);
      if (result) toast({ message: done });
      router.refresh();
      return Boolean(result);
    },
  };
}

export function CancellationList({ waiting, disputes, incidents }: Reviewable) {
  const t = useTranslations();
  const format = useFormat();
  const open = (row: CancellationRow, block?: boolean) => (
    <ButtonLink href={`${REVIEW}/${row.id}`} block={block}>
      {t("ride.assess")}
      <span className="sr-only">: {row.ref}</span>
    </ButtonLink>
  );
  return (
    <div className="grid gap-5">
      {waiting.length === 0 && disputes.length === 0 && incidents.length === 0 && (
        <Alert tone="success" title={t("review.none")}>
          {t("review.noneText")}
        </Alert>
      )}
      {waiting.length > 0 && (
        <TableFrame>
          <DataTable
            caption={t("review.title")}
            rows={waiting}
            rowKey={(row) => row.id}
            columns={[
              { key: "ref", header: t("ride.reference"), cell: (row) => <span className="font-semibold">{row.ref}</span> },
              { key: "ride", header: t("ride.ride"), cell: (row) => <RouteLabel from={row.from} to={row.to} /> },
              { key: "at", header: t("ride.status.cancelled"), cell: (row) => format.dateTimeNumeric(row.receivedAt) },
              { key: "paid", header: t("cancel.paid"), cell: (row) => format.money(row.paidCents) },
              { key: "max", header: t("review.maximum"), cell: (row) => format.money(row.limitCents) },
              { key: "action", header: t("common.action"), cell: (row) => open(row) },
            ]}
            card={(row) => (
              <RecordCard
                title={row.ref}
                rows={[
                  [t("ride.ride"), <RouteLabel key="route" from={row.from} to={row.to} />],
                  [t("ride.status.cancelled"), format.dateTimeNumeric(row.receivedAt)],
                  [t("cancel.paid"), format.money(row.paidCents)],
                  [t("review.maximum"), format.money(row.limitCents)],
                ]}
              >
                {open(row, true)}
              </RecordCard>
            )}
          />
        </TableFrame>
      )}
      <Extra title={t("review.disputes")} items={disputes.map((item) => ({ id: item.id, href: `${REVIEW}/${item.cancellation.id}`, ref: item.cancellation.ref, text: format.dateTimeNumeric(item.createdAt) }))} />
      <Extra title={t("review.incidents")} items={incidents.map((item) => ({ id: item.id, href: `${PAYMENTS}/incidents/${item.id}`, ref: item.ref, text: `${t(`incident.kinds.${item.kind}`)}, ${format.dateTimeNumeric(item.occurredAt)}` }))} />
      <Alert title={t("review.rule")}>{t("review.ruleText")}</Alert>
    </div>
  );
}

function Extra({ title, items }: { title: string; items: { id: string; href: string; ref: string; text: string }[] }) {
  if (!items.length) return null;
  return (
    <Card>
      <h2 className="text-section">{title}</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline py-3 last:border-b-0 last:pb-0">
            <span>
              <span className="block font-semibold">{item.ref}</span>
              <span className="block text-muted">{item.text}</span>
            </span>
            <OpenLink href={item.href} name={item.ref} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function CancellationReview({ item }: { item: CancellationDetail }) {
  const t = useTranslations();
  const format = useFormat();
  const open = item.decision === "REVIEW";
  const proven = item.evidence.length ? item.netLossCents : null;
  const allowed = decisionLimit(item.limitCents, proven);
  const dispute = item.disputes.find((entry) => entry.status === "OPEN");
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="grid min-w-0 gap-5">
        {!open && item.dueCents !== null && item.dueCents > 0 && item.refund && ["requested", "pending"].includes(item.refund) && (
          <Alert title={t("review.requested", { amount: format.money(item.dueCents) })}>{t("review.requestedText")}</Alert>
        )}
        {open && item.replacements.length > 0 && (
          <Alert tone="warning" title={t("review.replaced")}>
            <p>{t("review.replacedText")}</p>
            <ul>
              {item.replacements.map((ride) => (
                <li key={ride.ref}>
                  <Link href={`/admin/requests/${ride.bookingId}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline">
                    {ride.ref}, {format.dateTimeNumeric(ride.pickupAt)}, {format.money(ride.grossCents)}
                  </Link>
                </li>
              ))}
            </ul>
          </Alert>
        )}
        <Card className="grid gap-3">
          <h2 className="text-section">{t("cancel.calculation")}</h2>
          <dl>
            <DetailRow label={t("ride.ride")}>
              <RouteLabel from={item.from} to={item.to} />
            </DetailRow>
            <DetailRow label={t("cancel.paid")}>{format.money(item.paidCents)}</DetailRow>
            <DetailRow label={t("review.rate", { rate: format.number(item.rateBps / 100, item.rateBps % 100 ? 2 : 0), amount: format.money(item.grossCents) })}>{format.money(item.rateCents)}</DetailRow>
            <DetailRow label={t("review.cap", { tier: item.tierIndex })}>{format.money(item.capCents)}</DetailRow>
            <DetailRow label={t("cancel.loss")}>{proven === null ? t("review.noProof") : format.money(proven)}</DetailRow>
            <DetailRow label={t("review.allowed")} total>
              {format.money(allowed)}
            </DetailRow>
          </dl>
          {item.customerReason && (
            <p className="wrap-anywhere">
              <span className="font-semibold">{t("review.customerReason")}: </span>
              {item.customerReason}
            </p>
          )}
          <ButtonLink href={`/admin/requests/${item.bookingId}`} variant="quiet" className="justify-self-start">
            {t("finance.openRide")}
          </ButtonLink>
        </Card>
        <Evidence item={item} open={open} />
      </div>
      <div className="grid min-w-0 gap-5">
        {open ? <Decide item={item} allowed={allowed} /> : <Decided item={item} />}
        {item.disputes.map((entry) => (
          <Card key={entry.id} className="grid gap-2">
            <h2 className="text-section">{t("review.dispute")}</h2>
            <p className="text-label text-muted">{format.dateTimeNumeric(entry.createdAt)}</p>
            <p className="whitespace-pre-line wrap-anywhere">{entry.message}</p>
            {entry.resolution && (
              <p className="border-t border-hairline pt-2 wrap-anywhere">
                <span className="font-semibold">{t(`cancel.dispute.states.${entry.status}`)}: </span>
                {entry.resolution}
              </p>
            )}
          </Card>
        ))}
        {dispute && <ResolveDispute id={dispute.id} feeCents={item.feeCents ?? 0} />}
      </div>
    </div>
  );
}

const MAX_FILE = 5 * 1024 * 1024;
const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

function Evidence({ item, open }: { item: CancellationDetail; open: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const { act, pending, message, error, fieldError } = useAction();
  const input = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState(false);
  const [file, setFile] = useState<File>();
  const [note, setNote] = useState("");
  const [loss, setLoss] = useState(() => (item.netLossCents === null ? "" : moneyInput(item.netLossCents, locale)));
  const [checked, setChecked] = useState(false);
  const cents = parseMoney(loss, locale);
  const wrongFile = !file || file.size > MAX_FILE;
  return (
    <Card className="grid gap-3">
      <h2 className="text-section">{t("review.evidence")}</h2>
      {item.evidence.length === 0 && <p className="text-muted">{t("review.noEvidence")}</p>}
      <ul className="grid gap-2">
        {item.evidence.map((entry) => (
          <li key={entry.id} className="flex gap-3">
            <FileText aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
            <span className="min-w-0">
              <a href={`/api/v1/admin/evidence/${entry.id}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold wrap-anywhere text-primary underline">
                {entry.name}
                <ExternalLink aria-hidden className="size-4 shrink-0" />
              </a>
              {entry.note && <span className="block wrap-anywhere">{entry.note}</span>}
              <span className="block text-label text-muted">{t("review.addedBy", { name: entry.by, when: format.dateTimeNumeric(entry.createdAt) })}</span>
            </span>
          </li>
        ))}
      </ul>
      {open && !adding && (
        <Button variant="secondary" icon={Upload} className="justify-self-start" onClick={() => setAdding(true)}>
          {t("review.addEvidence")}
        </Button>
      )}
      {open && adding && (
        <form
          noValidate
          className="grid gap-4 border-t border-hairline pt-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setChecked(true);
            if (wrongFile || cents === null || cents === undefined) return;
            await act({ method: "POST", path: `/admin/cancellations/${item.id}/evidence`, body: { name: file.name.slice(0, 120), content: await toBase64(file), note, netLossCents: cents } }, t("review.evidenceAdded"));
          }}
        >
          {message && !error?.field && <Alert tone="danger" live title={message} />}
          <div>
            <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" id="evidence-file" tabIndex={-1} aria-hidden onChange={(event) => setFile(event.target.files?.[0])} />
            <Button variant="secondary" icon={Upload} onClick={() => input.current?.click()} aria-describedby="evidence-note">
              {file ? file.name : t("review.chooseFile")}
            </Button>
            <p id="evidence-note" role={checked && wrongFile ? "alert" : undefined} className={`mt-1 text-label ${checked && wrongFile ? "text-danger" : "text-muted"}`}>
              {fieldError("content") ?? t(checked && wrongFile ? "errors.FILE_INVALID" : "review.fileHint")}
            </p>
          </div>
          <TextField label={t("review.lossTotal")} hint={t("review.lossHint")} prefix="€" inputMode="decimal" maxLength={12} value={loss} onChange={(event) => setLoss(event.target.value)} error={checked && (cents === null || cents === undefined) ? t("errors.fields.netLossCents") : undefined} />
          <TextField label={t("review.evidenceNote")} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={pending}>
              {t("common.save")}
            </Button>
            <Button variant="quiet" disabled={pending} onClick={() => setAdding(false)}>
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function Decide({ item, allowed }: { item: CancellationDetail; allowed: number }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const { act, pending, message, error } = useAction();
  const [fee, setFee] = useState(() => moneyInput(allowed, locale));
  const [reason, setReason] = useState("");
  const [checked, setChecked] = useState(false);
  const [asking, setAsking] = useState<number>();
  const cents = parseMoney(fee, locale);
  const valid = typeof cents === "number" && cents <= allowed;
  const back = (value: number) => Math.max(0, item.paidCents - value);
  const send = async (value: number) => {
    await act({ method: "POST", path: `/admin/cancellations/${item.id}/decision`, revision: item.revision, body: { feeCents: value, reason } }, t("review.sent"));
    setAsking(undefined);
  };
  const tooHigh = typeof cents === "number" && cents > allowed;
  return (
    <Card className="grid gap-4">
      <h2 className="text-section">{t("review.decision")}</h2>
      {message && asking === undefined && <Alert tone="danger" live title={message} />}
      {tooHigh && allowed > 0 ? (
        <Alert tone="danger" title={t("review.tooHigh")}>
          {t("review.tooHighText", { amount: format.money(allowed) })}
        </Alert>
      ) : (
        allowed === 0 && (
          <Alert tone="warning" title={t("review.noLoss")}>
            {t("review.noLossText")}
          </Alert>
        )
      )}
      <TextField
        label={t("review.keep")}
        prefix="€"
        inputMode="decimal"
        maxLength={12}
        disabled={allowed === 0}
        value={fee}
        onChange={(event) => setFee(event.target.value)}
        hint={allowed === 0 ? t("review.keepNone") : t("review.keepHint", { amount: format.money(allowed) })}
        error={tooHigh ? t("review.keepMax", { amount: format.money(allowed) }) : checked && !valid ? t("errors.fields.amountCents") : undefined}
      />
      <dl>
        <DetailRow label={t("review.customerGets")} strong>
          {valid ? format.money(back(cents)) : t("review.invalid")}
        </DetailRow>
      </dl>
      {item.paidCents === 0 && <p className="text-label text-muted">{t("review.unpaid")}</p>}
      <TextArea label={t("review.explanation")} hint={t("review.explanationHint")} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} error={checked && valid && cents > 0 && !reason.trim() ? t("errors.fields.explanationCustomer") : undefined} />
      <div className="grid gap-2 md:flex md:flex-wrap">
        {allowed > 0 && (
          <Button
            variant="accent"
            disabled={!valid}
            onClick={() => {
              setChecked(true);
              if (valid && (cents === 0 || reason.trim())) setAsking(cents);
            }}
          >
            {t("review.send")}
          </Button>
        )}
        <Button variant={allowed > 0 ? "secondary" : "accent"} onClick={() => setAsking(0)}>
          {t(allowed > 0 || item.paidCents === 0 ? "review.keepNothing" : "review.refundAll")}
        </Button>
      </div>
      <Dialog
        open={asking !== undefined}
        onOpenChange={(next) => !next && setAsking(undefined)}
        busy={pending}
        title={t("review.sendTitle")}
        actions={
          <>
            <Button loading={pending} onClick={() => void send(asking!)}>
              {t("review.send")}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setAsking(undefined)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        {message && error?.code !== "STALE" && <Alert tone="danger" live title={message} />}
        {asking !== undefined && t(item.paidCents > 0 ? "review.sendText" : "review.sendTextUnpaid", { fee: format.money(asking), amount: format.money(back(asking)) })}
      </Dialog>
    </Card>
  );
}

function Decided({ item }: { item: CancellationDetail }) {
  const t = useTranslations();
  const format = useFormat();
  return (
    <Card className="grid gap-3">
      <h2 className="text-section">{t("review.state")}</h2>
      <div className="flex flex-wrap gap-2">
        <RideStatus status="cancelled" />
        {item.refund && <RefundStatus status={item.refund} />}
      </div>
      <dl>
        <DetailRow label={t("requests.decision")}>{t(`review.decisions.${item.decision}`)}</DetailRow>
        <DetailRow label={t("review.kept")}>{format.money(item.feeCents ?? 0)}</DetailRow>
        <DetailRow label={t("review.toRefund")} strong>
          {format.money(item.dueCents ?? 0)}
        </DetailRow>
        {item.reviewer && <DetailRow label={t("review.by")}>{item.reviewer}</DetailRow>}
        {item.decidedAt && <DetailRow label={t("requests.decidedAt")}>{format.dateTimeNumeric(item.decidedAt)}</DetailRow>}
      </dl>
      {item.reason && (
        <p className="wrap-anywhere">
          <span className="font-semibold">{t("cancel.explanation")}: </span>
          {item.reason}
        </p>
      )}
      <ButtonLink href={REVIEW} variant="secondary">
        {t("review.back")}
      </ButtonLink>
    </Card>
  );
}

function ResolveDispute({ id, feeCents }: { id: string; feeCents: number }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const { act, pending, message } = useAction();
  const [fee, setFee] = useState(() => moneyInput(feeCents, locale));
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const cents = parseMoney(fee, locale);
  const valid = typeof cents === "number" && cents <= feeCents;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (valid && text.trim()) void act({ method: "POST", path: `/admin/disputes/${id}`, body: { feeCents: cents, resolution: text } }, t("review.disputeSent"));
      }}
    >
      <Card className="grid gap-4">
        <h2 className="text-section">{t("review.answer")}</h2>
        {message && <Alert tone="danger" live title={message} />}
        <TextField label={t("review.newFee")} hint={t("review.newFeeHint", { amount: format.money(feeCents) })} prefix="€" inputMode="decimal" maxLength={12} value={fee} onChange={(event) => setFee(event.target.value)} error={!valid ? t("review.keepMax", { amount: format.money(feeCents) }) : undefined} />
        <TextArea label={t("review.explanation")} hint={t("review.explanationHint")} maxLength={1000} value={text} onChange={(event) => setText(event.target.value)} error={checked && !text.trim() ? t("errors.fields.explanationCustomer") : undefined} />
        <div>
          <Button type="submit" variant="accent" loading={pending}>
            {t("review.sendAnswer")}
          </Button>
        </div>
      </Card>
    </form>
  );
}

interface RefundListProps {
  rows: RefundRow[];
  total: number;
  page: number;
  size: number;
  /** Karar bekleyen iptal, itiraz ve olay sayısı. */
  waiting: number;
  differences: { id: string; date: string; expectedCents: number; providerCents: number; note: string | null }[];
}

export function RefundList({ rows, total, page, size, waiting, differences }: RefundListProps) {
  const t = useTranslations();
  const format = useFormat();
  const action = (row: RefundRow, block?: boolean) => (
    <ButtonLink href={`${PAYMENTS}/refunds/${row.id}`} variant={row.action ? "primary" : "secondary"} block={block}>
      {t(row.action ? "overview.solve" : "requests.view")}
      <span className="sr-only">: {row.ref}</span>
    </ButtonLink>
  );
  return (
    <div className="grid gap-5">
      {waiting > 0 && (
        <Alert tone="warning" title={t("refunds.toReview", { count: waiting })}>
          <Link href={REVIEW} className="inline-flex min-h-11 items-center font-semibold text-primary underline">
            {t("review.title")}
          </Link>
        </Alert>
      )}
      {differences.map((item) => (
        <Difference key={item.id} item={item} />
      ))}
      {rows.length === 0 ? (
        <Alert title={t("refunds.none")}>{t("refunds.noneText")}</Alert>
      ) : (
        <div>
          <TableFrame>
            <DataTable
              caption={t("refunds.title")}
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "ref", header: t("ride.reference"), cell: (row) => <span className="font-semibold">{row.ref}</span> },
                { key: "amount", header: t("ride.amount"), cell: (row) => format.money(row.amountCents) },
                { key: "status", header: t("ride.statusLabel"), cell: (row) => <RefundStatus status={row.state} /> },
                { key: "last", header: t("refunds.last"), cell: (row) => format.dateTimeNumeric(row.updatedAt) },
                { key: "action", header: t("common.action"), cell: (row) => action(row) },
              ]}
              card={(row) => (
                <RecordCard
                  title={row.ref}
                  rows={[
                    [t("ride.amount"), format.money(row.amountCents)],
                    [t("ride.statusLabel"), <RefundStatus key="status" status={row.state} />],
                    [t("refunds.last"), format.dateTimeNumeric(row.updatedAt)],
                  ]}
                >
                  {action(row, true)}
                </RecordCard>
              )}
            />
          </TableFrame>
          <PageFooter page={page} pages={Math.ceil(total / size)} total={total} size={size} />
        </div>
      )}
    </div>
  );
}

function Difference({ item }: { item: RefundListProps["differences"][number] }) {
  const t = useTranslations();
  const format = useFormat();
  const { act, pending, message } = useAction();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  return (
    <Alert tone="warning" title={t("refunds.difference", { date: format.dateFull(item.date) })}>
      <p>{t("refunds.differenceText", { ours: format.money(item.expectedCents), theirs: format.money(item.providerCents) })}</p>
      {item.note && <p className="text-label wrap-anywhere text-muted">{item.note}</p>}
      <Button variant="secondary" className="mt-2" onClick={() => setOpen(true)}>
        {t("finance.resolve")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        busy={pending}
        title={t("finance.resolve")}
        actions={
          <Button loading={pending} disabled={!text.trim()} onClick={async () => (await act({ method: "POST", path: `/admin/reconciliation/${item.id}`, body: { resolution: text } }, t("finance.resolved"))) && setOpen(false)}>
            {t("finance.resolve")}
          </Button>
        }
      >
        {message && <Alert tone="danger" live title={message} />}
        <TextArea label={t("finance.resolution")} maxLength={600} value={text} onChange={(event) => setText(event.target.value)} />
      </Dialog>
    </Alert>
  );
}

export function RefundDetail({ refund }: { refund: RefundRow }) {
  const t = useTranslations();
  const format = useFormat();
  const { act, pending, message, fieldError } = useAction();
  const [byHand, setByHand] = useState(refund.channel === "BANK" && refund.status === "REQUESTED");
  const [note, setNote] = useState("");
  const [checked, setChecked] = useState(false);
  const failed = refund.status === "FAILED" || refund.status === "CANCELED";
  const waiting = refund.status === "REQUESTED" || refund.status === "PENDING";
  const amount = format.money(refund.amountCents);
  const path = `/admin/refunds/${refund.id}`;
  return (
    <div className="grid max-w-2xl gap-5">
      {refund.replaced ? (
        <Alert title={t("refunds.replaced")}>{t("refunds.replacedText")}</Alert>
      ) : failed ? (
        <Alert tone="danger" title={t("refunds.failed")}>
          {t("refunds.failedText", { amount })}
        </Alert>
      ) : (
        refund.channel === "BANK" &&
        waiting && (
          <Alert tone="warning" title={t("refunds.byHand")}>
            {t("refunds.byHandText", { amount })}
          </Alert>
        )
      )}
      <Card className="grid gap-3">
        <h2 className="text-section">{t(failed ? "refunds.whatHappened" : "review.state")}</h2>
        <div>
          <RefundStatus status={refund.state} />
        </div>
        <dl>
          <DetailRow label={t("ride.amount")}>{amount}</DetailRow>
          <DetailRow label={t("refunds.requested")}>{format.dateTimeNumeric(refund.createdAt)}</DetailRow>
          <DetailRow label={t("refunds.last")}>{format.dateTimeNumeric(refund.updatedAt)}</DetailRow>
          {refund.requestedBy && <DetailRow label={t("refunds.by")}>{refund.requestedBy}</DetailRow>}
          {refund.failureCode && <DetailRow label={t("refunds.provider")}>{t(`refunds.codes.${refund.failureCode as "NO_ANSWER"}`)}</DetailRow>}
          {refund.providerRefundId && (
            <DetailRow label={t("finance.providerId")}>
              <span className="wrap-anywhere">{refund.providerRefundId}</span>
            </DetailRow>
          )}
          {refund.evidenceNote && <DetailRow label={t("refunds.proof")}>{refund.evidenceNote}</DetailRow>}
          {refund.document && (
            <DetailRow label={t("finance.invoices.types.CREDIT_NOTE")}>
              <Link href={`/admin/invoices/${refund.document.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline">
                {refund.document.number}
              </Link>
            </DetailRow>
          )}
        </dl>
        {failed && !refund.replaced && <p className="text-muted">{t("refunds.checkFirst")}</p>}
        {message && <Alert tone="danger" live title={message} />}
        <div className="grid gap-2 md:flex md:flex-wrap">
          {refund.channel === "PROVIDER" && waiting && (
            <Button loading={pending} onClick={() => void act({ method: "POST", path: `${path}/check` }, t("refunds.checked"))}>
              {t("refunds.check")}
            </Button>
          )}
          {refund.channel === "PROVIDER" && failed && !refund.replaced && (
            <Button loading={pending && !byHand} onClick={() => void act({ method: "POST", path: `${path}/retry` }, t("refunds.retried"))}>
              {t("refunds.retry")}
            </Button>
          )}
          {refund.action && !byHand && (
            <Button variant="secondary" onClick={() => setByHand(true)}>
              {t("refunds.manual")}
            </Button>
          )}
          {refund.cancellationId && (
            <ButtonLink href={`${REVIEW}/${refund.cancellationId}`} variant="quiet">
              {t("refunds.openCancellation")}
            </ButtonLink>
          )}
        </div>
      </Card>
      {refund.action && byHand && (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setChecked(true);
            if (note.trim()) void act({ method: "POST", path: `${path}/manual`, body: { evidenceNote: note } }, t("refunds.recorded"));
          }}
        >
          <Card className="grid gap-4">
            <h2 className="text-section">{t("refunds.manualTitle")}</h2>
            <p className="text-muted">{t("refunds.manualText", { amount })}</p>
            <TextField label={t("refunds.reference")} hint={t("refunds.referenceHint")} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} error={fieldError("evidenceNote") ?? (checked && !note.trim() ? t("errors.fields.evidenceNote") : undefined)} />
            <div>
              <Button type="submit" loading={pending}>
                {t("refunds.record")}
              </Button>
            </div>
          </Card>
        </form>
      )}
    </div>
  );
}

export function IncidentReview({ item }: { item: IncidentDetail }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const { act, pending, message } = useAction();
  const [amount, setAmount] = useState(() => moneyInput(0, locale));
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const cents = parseMoney(amount, locale);
  const valid = typeof cents === "number" && cents <= item.refundableCents;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card className="grid gap-3">
        <h2 className="text-section">{t("refunds.whatHappened")}</h2>
        <p className="whitespace-pre-line wrap-anywhere">{item.reason}</p>
        <dl>
          <DetailRow label={t("ride.ride")}>
            <RouteLabel from={item.from} to={item.to} />
          </DetailRow>
          <DetailRow label={t("ride.pickup")}>{format.dateTime(item.pickupAt)}</DetailRow>
          <DetailRow label={t("incident.reported")}>{format.dateTime(item.occurredAt)}</DetailRow>
          <DetailRow label={t("refunds.by")}>{item.reportedBy}</DetailRow>
          <DetailRow label={t("forms.phone")}>{item.customer.phone}</DetailRow>
          <DetailRow label={t("ride.fare")}>{format.money(item.grossCents)}</DetailRow>
          <DetailRow label={t("cancel.paid")}>{format.money(item.paidCents)}</DetailRow>
        </dl>
        <ButtonLink href={`/admin/requests/${item.bookingId}`} variant="quiet" className="justify-self-start">
          {t("finance.openRide")}
        </ButtonLink>
      </Card>
      {item.resolvedBy ? (
        <Alert tone="success" title={t("finance.resolved")}>
          {t("finance.resolvedBy", { name: item.resolvedBy, text: item.resolution ?? "" })}
        </Alert>
      ) : (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setChecked(true);
            if (valid && text.trim()) void act({ method: "POST", path: `/admin/incidents/${item.id}`, body: { refundCents: cents, resolution: text } }, t("finance.resolved"));
          }}
        >
          <Card className="grid gap-4">
            <h2 className="text-section">{t("review.decision")}</h2>
            <Alert title={t("incident.rule")}>{t("incident.ruleText")}</Alert>
            {message && <Alert tone="danger" live title={message} />}
            {item.refundableCents > 0 && <TextField label={t("incident.refund")} hint={t("review.keepHint", { amount: format.money(item.refundableCents) })} prefix="€" inputMode="decimal" maxLength={12} value={amount} onChange={(event) => setAmount(event.target.value)} error={!valid ? t("review.keepMax", { amount: format.money(item.refundableCents) }) : undefined} />}
            <TextArea label={t("finance.resolution")} maxLength={1000} value={text} onChange={(event) => setText(event.target.value)} error={checked && !text.trim() ? t("errors.fields.resolution") : undefined} />
            <div>
              <Button type="submit" variant="accent" loading={pending}>
                {t("finance.resolve")}
              </Button>
            </div>
          </Card>
        </form>
      )}
    </div>
  );
}

interface ActionRide {
  id: string;
  status: string;
  revision: number;
  pickupAt: string;
  freeUntil: string;
  limitCents: number;
}

/** Onaylı veya süren yolculukta yöneticinin değişiklikleri: yeni saat, iptal ve gelmeyen müşteri. */
export function RideActions({ ride, title }: { ride: ActionRide; title?: string }) {
  const t = useTranslations();
  const format = useFormat();
  const { act, pending, message, error } = useAction();
  const [dialog, setDialog] = useState<"move" | "cancel" | "incident">();
  const [date, setDate] = useState(() => toLocal(ride.pickupAt).date);
  const [time, setTime] = useState(() => toLocal(ride.pickupAt).time);
  const [agreed, setAgreed] = useState(false);
  const [initiator, setInitiator] = useState<"CUSTOMER" | "COMPANY">("CUSTOMER");
  const [received, setReceived] = useState("");
  const [reason, setReason] = useState("");
  const [checked, setChecked] = useState(false);
  // eslint-disable-next-line react-hooks/purity -- alış saatinin geçtiği yalnız düğmeyi seçer; kuralı sunucu denetler
  const passed = new Date(ride.pickupAt).getTime() <= Date.now();
  const running = ride.status === "IN_PROGRESS";
  const path = `/admin/rides/${ride.id}`;
  const open = (next: typeof dialog) => {
    setChecked(false);
    setReason("");
    setDialog(next);
  };
  const resolved = received ? resolveLocalTime(received.slice(0, 10), received.slice(11, 16)) : undefined;
  const receivedAt = resolved?.kind === "valid" ? resolved.instant : resolved?.kind === "ambiguous" ? resolved.first : null;
  const save = async () => {
    setChecked(true);
    if (dialog === "move") {
      if (!agreed || !date || !/^\d\d:\d\d$/.test(time)) return;
      await act({ method: "POST", path: `${path}/move`, revision: ride.revision, body: { date, time, ...(resolveLocalTime(date, time).kind === "ambiguous" && { occurrence: "first" }), agreed } }, t("rideActions.moved"));
    } else {
      if (!reason.trim()) return;
      if (dialog === "cancel") await act({ method: "POST", path: `${path}/cancel`, revision: ride.revision, body: { initiator, receivedAt: initiator === "CUSTOMER" ? receivedAt : null, reason } }, t("rideActions.cancelled"));
      else await act({ method: "POST", path: `${path}/incident`, revision: ride.revision, body: { kind: running ? "TERMINATED_EARLY" : "NO_SHOW", reason } }, t("rideActions.reported"));
    }
    setDialog(undefined);
  };
  const incident = running ? "TERMINATED_EARLY" : "NO_SHOW";
  const heading = dialog === "move" ? t("rideActions.move") : dialog === "cancel" ? t("cancel.title") : t(`incident.kinds.${incident}`);
  return (
    <Card className="grid gap-3">
      <h2 className="text-section">
        {t("rideActions.title")}
        {title && ` · ${title}`}
      </h2>
      {message && !dialog && (
        <Alert tone="danger" live title={message}>
          {error?.conflicts && t("rideActions.conflict")}
        </Alert>
      )}
      {!running && !passed && (
        <Button variant="secondary" onClick={() => open("move")}>
          {t("rideActions.move")}
        </Button>
      )}
      {!running && (
        <Button variant="secondary" onClick={() => open("cancel")}>
          {t("cancel.title")}
        </Button>
      )}
      {(running || passed) && (
        <Button variant="quiet" onClick={() => open("incident")}>
          {t(`incident.kinds.${incident}`)}
        </Button>
      )}
      <Dialog
        open={dialog !== undefined}
        onOpenChange={(next) => !next && setDialog(undefined)}
        tone={dialog === "move" ? "info" : "danger"}
        busy={pending}
        title={heading}
        actions={
          <>
            <Button variant={dialog === "move" ? "primary" : "danger"} loading={pending} onClick={() => void save()}>
              {heading}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setDialog(undefined)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          {dialog === "move" ? (
            <>
              <p>{t("rideActions.moveText", { when: format.dateTime(ride.pickupAt) })}</p>
              <TextField type="date" label={t("dateTime.date")} min={today()} value={date} onChange={(event) => setDate(event.target.value)} />
              <TextField type="time" label={t("dateTime.pickupTime")} value={time} onChange={(event) => setTime(event.target.value)} />
              <Checkbox label={t("rideActions.agreed")} checked={agreed} onChange={(event) => setAgreed(event.target.checked)} error={checked && !agreed ? t("rideActions.agreedError") : undefined} />
            </>
          ) : (
            <>
              {dialog === "cancel" ? (
                <>
                  <RadioCards
                    legend={t("rideActions.who")}
                    value={initiator}
                    onChange={setInitiator}
                    options={[
                      { value: "CUSTOMER", label: t("rideActions.customer"), hint: ride.limitCents > 0 ? t("rideActions.customerHint", { when: format.dateTime(ride.freeUntil) }) : t("price.cancellationFree") },
                      { value: "COMPANY", label: t("rideActions.company"), hint: t("rideActions.companyHint") },
                    ]}
                  />
                  {initiator === "CUSTOMER" && <TextField type="datetime-local" label={t("rideActions.received")} hint={t("rideActions.receivedHint")} value={received} onChange={(event) => setReceived(event.target.value)} />}
                </>
              ) : (
                <p>{t(running ? "incident.stopText" : "incident.noShowText")}</p>
              )}
              <TextArea label={t("resources.reason")} maxLength={600} value={reason} onChange={(event) => setReason(event.target.value)} error={checked && !reason.trim() ? t("errors.fields.reason") : undefined} />
            </>
          )}
        </div>
      </Dialog>
    </Card>
  );
}

