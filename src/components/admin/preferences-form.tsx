"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { rememberLocale, useTheme } from "@/components/patterns/preferences";
import { Button } from "@/components/ui/button";
import { RadioCards } from "@/components/ui/choice";
import { Alert } from "@/components/ui/feedback";
import { Card } from "@/components/ui/surface";
import { localeNames, locales, themes, type Locale } from "@/i18n/config";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { useSubmit } from "./use-submit";

/** Seçim hesaba yazılır; başka cihazda girişte aynı dil ve tema gelir. */
export function PreferencesForm() {
  const t = useTranslations();
  const current = useLocale();
  const router = useRouter();
  const toast = useToast();
  const [theme, setTheme] = useTheme();
  const { submit, pending, message } = useSubmit();
  const [locale, setLocale] = useState<Locale>(current);
  const [nextTheme, setNextTheme] = useState(theme);
  const save = async () => {
    if (!(await submit({ method: "PUT", path: "/me/preferences", body: { locale: locale.toUpperCase(), theme: nextTheme.toUpperCase() } }))) return;
    setTheme(nextTheme);
    rememberLocale(locale);
    toast({ message: t("feedback.saved") });
    router.refresh();
  };
  return (
    <Card className="max-w-2xl">
      <form
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {message && <Alert tone="danger" live title={message} />}
        <RadioCards legend={t("preferences.language")} className="grid gap-3 md:grid-cols-3" value={locale} onChange={setLocale} options={locales.map((value) => ({ value, label: localeNames[value] }))} />
        <RadioCards legend={t("preferences.theme")} className="grid gap-3 md:grid-cols-3" value={nextTheme} onChange={setNextTheme} options={themes.map((value) => ({ value, label: t(`preferences.${value}`) }))} />
        <div>
          <Button type="submit" loading={pending}>
            {t("common.save")}
          </Button>
        </div>
      </form>
    </Card>
  );
}
