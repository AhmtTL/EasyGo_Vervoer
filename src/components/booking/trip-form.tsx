"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import { AddressAutocomplete, type PlaceOption } from "@/components/patterns/address-autocomplete";
import { StopList } from "@/components/patterns/stop-list";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox, Stepper } from "@/components/ui/choice";
import { Alert } from "@/components/ui/feedback";
import { Card } from "@/components/ui/surface";
import { checkTrip, MAX_RIDES, MAX_STOPS, type TripIssue, type TripLimits } from "@/domain/trip";
import type { TripPreview } from "@/server/trips";
import { DateTimeFields } from "./date-time";
import { emptyDraft, newPoint, newRide, readDraft, returnOf, saveDraft, toTrip, useDraft, type DraftPoint, type DraftRide } from "./draft";
import { PricePanel, type PricePanelState } from "./price-panel";
import { searchPlaces } from "./search";

const QUOTE = "/contact?onderwerp=quote";
type Problems = (field: TripIssue["field"]) => string | undefined;

/** Taslağı, denetimi ve duyurulacak hataları iki form için birlikte yönetir. */
function useTrip(limits: TripLimits) {
  const t = useTranslations();
  const draft = useDraft();
  const [issues, setIssues] = useState<TripIssue[]>([]);
  const rides = (draft ?? emptyDraft).rides;
  const check = (next: DraftRide[]) => checkTrip(toTrip(next), limits, new Date());
  return {
    rides,
    issues,
    setIssues,
    check,
    change(next: DraftRide[]) {
      saveDraft({ rides: next });
      if (issues.length) setIssues(check(next));
    },
    problems:
      (ride: number): Problems =>
      (field) => {
        // Fazla yolcu, gönderme beklenmeden hemen söylenir.
        const issue = field === "passengers" ? rides[ride]!.passengers > limits.capacity && ({ problem: "CAPACITY" } as const) : issues.find((item) => item.ride === ride && item.field === field);
        if (!issue) return undefined;
        return issue.problem === "CAPACITY" ? t("forms.passengersTooMany", { count: limits.capacity }) : t(`trip.problems.${issue.problem}`);
      },
  };
}

interface FormProps {
  limits: TripLimits;
  popular: PlaceOption[];
}

/** Ana sayfadaki kısa form. Girilenler sekmede saklanır ve rezervasyon sayfasında aynen görünür. */
export function HomeTripForm({ limits, popular }: FormProps) {
  const t = useTranslations("trip");
  const site = useTranslations("site");
  const router = useRouter();
  const { rides, issues, setIssues, check, change, problems } = useTrip(limits);
  const first = rides[0]!;
  const hasReturn = rides[1]?.kind === "RETURN";
  const open = (calculate: boolean) => {
    saveDraft({ rides, calculate });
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
      <RideFields key={first.key} ride={first} onChange={(ride) => change(rides.map((item, index) => (index ? item : ride)))} limits={limits} popular={popular} problems={problems(0)} />
      <Checkbox label={t("withReturn")} checked={hasReturn} onChange={() => change(hasReturn ? [first, ...rides.slice(2)] : [first, returnOf(first), ...rides.slice(1)].slice(0, MAX_RIDES))} />
      <div>
        <Button
          variant="quiet"
          icon={Plus}
          className="-ml-3"
          disabled={rides.length >= MAX_RIDES}
          onClick={() => {
            saveDraft({ rides: [...rides, newRide("EXTRA", undefined, first.passengers)] });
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
export function TripForm({ limits, popular, destination }: FormProps & { destination?: PlaceOption }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const { rides, issues, setIssues, check, change, problems } = useTrip(limits);
  const { submit, pending, error } = useSubmit();
  const [preview, setPreview] = useState<TripPreview & { attribution: boolean }>();
  const [failed, setFailed] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  // Yanıt beklerken rota değişirse eski fiyat gösterilmez.
  const turn = useRef(0);

  const update = (next: DraftRide[]) => {
    turn.current += 1;
    setPreview(undefined);
    setFailed(false);
    change(next);
  };
  const calculate = async () => {
    const trip = readDraft().rides;
    const found = check(trip);
    setIssues(found);
    setPreview(undefined);
    setFailed(false);
    if (found.length) {
      top.current?.scrollIntoView({ block: "start" });
      return;
    }
    const mine = ++turn.current;
    const result = await submit<TripPreview & { attribution: boolean }>({ method: "POST", path: "/trips/preview", body: { locale: locale.toUpperCase(), rides: toTrip(trip) } });
    if (mine !== turn.current) return;
    if (result) setPreview(result);
    else setFailed(true);
  };

  // Ana sayfadan gelen hesap isteği ve "Schiphol'e git" bağlantısı bir kez uygulanır.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const draft = readDraft();
    if (destination) {
      const [first, ...rest] = draft.rides;
      saveDraft({ rides: [{ ...first!, points: [...first!.points.slice(0, -1), newPoint({ place: destination, text: destination.label })] }, ...rest] });
      window.history.replaceState(null, "", "/reserveren");
    } else if (draft.calculate) {
      saveDraft({ rides: draft.rides });
      setTimeout(() => void calculate());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız ilk açılışta
  }, []);

  const shown = error?.issues && failed ? error.issues : issues;
  const problemsOf = (ride: number): Problems => {
    const own = problems(ride);
    return (field) => {
      const issue = failed && error?.issues?.find((item) => item.ride === ride && item.field === field);
      return issue && issue.problem !== "CAPACITY" ? t(`trip.problems.${issue.problem}`) : own(field);
    };
  };
  const state: PricePanelState = pending ? { status: "loading" } : preview ? { status: "ready", preview } : failed && !error?.issues ? { status: "error", code: error?.code } : { status: "idle" };
  const title = (ride: DraftRide, index: number) =>
    ride.kind === "RETURN" ? t("trip.return") : ride.kind === "EXTRA" ? t("trip.extra", { number: rides.slice(0, index + 1).filter((item) => item.kind === "EXTRA").length }) : rides.length > 1 ? t("trip.outward") : t("trip.out");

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
        {rides.map((ride, index) => (
          <Card key={ride.key} className="grid gap-4 md:p-7">
            <div className="flex min-h-12 items-center justify-between gap-3">
              <h2 className="text-section">{title(ride, index)}</h2>
              {index > 0 && <IconButton icon={Trash2} label={t("trip.removeRide", { name: title(ride, index) })} onClick={() => update(rides.filter((item, at) => at !== index && !(at === index + 1 && item.kind === "RETURN")))} />}
            </div>
            <RideFields
              key={ride.key}
              ride={ride}
              onChange={(next) => update(rides.map((item) => (item.key === ride.key ? next : item)))}
              limits={limits}
              popular={popular}
              problems={problemsOf(index)}
              onRequestQuote={() => router.push(QUOTE)}
            />
          </Card>
        ))}
        {rides.length < MAX_RIDES && (
          <div className="grid gap-3 md:flex">
            {rides.at(-1)!.kind !== "RETURN" && (
              <Button variant="secondary" onClick={() => update([...rides, returnOf(rides.at(-1)!)])}>
                {t("trip.addReturn")}
              </Button>
            )}
            <Button variant="secondary" onClick={() => update([...rides, newRide("EXTRA", undefined, rides[0]!.passengers)])}>
              {t("trip.addRide")}
            </Button>
          </div>
        )}
        {state.status === "idle" && (
          <Button type="submit" variant="accent" block>
            {t("actions.calculate")}
          </Button>
        )}
      </form>
      <PricePanel state={state} onRetry={() => void calculate()} quoteHref={QUOTE} />
    </div>
  );
}

interface RideFieldsProps {
  ride: DraftRide;
  onChange: (ride: DraftRide) => void;
  limits: TripLimits;
  popular: PlaceOption[];
  problems: Problems;
  onRequestQuote?: () => void;
}

function RideFields({ ride, onChange, limits, popular, problems, onRequestQuote }: RideFieldsProps) {
  const t = useTranslations();
  const locale = useLocale();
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
        onText={(text) => setPoint(point.key, { text, place: undefined })}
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
      <DateTimeFields value={ride} onChange={({ date, time, occurrence }) => onChange({ ...ride, date, time, occurrence })} limits={limits} errors={{ date: problems("date"), time: problems("time") }} />
      {/* Sınırın bir üstüne çıkılabilir; böylece teklif yolu açıklanır. */}
      <Stepper label={t("forms.passengers")} value={ride.passengers} max={limits.capacity + 1} onChange={(passengers) => onChange({ ...ride, passengers })} hint={t("forms.passengersMax", { count: limits.capacity })} error={problems("passengers")} />
    </div>
  );
}
