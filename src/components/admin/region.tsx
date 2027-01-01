"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { AddressAutocomplete } from "@/components/patterns/address-autocomplete";
import { searchPlaces } from "@/components/booking/search";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Switch } from "@/components/ui/choice";
import { Alert } from "@/components/ui/feedback";
import { TextArea, TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import type { VerifiedLocation } from "@/integrations/locations";
import type { AreaView, PlaceView } from "@/server/operations";
import { OpenLink } from "./record-card";
import { useSubmit } from "./use-submit";

const PAGE = "/admin/settings/areas";
const LOCALES = ["NL", "EN", "TR"] as const;

export function RegionReview({ revision, value }: { revision: number; value: boolean }) {
  const t = useTranslations("region");
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  const save = async (reviewOutOfRegion: boolean) => {
    if (!(await submit({ method: "PUT", path: "/admin/region-review", body: { reviewOutOfRegion }, revision }))) return;
    toast({ message: t("saved") });
    router.refresh();
  };
  return (
    <>
      <Switch label={t("review")} checked={value} saving={pending} onChange={save} />
      {message && <Alert tone="danger" live title={message} />}
    </>
  );
}

export function PlaceList({ places }: { places: PlaceView[] }) {
  const t = useTranslations();
  const locale = useLocale().toUpperCase() as (typeof LOCALES)[number];
  const router = useRouter();
  const { submit, pending, message } = useSubmit();
  const move = async (id: string, direction: "up" | "down") => {
    if (await submit({ method: "POST", path: `/admin/popular-places/${id}/move`, body: { direction } })) router.refresh();
  };
  return (
    <>
      {message && <Alert tone="danger" live title={message} />}
      <ol className="divide-y divide-hairline">
        {places.map((place, index) => {
          const name = place.names[locale];
          return (
            <li key={place.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-48 flex-1">
                <p className="font-semibold break-words">{name}</p>
                <p className="break-words text-muted">{place.address}</p>
                <p className="text-label text-muted">
                  {t("region.visible")}: {t(place.active ? "common.yes" : "common.no")}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <IconButton icon={ArrowUp} label={`${name}: ${t("common.up")}`} disabled={pending || index === 0} onClick={() => move(place.id, "up")} />
                <IconButton icon={ArrowDown} label={`${name}: ${t("common.down")}`} disabled={pending || index === places.length - 1} onClick={() => move(place.id, "down")} />
                <OpenLink href={`${PAGE}/places/${place.id}`} name={name} />
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** Okunamayan koordinat undefined kalır ve sunucuda hata olur; yalnız boş alan null'dır. */
const coordinate = (text: string) => {
  if (!text.trim()) return null;
  const value = Number(text.trim().replace(",", "."));
  return Number.isFinite(value) ? value : undefined;
};

export function PlaceForm({ place }: { place?: PlaceView }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const decimal = (value: number | null | undefined) => (value == null ? "" : String(value).replace(".", locale === "en" ? "." : ","));
  const [values, setValues] = useState({
    address: place?.address ?? "",
    settlementCode: place?.settlementCode ?? null,
    latitude: decimal(place?.latitude),
    longitude: decimal(place?.longitude),
    active: place?.active ?? false,
    names: place?.names ?? { NL: "", EN: "", TR: "" },
    points: { NL: place?.meetingPoints.NL ?? "", EN: place?.meetingPoints.EN ?? "", TR: place?.meetingPoints.TR ?? "" },
  });
  const change = (next: Partial<typeof values>) => setValues({ ...values, ...next });
  /** Seçilen adresin konumu sunucudan okunur; elle yazılan koordinatın yerleşimi bilinmez. */
  const fill = async (id: string) => {
    const response = await fetch(`/api/v1/locations/${encodeURIComponent(id)}`).catch(() => undefined);
    if (!response?.ok) return toast({ kind: "error", message: t("errors.LOCATIONS_UNAVAILABLE") });
    const { location } = (await response.json()) as { location: VerifiedLocation };
    change({ address: [location.label, location.detail].filter(Boolean).join(", "), settlementCode: location.settlementCode, latitude: decimal(location.latitude), longitude: decimal(location.longitude) });
  };
  const save = async () => {
    const { points, latitude, longitude, ...rest } = values;
    const body = { ...rest, meetingPoints: points, latitude: coordinate(latitude), longitude: coordinate(longitude) };
    const result = await submit(place ? { method: "PUT", path: `/admin/popular-places/${place.id}`, body, revision: place.revision } : { method: "POST", path: "/admin/popular-places", body });
    if (!result) return;
    toast({ message: t("region.placeSaved") });
    router.push(PAGE);
    router.refresh();
  };
  const language = (code: (typeof LOCALES)[number]) => t(`region.languages.${code}`);
  return (
    <form
      noValidate
      className="grid max-w-3xl gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {message && !error?.field && <Alert tone="danger" live title={message} />}
      <Card className="grid gap-4">
        <div>
          <AddressAutocomplete
            label={t("region.lookup")}
            value={undefined}
            popular={[]}
            search={async (query, signal) => (await searchPlaces(locale)(query, signal)).filter((item) => !item.popular)}
            onChange={(chosen) => chosen && void fill(chosen.id)}
          />
          <p className="mt-1 text-label text-muted">{t("region.lookupHint")}</p>
        </div>
        <TextField label={t("region.address")} maxLength={200} value={values.address} error={fieldError("address")} onChange={(event) => change({ address: event.target.value })} />
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label={t("region.latitude")} inputMode="decimal" maxLength={12} value={values.latitude} error={fieldError("latitude")} onChange={(event) => change({ latitude: event.target.value, settlementCode: null })} />
          <TextField label={t("region.longitude")} inputMode="decimal" maxLength={12} value={values.longitude} error={fieldError("longitude")} onChange={(event) => change({ longitude: event.target.value, settlementCode: null })} />
        </div>
        <p className="text-muted">{t("region.positionHint")}</p>
        <Switch label={t("region.visible")} checked={values.active} onChange={(active) => change({ active })} />
      </Card>
      {LOCALES.map((code) => (
        <Card key={code} className="grid gap-4 md:grid-cols-2">
          <TextField
            label={t("region.nameIn", { language: language(code) })}
            maxLength={60}
            value={values.names[code]}
            error={error?.fields?.includes(`names.${code}`) ? t("errors.fields.name") : undefined}
            onChange={(event) => change({ names: { ...values.names, [code]: event.target.value } })}
          />
          <TextField
            label={t("region.pointIn", { language: language(code) })}
            hint={t("common.optional")}
            maxLength={160}
            value={values.points[code]}
            onChange={(event) => change({ points: { ...values.points, [code]: event.target.value } })}
          />
        </Card>
      ))}
      <FormActions pending={pending} />
    </form>
  );
}

function FormActions({ pending }: { pending: boolean }) {
  const t = useTranslations("common");
  return (
    <div className="flex flex-col gap-2 md:flex-row">
      <Button type="submit" loading={pending}>
        {t("save")}
      </Button>
      <ButtonLink variant="quiet" href={PAGE}>
        {t("cancel")}
      </ButtonLink>
    </div>
  );
}

export function AreaForm({ area }: { area?: AreaView }) {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const [name, setName] = useState(area?.name ?? "");
  const [isCore, setCore] = useState(area?.isCore ?? false);
  const [active, setActive] = useState(area?.active ?? true);
  const [codes, setCodes] = useState(area?.settlements.map((item) => `${item.code} ${item.name}`).join("\n") ?? "");
  const save = async () => {
    const settlements = codes
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => ({ code: line.split(/\s+/)[0], name: line.replace(/^\S+\s*/, "") }));
    const body = { name, isCore, active, settlements };
    const result = await submit(area ? { method: "PUT", path: `/admin/service-areas/${area.id}`, body, revision: area.revision } : { method: "POST", path: "/admin/service-areas", body });
    if (!result) return;
    toast({ message: t("region.areaSaved") });
    router.push(PAGE);
    router.refresh();
  };
  return (
    <form
      noValidate
      className="grid max-w-2xl gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {message && !["name", "settlements"].includes(error?.field ?? "") && <Alert tone="danger" live title={message} />}
      <Card className="grid gap-4">
        <TextField label={t("region.place")} maxLength={80} value={name} error={fieldError("name")} onChange={(event) => setName(event.target.value)} />
        <TextArea label={t("region.codes")} hint={t("region.codesHint")} value={codes} error={fieldError("settlements")} onChange={(event) => setCodes(event.target.value)} />
        <Switch label={t("region.core")} checked={isCore} onChange={setCore} />
        <Switch label={t("region.activeArea")} checked={active} onChange={setActive} />
      </Card>
      <FormActions pending={pending} />
    </form>
  );
}
