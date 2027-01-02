"use client";

import { ChevronDown, LogOut, Mail, Pencil, Plus, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { AddressAutocomplete, type PlaceOption } from "@/components/patterns/address-autocomplete";
import { Calendar, type CalendarItem, type CalendarView } from "@/components/patterns/calendar";
import { DatePicker } from "@/components/patterns/date-picker";
import { AccountMenu, BottomNav, Breadcrumbs, Sidebar, SiteFooter, SiteHeader } from "@/components/patterns/navigation";
import { ThemeSwitcher } from "@/components/patterns/preferences";
import { CancellationTierRow, ConfirmationPanel, DocumentRow, NotificationItem, PriceSummary, RideCard, RouteLabel } from "@/components/patterns/ride";
import { StopList, type StopItem } from "@/components/patterns/stop-list";
import { LocalTimeField, TimeOptions } from "@/components/patterns/time-picker";
import { PaymentStatus, paymentStatuses, RefundStatus, refundStatuses, RideStatus, rideStatuses, type RideStatusKey } from "@/components/ui/badge";
import { Button, FloatingButton, IconButton, type ButtonVariant } from "@/components/ui/button";
import { Checkbox, RadioCards, Stepper, Switch } from "@/components/ui/choice";
import { DataTable, FilterChip, Pagination, type Sort } from "@/components/ui/controls";
import { Dialog, Drawer } from "@/components/ui/dialog";
import { Alert, StatePanel, type PanelState } from "@/components/ui/feedback";
import { TextArea, TextField } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Card, DetailRow, SkeletonCard } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { parseMoney } from "@/i18n/format";
import { useFormat } from "@/i18n/use-format";
import { useLocale } from "next-intl";
import { calendarItems, NOW, popularPlaces, searchPlaces, useAccountNav, useAdminNav, useFooterGroups, useSiteNav } from "./samples";

const noop = () => undefined;

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-titel`} className="grid min-w-0 grid-cols-1 gap-5">
      <h2 id={`${id}-titel`} className="text-heading">
        {title}
      </h2>
      {children}
    </section>
  );
}
const grid = "grid grid-cols-1 items-start gap-5 md:grid-cols-2 xl:grid-cols-3";
const row = "flex flex-wrap items-center gap-3";

export function Catalogue() {
  const t = useTranslations();
  const site = useSiteNav();
  const footer = useFooterGroups();
  return (
    <>
      <SiteHeader items={site} current="#home" account={{ href: "#login", label: t("nav.signIn") }} requestHref="#aanvraag" />
      <main id="inhoud" className="page-gutter mx-auto grid max-w-[90rem] grid-cols-1 gap-14 py-8 *:min-w-0">
        <div className="grid justify-items-start gap-4">
          <h1 className="text-display-mobile md:text-display">{t("common.components")}</h1>
          <ThemeSwitcher />
        </div>
        <Actions />
        <Forms />
        <Addresses />
        <DateAndTime />
        <CalendarSection />
        <Rides />
        <Feedback />
        <Navigation />
        <States />
      </main>
      <SiteFooter groups={footer} />
    </>
  );
}

function Actions() {
  const t = useTranslations();
  return (
    <Section id="acties" title="Button">
      {(["primary", "accent", "secondary", "danger", "quiet"] satisfies ButtonVariant[]).map((variant) => (
        <div key={variant} className={row}>
          <Button variant={variant}>{t("actions.request")}</Button>
          <Button variant={variant} disabled>
            {t("actions.request")}
          </Button>
          <Button variant={variant} loading>
            {t("actions.request")}
          </Button>
        </div>
      ))}
      <div className={row}>
        <Button done={t("common.sent")}>{t("actions.request")}</Button>
        <IconButton icon={Pencil} label={t("common.edit")} />
        <IconButton icon={Pencil} label={t("common.edit")} selected />
        <IconButton icon={Pencil} label={t("common.edit")} disabled />
        <IconButton icon={Pencil} label={t("common.edit")} loading />
        <FloatingButton icon={Plus}>{t("actions.addRide")}</FloatingButton>
        <Tooltip text={t("calendar.bufferHint")}>
          <Button variant="secondary">{t("calendar.kind.buffer")}</Button>
        </Tooltip>
      </div>
    </Section>
  );
}

function Forms() {
  const t = useTranslations("forms");
  const common = useTranslations("common");
  const format = useFormat();
  const locale = useLocale();
  const [email, setEmail] = useState("naam@voorbeeld");
  const [amount, setAmount] = useState("9,00");
  const [payment, setPayment] = useState<string>();
  const [radio, setRadio] = useState<"online" | "taxi">();
  const [accepted, setAccepted] = useState(false);
  const [show, setShow] = useState(true);
  const [people, setPeople] = useState(2);
  const [tier, setTier] = useState("-1");
  const validEmail = /^\S+@\S+\.\S+$/.test(email);
  const cents = parseMoney(tier, locale);
  const payments = [
    { value: "online", label: t("payOnline") },
    { value: "cash", label: t("payCash") },
    { value: "card", label: t("payCard") },
  ];
  return (
    <Section id="formulieren" title="Form">
      <div className={grid}>
        <TextField label={t("name")} hint={t("nameHint")} autoComplete="name" />
        <TextField
          label={t("email")}
          type="email"
          autoComplete="email"
          icon={Mail}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={validEmail ? undefined : t("emailError")}
          valid={validEmail ? t("emailValid") : undefined}
        />
        <TextField label={t("phone")} type="tel" autoComplete="tel" hint={t("phoneHint")} />
        <TextField label={t("amount")} prefix="€" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} hint={t("amountHint")} />
        <TextField label={t("freeUntil")} suffix={t("minuteUnit")} inputMode="numeric" defaultValue="120" hint={t("freeUntilHint")} />
        <TextField label={t("search")} type="search" icon={Search} placeholder={t("searchPlaceholder")} hint={t("searchHint")} />
        <TextField label={t("name")} disabled defaultValue="Voorbeeldnaam" hint={t("unavailable")} />
        <TextField label={t("email")} readOnly defaultValue="naam@voorbeeld.nl" hint={t("readOnly")} />
        <TextField label={t("name")} loading defaultValue="Voorbeeldnaam" hint={t("checking")} />
        <Select label={t("payment")} options={payments} value={payment} onChange={setPayment} hint={t("paymentHint")} error={payment ? undefined : t("paymentError")} />
        <TextArea label={t("note")} hint={t("noteHint", { count: 500 })} maxLength={500} />
        <Stepper label={t("passengers")} value={people} onChange={setPeople} max={4} hint={t("passengersMax", { count: 4 })} />
        <RadioCards
          legend={t("payment")}
          value={radio}
          onChange={setRadio}
          options={[
            { value: "online", label: t("payOnline"), hint: t("payOnlineHint") },
            { value: "taxi", label: t("payInTaxi"), hint: t("payInTaxiHint") },
          ]}
        />
        <div className="grid gap-2">
          <Checkbox label={t("accept")} checked={accepted} onChange={(event) => setAccepted(event.target.checked)} error={accepted ? undefined : common("choose")} />
          <Checkbox label={t("accept")} disabled defaultChecked />
          <Switch label={t("showTimes")} checked={show} onChange={setShow} />
          <Switch label={t("showTimes")} checked saving onChange={noop} />
        </div>
      </div>
      <CancellationTierRow
        code="A"
        range={t("tierRange", { from: format.money(0), to: format.money(5000) })}
        value={tier}
        onChange={setTier}
        error={cents === undefined || cents < 0 ? t("tierError", { zero: format.money(0) }) : undefined}
        hint={cents === 0 ? t("tierZero") : t("tierHint")}
      />
    </Section>
  );
}

function Addresses() {
  const t = useTranslations("address");
  const toast = useToast();
  const quote = () => toast({ message: t("quote") });
  const [pickup, setPickup] = useState<PlaceOption>();
  const [destination, setDestination] = useState<PlaceOption | undefined>(popularPlaces[0]);
  const [stops, setStops] = useState<StopItem[]>([
    { id: "a", label: "Soest" },
    { id: "b", label: "Hilversum" },
    { id: "c", label: "Hilversum" },
  ]);
  const checked = stops.map((stop, index) => ({ ...stop, error: stops[index - 1]?.label === stop.label ? t("duplicate") : undefined }));
  return (
    <Section id="adressen" title="Address">
      <div className={grid}>
        <AddressAutocomplete label={t("pickup")} value={pickup} onChange={setPickup} popular={popularPlaces} search={searchPlaces} onRequestQuote={quote} />
        <AddressAutocomplete label={t("destination")} value={destination} onChange={setDestination} popular={popularPlaces} search={searchPlaces} onRequestQuote={quote} />
        <StopList stops={checked} onChange={setStops} />
      </div>
    </Section>
  );
}

function DateAndTime() {
  const t = useTranslations("dateTime");
  const [date, setDate] = useState<string | undefined>("2027-01-20");
  const [time, setTime] = useState<string | undefined>("14:00");
  const [gap, setGap] = useState("02:30");
  const [twice, setTwice] = useState("02:30");
  const [instant, setInstant] = useState<string>();
  return (
    <Section id="datum" title="Date & time">
      <div className={grid}>
        <DatePicker value={date} onChange={setDate} today="2027-01-15" isUnavailable={(day) => day === "2027-01-22"} />
        <TimeOptions
          label={t("freeTimes")}
          value={time}
          onChange={setTime}
          hint={t("takenHint")}
          times={["13:30", "13:45", "14:00", "14:15", "14:30", "14:45"].map((value, index) => ({ time: value, taken: index === 1 }))}
        />
        <div className="grid gap-5">
          <LocalTimeField label={t("pickupTime")} date="2027-03-28" time={gap} onTimeChange={setGap} onInstant={noop} />
          <LocalTimeField label={t("pickupTime")} date="2027-10-31" time={twice} onTimeChange={setTwice} onInstant={setInstant} />
          <output data-testid="instant" className="numeric text-label text-muted">
            {instant}
          </output>
        </div>
      </div>
    </Section>
  );
}

function CalendarSection() {
  const t = useTranslations("calendar");
  const ride = useTranslations("feedback");
  const [view, setView] = useState<CalendarView>("week");
  const [date, setDate] = useState("2027-01-15");
  const [selected, setSelected] = useState<CalendarItem>();
  const [pendingOnly, setPendingOnly] = useState(false);
  return (
    <Section id="agenda" title="Calendar views">
      <Calendar
        view={view}
        onViewChange={setView}
        date={date}
        onDateChange={setDate}
        now={NOW}
        items={pendingOnly ? calendarItems.filter((item) => item.kind === "pending") : calendarItems}
        onSelect={setSelected}
        hours={[7, 19]}
        filters={
          <>
            <FilterChip selected={!pendingOnly} onToggle={() => setPendingOnly(false)}>
              {t("allStatuses")}
            </FilterChip>
            <FilterChip selected={pendingOnly} onToggle={() => setPendingOnly(!pendingOnly)}>
              {t("kind.pending")}
            </FilterChip>
          </>
        }
      />
      <Drawer open={selected !== undefined} onOpenChange={(open) => !open && setSelected(undefined)} title={ride("rideTitle", { ref: selected?.title ?? "" })}>
        {selected && <p>{t(`kind.${selected.kind}`)}</p>}
      </Drawer>
    </Section>
  );
}

interface Row {
  ref: string;
  pickupAt: string;
  status: RideStatusKey;
  cents: number;
}
const rows: Row[] = [
  { ref: "EG-1042", pickupAt: "2027-01-15T08:00:00Z", status: "confirmed", cents: 6000 },
  { ref: "EG-1047", pickupAt: "2027-01-15T13:00:00Z", status: "pending", cents: 8250 },
  { ref: "EG-1048", pickupAt: "2027-01-16T13:30:00Z", status: "proposed", cents: 4500 },
];

function Rides() {
  const t = useTranslations();
  const format = useFormat();
  const [sort, setSort] = useState<Sort>({ key: "pickupAt", direction: "asc" });
  const [page, setPage] = useState(1);
  const sorted = [...rows].sort((a, b) => (sort.key === "cents" ? a.cents - b.cents : a.pickupAt.localeCompare(b.pickupAt)) * (sort.direction === "asc" ? 1 : -1));
  const route = { from: "Baarn, Stationsplein", to: "Utrecht Centraal" };
  const short = { from: "Baarn", to: "Utrecht" };
  const ready = {
    status: "ready" as const,
    metres: 20_000,
    seconds: 1800,
    lines: [{ label: t("price.perKm", { km: "20", rate: format.money(300) }), cents: 6000 }],
    totalCents: 6000,
    freeUntil: "2027-01-15T11:00:00Z",
    limitCents: 900,
    onContinue: noop,
    onChangeRoute: noop,
  };
  return (
    <Section id="ritten" title={t("account.rides")}>
      <div className={row}>
        {rideStatuses.map((status) => (
          <RideStatus key={status} status={status} />
        ))}
      </div>
      <div className={row}>
        {paymentStatuses.map((status) => (
          <PaymentStatus key={status} status={status} />
        ))}
      </div>
      <div className={row}>
        {refundStatuses.map((status) => (
          <RefundStatus key={status} status={status} />
        ))}
      </div>
      <div className={grid}>
        <RideCard route={route} pickupAt="2027-01-15T13:00:00Z" status="pending" payment="notDue" grossCents={6000} note={t("ride.next.pending")} />
        <RideCard
          route={route}
          pickupAt="2027-01-15T13:00:00Z"
          status="confirmed"
          payment="onlineDue"
          grossCents={6000}
          note={t("ride.next.confirmed")}
          action={<Button block>{t("ride.payNow")}</Button>}
        />
        <SkeletonCard />
        <PriceSummary route={short} price={{ ...ready, minutesLeft: 14 }} />
        <PriceSummary route={short} price={{ ...ready, minutesLeft: 2 }} />
        <PriceSummary route={short} price={{ status: "expired", onRecalculate: noop }} />
        <PriceSummary route={short} price={{ status: "loading" }} />
        <PriceSummary route={short} price={{ status: "error", onRetry: noop, onRequestQuote: noop }} />
        <div className="grid gap-3">
          <DocumentRow kind="invoice" title={t("documents.invoice", { number: "2027-0042" })} detail={format.dateLong("2027-01-15")} amount={format.money(6000)} onDownload={noop} />
          <DocumentRow kind="receipt" title={t("documents.receipt", { ref: "EG-1042" })} detail={t("documents.receiptText", { date: format.dateLong("2027-01-15") })} onDownload={noop} />
        </div>
      </div>
      <ConfirmationPanel
        tone="warning"
        title={t("ride.received")}
        badges={
          <>
            <RideStatus status="pending" />
            <PaymentStatus status="notDue" />
          </>
        }
        rows={[
          { label: t("ride.reference"), value: "EG-1047" },
          { label: t("ride.ride"), value: <RouteLabel {...short} /> },
          { label: t("ride.pickup"), value: format.dateTimeNumeric("2027-01-15T13:00:00Z") },
          { label: t("ride.amount"), value: format.money(6000), strong: true },
        ]}
        next={t("ride.next.pending")}
        actions={
          <>
            <Button>{t("ride.view")}</Button>
            <Button variant="quiet">{t("ride.withdraw")}</Button>
          </>
        }
      />
      <DataTable
        caption={t("account.rides")}
        rows={sorted}
        rowKey={(item) => item.ref}
        sort={sort}
        onSort={setSort}
        selected="EG-1047"
        columns={[
          { key: "ref", header: t("ride.reference"), cell: (item) => item.ref },
          { key: "pickupAt", header: t("ride.pickup"), cell: (item) => format.dateTimeNumeric(item.pickupAt), sortable: true },
          { key: "status", header: t("ride.statusLabel"), cell: (item) => <RideStatus status={item.status} /> },
          { key: "cents", header: t("ride.amount"), cell: (item) => format.money(item.cents), align: "right", sortable: true },
        ]}
        card={(item) => (
          <Card className="grid gap-2">
            <p className="font-semibold">{item.ref}</p>
            <div>
              <RideStatus status={item.status} />
            </div>
            <dl>
              <DetailRow label={t("ride.pickup")}>{format.dateTimeNumeric(item.pickupAt)}</DetailRow>
              <DetailRow label={t("ride.amount")}>{format.money(item.cents)}</DetailRow>
            </dl>
          </Card>
        )}
      />
      <Pagination page={page} total={3} onChange={setPage} />
    </Section>
  );
}

function Feedback() {
  const t = useTranslations("feedback");
  const common = useTranslations("common");
  const toast = useToast();
  const [dialog, setDialog] = useState(false);
  const [drawer, setDrawer] = useState(false);
  return (
    <Section id="meldingen" title="Feedback">
      <div className="grid gap-3 md:grid-cols-2">
        <Alert title={t("confirmEach")}>{t("confirmEachText")}</Alert>
        <Alert tone="success" title={t("saved")}>
          {t("savedText")}
        </Alert>
        <Alert tone="warning" title={t("expiring")}>
          {t("expiringText")}
        </Alert>
        <Alert tone="danger" title={t("saveFailed")}>
          {t("saveFailedText")}
        </Alert>
        <NotificationItem state="new" title={t("newRequest", { ref: "EG-1047" })} detail={<RouteLabel from="Baarn" to="Utrecht" />} />
        <NotificationItem state="failed" title={t("mailFailed", { ref: "EG-1042" })} detail={t("mailFailedText")} />
      </div>
      <div className={row}>
        <Button variant="danger" onClick={() => setDialog(true)}>
          {t("cancelReturnAction")}
        </Button>
        <Button variant="secondary" onClick={() => setDrawer(true)}>
          {t("proposeTime")}
        </Button>
        <Button variant="secondary" onClick={() => toast({ message: t("draftSaved") })}>
          {common("show")}
        </Button>
      </div>
      <Dialog
        open={dialog}
        onOpenChange={setDialog}
        tone="danger"
        title={t("cancelReturn")}
        actions={
          <>
            <Button variant="danger" onClick={() => setDialog(false)}>
              {t("cancelReturnAction")}
            </Button>
            <Button variant="secondary" onClick={() => setDialog(false)}>
              {t("keepReturn")}
            </Button>
          </>
        }
      >
        {t("cancelReturnText")}
      </Dialog>
      <Drawer open={drawer} onOpenChange={setDrawer} title={t("rideTitle", { ref: "EG-1042" })} actions={<Button>{t("proposeTime")}</Button>}>
        <Alert tone="warning" title={t("timeNeedsConsent")}>
          {t("timeNeedsConsentText")}
        </Alert>
      </Drawer>
    </Section>
  );
}

function Navigation() {
  const t = useTranslations();
  const admin = useAdminNav();
  const account = useAccountNav();
  return (
    <Section id="navigatie" title={t("nav.menu")}>
      <Breadcrumbs items={[{ href: "#home", label: t("nav.home") }, { href: "#ritten", label: t("nav.myRides") }]} current="EG-1042" />
      <div>
        <AccountMenu
          name="Voorbeeldnaam"
          email="naam@voorbeeld.nl"
          trigger={
            <Button variant="secondary">
              <span className="flex items-center gap-2">
                {t("nav.account")}
                <ChevronDown aria-hidden className="size-4" />
              </span>
            </Button>
          }
          items={[
            { href: "#ritten", label: t("nav.myRides") },
            { label: t("nav.signOut"), icon: LogOut, onSelect: noop },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <Sidebar label={t("admin.navigation")} items={admin} current="#a-agenda" />
        <Sidebar label={`${t("admin.navigation")} 2`} items={admin} current="#a-agenda" compact />
        <div className="w-full max-w-md">
          <BottomNav label={t("account.navigation")} items={account} current="#k-ritten" />
        </div>
      </div>
    </Section>
  );
}

function States() {
  const t = useTranslations();
  const states: PanelState[] = ["empty", "noResults", "error", "offline", "signedOut", "forbidden", "notFound", "received", "loading"];
  return (
    <Section id="toestanden" title="States">
      <div className={grid}>
        {states.map((state) => (
          <StatePanel key={state} state={state} headingLevel="h3" actions={state === "error" ? <Button>{t("common.retry")}</Button> : state === "noResults" ? <Button variant="secondary">{t("states.noResults.action")}</Button> : undefined} />
        ))}
      </div>
    </Section>
  );
}
