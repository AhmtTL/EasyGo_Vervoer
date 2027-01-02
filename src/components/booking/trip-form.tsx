"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { AddressAutocomplete, type PlaceOption } from "@/components/patterns/address-autocomplete";
import { RouteLabel } from "@/components/patterns/ride";
import { StopList } from "@/components/patterns/stop-list";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox, Stepper } from "@/components/ui/choice";
import { Segmented } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Card } from "@/components/ui/surface";
import { toLocal } from "@/domain/local-time";
import { checkTrip, MAX_RIDES, MAX_STOPS, type TripIssue, type TripLimits } from "@/domain/trip";
import { useFormat } from "@/i18n/use-format";
import { ArrivalNotice } from "./airport";
import { DateTimeFields } from "./date-time";
import { emptyDraft, newPoint, newRide, readDraft, repeatOf, returnOf, saveRides, toTrip, useDraft, type DraftPoint, type DraftRide } from "./draft";
import { PricePanel, QUOTE_REQUEST } from "./price-panel";
import { searchPlaces } from "./search";
import { useQuote } from "./use-quote";

type IssueOf = (field: TripIssue["field"]) => TripIssue | undefined;

/** Havalimanına gidişte varış saati sorulur. Anlamı değişen saat silinir; yolcu yeniden seçer. */
const withArrival = (rides: DraftRide[], airportId?: string): DraftRide[] =>
  rides.map((ride) => {
    const arrival = airportId !== undefined && ride.points.at(-1)!.place?.id === airportId;
    return arrival === Boolean(ride.arrival) ? ride : { ...ride, arrival: arrival || undefined, time: "", occurrence: undefined };
  });

/** Taslağı, denetimi ve duyurulacak hataları iki form için birlikte yönetir. */
function useTrip(limits: TripLimits, airportId?: string) {
  const t = useTranslations();
  const draft = useDraft();
  const [issues, setIssues] = useState<TripIssue[]>([]);
  const rides = (draft ?? emptyDraft).rides;
  const check = (next: DraftRide[]) => checkTrip(toTrip(next), limits, new Date());
  return {
    draft,
    rides,
    issues,
    setIssues,
    check,
    change(next: DraftRide[]) {
      const ready = withArrival(next, airportId);
      saveRides(ready);
      if (issues.length) setIssues(check(ready));
    },
    /** Fazla yolcu, gönderme beklenmeden hemen söylenir. */
    issueOf:
      (ride: number, found = issues): IssueOf =>
      (field) =>
        field === "passengers" ? (rides[ride]!.passengers > limits.capacity ? { ride, field, problem: "CAPACITY" } : undefined) : found.find((item) => item.ride === ride && item.field === field),
    text: (issue: TripIssue | undefined) => {
      if (!issue) return undefined;
      if (issue.problem === "CAPACITY") return t("forms.passengersTooMany", { count: limits.capacity });
      return t(`trip.problems.${issue.problem}`);
    },
  };
}
type Trip = ReturnType<typeof useTrip>;

interface FormProps {
  limits: TripLimits;
  popular: PlaceOption[];
  /** Havalimanının yer kimliği; varışı buysa saat sorusu değişir. */
  airportId?: string;
}

/** Ana sayfadaki kısa form. Girilenler sekmede saklanır ve rezervasyon sayfasında aynen görünür. */
export function HomeTripForm({ limits, popular, airportId }: FormProps) {
  const t = useTranslations("trip");
  const site = useTranslations("site");
  const router = useRouter();
  const trip = useTrip(limits, airportId);
  const { rides, issues, setIssues, check, change } = trip;
  const first = rides[0]!;
  const hasReturn = rides[1]?.kind === "RETURN";
  const open = (calculate: boolean) => {
    saveRides(rides, calculate);
    router.push("/reserveren");
  };
  return (
    <form
      noValidate
      aria-label={t("plan")}
      className="grid gap-4 rounded-panel border border-hairline bg-surface p-5 shadow-dialog md:p-7"
      onSubmit={(event) => {
        event.preventDefault();
        // Dönüşün saati sonraki sayfada girilir; burada yalnız görünen yolculuk denetlenir.
        const found = check(rides.slice(0, 1));
        setIssues(found);
        if (found.length === 0) open(true);
      }}
    >
      <h2 className="text-section">{t("plan")}</h2>
      {issues.some((issue) => issue.ride === 0) && <Alert tone="danger" live title={t("check", { count: issues.filter((issue) => issue.ride === 0).length })} />}
      <RideFields key={first.key} ride={first} onChange={(ride) => change(rides.map((item, index) => (index ? item : ride)))} limits={limits} popular={popular} issueOf={trip.issueOf(0)} text={trip.text} />
      <Checkbox label={t("withReturn")} checked={hasReturn} onChange={() => change(hasReturn ? [first, ...rides.slice(2)] : [first, returnOf(first), ...rides.slice(1)].slice(0, MAX_RIDES))} />
      <div>
        <Button
          variant="quiet"
          icon={Plus}
          className="-ml-3"
          disabled={rides.length >= MAX_RIDES}
          onClick={() => {
            change([...rides, newRide("EXTRA", undefined, first.passengers)]);
            router.push("/reserveren");
          }}
        >
          {t("addRide")}
        </Button>
      </div>
      <Button type="submit" variant="accent" block>
        {site("calculate")}
      </Button>
      <p className="text-center text-label text-muted">{t("free")}</p>
    </form>
  );
}

/** F13 rota adımı. Fiyat yalnız sunucudan gelir; rota yoksa tutar yerine teklif yolu gösterilir. */
export function TripForm({ limits, popular, airportId, toAirport }: FormProps & { toAirport?: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const trip = useTrip(limits, airportId);
  const { draft, rides, issues, setIssues, check } = trip;
  const quote = useQuote();
  const top = useRef<HTMLDivElement>(null);
  // Üç ve daha çok yolculukta tamamlananlar özetlenir; düzenlenen açık kalır.
  const [editing, setEditing] = useState<string>();
  const [removing, setRemoving] = useState<number>();

  const update = (next: DraftRide[]) => {
    quote.reset();
    trip.change(next);
  };
  const calculate = async () => {
    const now = withArrival(readDraft().rides, airportId);
    const found = check(now);
    setIssues(found);
    quote.reset();
    if (found.length === 0) setEditing(undefined);
    if (found.length || !(await quote.calculate())) top.current?.scrollIntoView({ block: "start" });
  };

  // Ana sayfadan gelen hesap isteği ve "Schiphol'e git" bağlantısı bir kez uygulanır.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const stored = readDraft();
    const airport = toAirport && popular.find((place) => place.id === airportId);
    if (airport) {
      const [first, ...rest] = stored.rides;
      saveRides(withArrival([{ ...first!, points: [...first!.points.slice(0, -1), newPoint({ place: airport, text: airport.label })] }, ...rest], airportId));
      window.history.replaceState(null, "", "/reserveren");
    } else if (stored.calculate) {
      setTimeout(() => void calculate());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız ilk açılışta
  }, []);

  const shown = quote.error?.issues ?? issues;
  const offer = draft?.quote;
  const title = (ride: DraftRide, index: number) =>
    ride.kind === "RETURN" ? t("trip.return") : ride.kind === "EXTRA" ? t("trip.extra", { number: rides.slice(0, index + 1).filter((item) => item.kind === "EXTRA").length }) : rides.length > 1 ? t("trip.outward") : t("trip.out");
  const change = (ride: DraftRide, next: DraftRide) => {
    setEditing(ride.key);
    update(rides.map((item) => (item.key === ride.key ? next : item)));
  };
  /** Ek yolculuk silinince ona bağlı dönüş de silinir. */
  const withReturn = (index: number) => rides[index + 1]?.kind === "RETURN";
  const remove = (index: number) => update(rides.filter((item, at) => at !== index && !(at === index + 1 && item.kind === "RETURN")));
  const nameOf = (point: { id: string | null; label: string }) => popular.find((place) => place.id === point.id)?.label ?? point.label;
  const complete = (index: number) => check(rides).every((issue) => issue.ride !== index) && shown.every((issue) => issue.ride !== index);

  return (
    <div ref={top} className="grid scroll-mt-4 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <form
        id="rit"
        noValidate
        aria-label={t("trip.title")}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void calculate();
        }}
      >
        {shown.length > 0 && (
          <Alert tone="danger" live title={t("trip.check", { count: shown.length })}>
            {t("trip.kept")}
          </Alert>
        )}
        {rides.map((ride, index) => {
          const name = title(ride, index);
          const ends = [ride.points[0]!, ride.points.at(-1)!].map(({ place }) => place?.id);
          if (rides.length > 2 && editing !== ride.key && complete(index)) {
            return (
              <Card key={ride.key} className="grid gap-2 md:p-7">
                <h2 className="text-section">{name}</h2>
                <RideSummary ride={ride} nameOf={nameOf} />
                <div className="-ml-3 flex flex-wrap gap-x-2">
                  <Button variant="quiet" aria-label={`${name}: ${t("booking.change")}`} onClick={() => setEditing(ride.key)}>
                    {t("booking.change")}
                  </Button>
                  <Button variant="quiet" aria-label={`${name}: ${t("trip.repeat")}`} disabled={rides.length >= MAX_RIDES} onClick={() => update([...rides, repeatOf(ride)])}>
                    {t("trip.repeat")}
                  </Button>
                  {index > 0 && (
                    <Button variant="quiet" aria-label={t("trip.removeRide", { name })} onClick={() => setRemoving(index)}>
                      {t("trip.remove")}
                    </Button>
                  )}
                </div>
              </Card>
            );
          }
          const offered = offer?.rides[index];
          return (
            <Card key={ride.key} className="grid gap-4 md:p-7">
              <div className="flex min-h-12 items-center justify-between gap-3">
                <h2 className="text-section">{name}</h2>
                {index > 0 && <IconButton icon={Trash2} label={t("trip.removeRide", { name })} onClick={() => (ride.points.some((point) => point.text) ? setRemoving(index) : remove(index))} />}
              </div>
              {rides.length === 1 && airportId && ends.includes(airportId) && (
                <Segmented
                  label={t("booking.direction")}
                  value={ends[1] === airportId ? "to" : "from"}
                  onChange={() => change(ride, { ...ride, points: ride.points.map((point) => newPoint(point)).reverse() })}
                  options={[
                    { value: "to", label: t("booking.toAirport") },
                    { value: "from", label: t("booking.fromAirport") },
                  ]}
                />
              )}
              <RideFields key={ride.key} ride={ride} onChange={(next) => change(ride, next)} limits={limits} popular={popular} airportId={airportId} issueOf={trip.issueOf(index, shown)} text={trip.text} onRequestQuote={() => router.push(QUOTE_REQUEST)} />
              {offered && <ArrivalNotice ride={offered} />}
              {rides.length > 2 && (
                <Button
                  variant="secondary"
                  className="justify-self-start"
                  onClick={() => {
                    setIssues(check(rides).filter((issue) => issue.ride === index));
                    setEditing(undefined);
                  }}
                >
                  {t("trip.saveRide")}
                </Button>
              )}
            </Card>
          );
        })}
        {rides.length < MAX_RIDES && (
          <div className="grid gap-3 md:flex md:flex-wrap">
            {rides.at(-1)!.kind !== "RETURN" && (
              <Button variant="secondary" onClick={() => update([...rides, returnOf(rides.at(-1)!)])}>
                {t("trip.addReturn")}
              </Button>
            )}
            <Button variant="secondary" onClick={() => update([...rides, newRide("EXTRA", undefined, rides[0]!.passengers)])}>
              {t("trip.addRide")}
            </Button>
            {rides.length < 3 && complete(rides.length - 1) && (
              <Button variant="secondary" onClick={() => update([...rides, repeatOf(rides.at(-1)!)])}>
                {t("trip.repeat")}
              </Button>
            )}
          </div>
        )}
        {!offer && !quote.pending && (!quote.error || quote.error.issues) && (
          <Button type="submit" variant="accent" block>
            {t("actions.calculate")}
          </Button>
        )}
      </form>
      <PricePanel quote={offer} pending={quote.pending} error={quote.error?.issues ? undefined : quote.error} onCalculate={() => void calculate()} nameOf={nameOf} />
      <Dialog
        open={removing !== undefined}
        onOpenChange={(open) => !open && setRemoving(undefined)}
        tone="danger"
        title={removing !== undefined && rides[removing] ? t("trip.removeTitle", { name: title(rides[removing], removing) }) : ""}
        actions={
          <>
            <Button
              variant="danger"
              onClick={() => {
                remove(removing!);
                setRemoving(undefined);
              }}
            >
              {t("trip.removeConfirm")}
            </Button>
            <Button variant="secondary" onClick={() => setRemoving(undefined)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        {removing !== undefined && (withReturn(removing) ? t("trip.removeWithReturn") : t("trip.removeText"))}
      </Dialog>
    </div>
  );
}

export function RideSummary({ ride, nameOf }: { ride: DraftRide; nameOf: (point: { id: string | null; label: string }) => string }) {
  const t = useTranslations();
  const format = useFormat();
  const text = ({ place, text: typed }: DraftPoint) => (place ? nameOf(place) : typed || t("trip.unknown"));
  const moment = [ride.date && format.dateFull(ride.date), ride.time].filter(Boolean).join(" · ") || t("trip.unknown");
  return (
    <div>
      <p className="font-semibold">
        <RouteLabel from={text(ride.points[0]!)} to={text(ride.points.at(-1)!)} />
      </p>
      <p className="text-label text-muted">
        {ride.arrival ? `${t("dateTime.arrivalTime")}: ${moment}` : moment}
        {ride.points.length > 2 && ` · ${t("trip.withStops", { count: ride.points.length - 2 })}`}
      </p>
    </div>
  );
}

/** Gösterim açıksa o günün uygun saatleri. Yanıt alınamazsa bütün dilimler kalır; sunucu yine denetler. */
function useFreeTimes(ride: DraftRide, limits: TripLimits): string[] | undefined {
  const locale = useLocale();
  const [found, setFound] = useState<{ key: string; times: string[] }>();
  const points = ride.points.map((point) => point.place?.id);
  const ready = limits.showAvailability && !ride.arrival && ride.date && ride.passengers <= limits.capacity && points.every(Boolean);
  const key = ready ? JSON.stringify({ locale: locale.toUpperCase(), points, date: ride.date, passengers: ride.passengers }) : "";
  useEffect(() => {
    if (!key) return;
    const stop = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/v1/availability", { method: "POST", headers: { "content-type": "application/json" }, body: key, signal: stop.signal });
        const body = (await response.json()) as { visible?: boolean; starts?: string[] };
        if (response.ok && body.visible) setFound({ key, times: [...new Set(body.starts!.map((at) => toLocal(at).time))] });
      } catch {
        // Yanıt yoksa bütün dilimler gösterilir.
      }
    })();
    return () => stop.abort();
  }, [key]);
  return key && found?.key === key ? found.times : undefined;
}

interface RideFieldsProps {
  ride: DraftRide;
  onChange: (ride: DraftRide) => void;
  limits: TripLimits;
  popular: PlaceOption[];
  airportId?: string;
  issueOf: IssueOf;
  text: Trip["text"];
  onRequestQuote?: () => void;
}

export function RideFields({ ride, onChange, limits, popular, airportId, issueOf, text, onRequestQuote }: RideFieldsProps) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const problems = (field: TripIssue["field"]) => text(issueOf(field));
  const earliest = issueOf("time")?.earliest;
  const proposal = earliest ? toLocal(earliest) : undefined;
  const fromAirport = Boolean(airportId) && ride.points[0]!.place?.id === airportId;
  const free = useFreeTimes(ride, limits);
  const { points } = ride;
  const last = points.length - 1;
  const stops = points.slice(1, last);
  // Popüler yerin adı dil değişince yeni dilde yazılır; adresler her dilde aynıdır.
  const translated = (place: PlaceOption | undefined) => popular.find((item) => item.id === place?.id) ?? place;
  const setPoint = (key: string, next: Partial<DraftPoint>) => onChange({ ...ride, points: points.map((point) => (point.key === key ? { ...point, ...next } : point)) });
  const address = (index: number, label: string) => {
    const point = points[index]!;
    return (
      <AddressAutocomplete
        key={point.key}
        label={label}
        value={translated(point.place)}
        initialText={point.text}
        onText={(typed) => setPoint(point.key, { text: typed, place: undefined })}
        onChange={(place) => place && setPoint(point.key, { place, text: place.label })}
        popular={popular}
        search={searchPlaces(locale)}
        onRequestQuote={onRequestQuote}
        error={problems(`point.${index}`)}
      />
    );
  };
  const open = stops.findIndex((point) => !point.place);
  const chosen = stops.flatMap((point, index) => (point.place ? [{ id: point.key, label: [translated(point.place)!.label, translated(point.place)!.detail].filter(Boolean).join(", "), error: problems(`point.${index + 1}`), point }] : []));
  const withStops = (next: DraftPoint[]) => onChange({ ...ride, points: [points[0]!, ...next, points[last]!] });
  return (
    <div className="grid gap-4">
      {address(0, t("address.pickup"))}
      {chosen.length > 0 && <StopList stops={chosen} onChange={(next) => withStops([...next.map((item) => item.point), ...stops.filter((point) => !point.place)])} />}
      {open >= 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          {address(open + 1, `${t("address.stop")} ${open + 1}`)}
          <IconButton icon={Trash2} label={t("trip.removeStop")} className="mt-6" onClick={() => withStops(stops.filter((_, index) => index !== open))} />
        </div>
      )}
      {address(last, t("address.destination"))}
      {open < 0 && stops.length < MAX_STOPS && (
        <div>
          <Button variant="quiet" icon={Plus} className="-ml-3" onClick={() => withStops([...stops, newPoint()])}>
            {t("trip.addStop")}
          </Button>
        </div>
      )}
      {ride.arrival && <p className="font-semibold">{t("booking.arrivalQuestion")}</p>}
      {fromAirport && <p className="rounded-field bg-info-soft px-3 py-2.5 text-label">{t("booking.meeting", { place: translated(points[0]!.place)!.detail })}</p>}
      <DateTimeFields arrival={ride.arrival} free={free} value={ride} onChange={({ date, time, occurrence }) => onChange({ ...ride, date, time, occurrence })} limits={limits} errors={{ date: problems("date"), time: proposal ? `${problems("time")} ${t("trip.orLater", { time: proposal.date === ride.date ? proposal.time : `${format.dateNumeric(proposal.date)} ${proposal.time}` })}` : problems("time") }} />
      {proposal && (
        <Button variant="secondary" className="justify-self-start" onClick={() => onChange({ ...ride, ...proposal, occurrence: undefined })}>
          {t("trip.choose", { time: proposal.date === ride.date ? proposal.time : `${format.dateNumeric(proposal.date)} ${proposal.time}` })}
        </Button>
      )}
      {/* Sınırın bir üstüne çıkılabilir; böylece teklif yolu açıklanır. */}
      <Stepper label={t("forms.passengers")} value={ride.passengers} max={limits.capacity + 1} onChange={(passengers) => onChange({ ...ride, passengers })} hint={t("forms.passengersMax", { count: limits.capacity })} error={problems("passengers")} />
    </div>
  );
}
