"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { searchPlaces } from "@/components/booking/search";
import { AddressAutocomplete, type PlaceOption } from "@/components/patterns/address-autocomplete";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Card } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { useSubmit } from "./use-submit";

/** İlk iş bu noktadan çıkar, son iş buraya döner. */
export function VehicleBase({ id, label, popular }: { id: string; label: string | null; popular: PlaceOption[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  const [place, setPlace] = useState<PlaceOption>();
  return (
    <Card className="grid max-w-2xl gap-4">
      <div>
        <h2 className="text-section">{t("vehicles.base")}</h2>
        <p className="text-muted">{t("vehicles.baseText")}</p>
      </div>
      <p>
        <span className="font-semibold">{t("resources.now")}: </span>
        {label ?? t("plan.unknown")}
      </p>
      {message && <Alert tone="danger" live title={message} />}
      <AddressAutocomplete key={label} label={t("vehicles.baseNew")} value={place} onChange={setPlace} popular={popular} search={searchPlaces(locale)} />
      <Button
        variant="secondary"
        className="justify-self-start"
        disabled={!place}
        loading={pending}
        onClick={async () => {
          if (!(await submit({ method: "PUT", path: `/admin/resources/${id}/base`, body: { placeId: place!.id } }))) return;
          toast({ message: t("vehicles.saved") });
          setPlace(undefined);
          router.refresh();
        }}
      >
        {t("vehicles.baseSave")}
      </Button>
    </Card>
  );
}
