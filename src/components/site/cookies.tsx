"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Switch } from "@/components/ui/choice";
import { Alert } from "@/components/ui/feedback";
import { Card } from "@/components/ui/surface";
import { rememberConsent, type Consent } from "./consent";

export function CookieBanner() {
  const t = useTranslations("cookies");
  const router = useRouter();
  const [closed, setClosed] = useState(false);
  const choose = (all: boolean) => {
    rememberConsent({ preferences: all, statistics: all });
    setClosed(true);
    router.refresh();
  };
  if (closed) return null;
  return (
    <section aria-labelledby="cookies-title" className="sticky bottom-0 z-40 border-t border-hairline bg-elevated shadow-dialog">
      <div className="page-gutter mx-auto flex max-w-[90rem] flex-col gap-3 py-4 xl:flex-row xl:items-center">
        <div className="flex-1">
          <h2 id="cookies-title" className="font-semibold">
            {t("title")}
          </h2>
          <p className="text-label text-muted">{t("text")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => choose(false)}>
            {t("necessaryOnly")}
          </Button>
          <Button variant="secondary" onClick={() => choose(true)}>
            {t("all")}
          </Button>
          <ButtonLink href="/cookies" variant="quiet">
            {t("choose")}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

export function CookieSettings({ initial }: { initial: Consent | undefined }) {
  const t = useTranslations("cookies");
  const router = useRouter();
  const [value, setValue] = useState<Consent>(initial ?? { preferences: false, statistics: false });
  const [saved, setSaved] = useState(false);
  const save = (next: Consent) => {
    setValue(next);
    rememberConsent(next);
    setSaved(true);
    router.refresh();
  };
  const change = (next: Partial<Consent>) => {
    setSaved(false);
    setValue({ ...value, ...next });
  };
  return (
    <div className="grid max-w-3xl gap-4">
      {saved && (
        <Alert tone="success" live title={t("saved")}>
          {t("savedText")}
        </Alert>
      )}
      <Card>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-section">{t("necessary")}</h2>
          <span className="text-label font-semibold text-muted">{t("always")}</span>
        </div>
        <p className="mt-1 text-muted">{t("necessaryText")}</p>
      </Card>
      <Card>
        <Switch label={<span className="text-section">{t("preferences")}</span>} checked={value.preferences} onChange={(preferences) => change({ preferences })} />
        <p className="mt-1 text-muted">{t("preferencesText")}</p>
      </Card>
      <Card>
        <Switch label={<span className="text-section">{t("statistics")}</span>} checked={value.statistics} onChange={(statistics) => change({ statistics })} />
        <p className="mt-1 text-muted">{t("statisticsText")}</p>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => save(value)}>{t("save")}</Button>
        <Button variant="secondary" onClick={() => save({ preferences: false, statistics: false })}>
          {t("necessaryOnly")}
        </Button>
      </div>
    </div>
  );
}
