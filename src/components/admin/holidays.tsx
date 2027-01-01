"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/choice";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { dutchHolidays } from "@/domain/holidays";
import { useFormat } from "@/i18n/use-format";
import { useSubmit } from "./use-submit";

interface Day {
  date: string;
  name: string;
  active: boolean;
}

/** Her değişiklik listeyi taslağa yazar. */
export function HolidayList({ version, days, years }: { version: { id: string; revision: number }; days: Day[]; years: number[] }) {
  const t = useTranslations();
  const format = useFormat();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const [edited, setEdited] = useState<{ original?: string; day: Day }>();
  const save = async (holidays: Day[]) => {
    const body = { holidays: holidays.toSorted((a, b) => a.date.localeCompare(b.date)) };
    if (!(await submit({ method: "PUT", path: `/admin/pricing/versions/${version.id}/holidays`, body, revision: version.revision }))) return;
    toast({ message: t("holidays.saved") });
    setEdited(undefined);
    router.refresh();
  };
  const others = edited ? days.filter((day) => day.date !== edited.original) : days;
  const change = (next: Partial<Day>) => edited && setEdited({ ...edited, day: { ...edited.day, ...next } });
  const invalid = (key: string) => error?.fields?.some((field) => field.endsWith(`.${key}`));
  return (
    <div className="grid gap-5">
      {message && !edited && <Alert tone="danger" live title={message} />}
      <Card>
        {days.length === 0 && <p className="text-muted">{t("holidays.empty")}</p>}
        <ul className="divide-y divide-hairline">
          {days.map((day) => (
            <li key={day.date} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div>
                <p className="font-semibold break-words">{day.name}</p>
                <p className="numeric text-muted">
                  {format.dateNumeric(day.date)} · {t("holidays.counts")}: {t(day.active ? "common.yes" : "common.no")}
                </p>
              </div>
              <Button variant="secondary" aria-label={`${t("common.edit")}: ${day.name}`} onClick={() => setEdited({ original: day.date, day })}>
                {t("common.edit")}
              </Button>
            </li>
          ))}
        </ul>
      </Card>
      <div className="flex flex-col gap-2 md:flex-row">
        <Button onClick={() => setEdited({ day: { date: "", name: "", active: true } })}>{t("holidays.add")}</Button>
        {years
          .filter((year) => !days.some((day) => day.date.startsWith(String(year))))
          .map((year) => (
            <Button key={year} variant="secondary" loading={pending && !edited} onClick={() => save([...days, ...dutchHolidays(year)])}>
              {t("holidays.fill", { year: String(year) })}
            </Button>
          ))}
      </div>
      <p className="text-muted">{t("holidays.check")}</p>
      <Dialog
        open={Boolean(edited)}
        onOpenChange={(open) => !open && setEdited(undefined)}
        busy={pending}
        title={t(edited?.original ? "holidays.editTitle" : "holidays.add")}
        actions={
          <>
            <Button block loading={pending} onClick={() => edited && save([...others, edited.day])}>
              {t("routes.save")}
            </Button>
            {edited?.original && (
              <Button block variant="quiet" disabled={pending} onClick={() => save(others)}>
                {t("holidays.remove")}
              </Button>
            )}
            <Button block variant="secondary" onClick={() => setEdited(undefined)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        {edited && (
          <div className="grid gap-4">
            {message && !error?.fields && <Alert tone="danger" live title={message} />}
            <TextField type="date" label={t("holidays.date")} value={edited.day.date} error={invalid("date") ? t("errors.fields.pickupDate") : fieldError("date")} onChange={(event) => change({ date: event.target.value })} />
            <TextField label={t("holidays.nameLabel")} maxLength={80} value={edited.day.name} error={invalid("name") ? t("errors.fields.name") : undefined} onChange={(event) => change({ name: event.target.value })} />
            <Switch label={t("holidays.counts")} checked={edited.day.active} onChange={(active) => change({ active })} />
          </div>
        )}
      </Dialog>
    </div>
  );
}
