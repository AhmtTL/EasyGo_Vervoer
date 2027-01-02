"use client";

import { CarFront, ChevronRight, EuroIcon, FileText, Mail, Phone, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { onSubmit } from "@/components/admin/auth-forms";
import { useSubmit } from "@/components/admin/use-submit";
import { rememberLocale, ThemeSwitcher, useTheme } from "@/components/patterns/preferences";
import { Button, ButtonLink } from "@/components/ui/button";
import { RadioCards, Switch } from "@/components/ui/choice";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/surface";
import { toLocal } from "@/domain/local-time";
import { localeNames, locales, type Locale } from "@/i18n/config";
import { useFormat } from "@/i18n/use-format";
import { useSignOut } from "./shell";

export function ProfileForm({ initial }: { initial: { name: string; email: string; phone: string } }) {
  const t = useTranslations();
  const router = useRouter();
  const signOut = useSignOut();
  const { submit, pending, error, message, fieldError } = useSubmit();
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState<"saved" | "email">();
  const save = async () => {
    setSaved(undefined);
    if (!(await submit({ method: "PUT", path: "/me/profile", body: values }))) return;
    setSaved(values.email.trim().toLowerCase() === initial.email ? "saved" : "email");
    router.refresh();
  };
  const field = (name: "name" | "email" | "phone") => ({ value: values[name], error: fieldError(name), onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }) });
  return (
    <>
      {(saved || error) && (
        <div className="mb-4">
          {saved && (
            <Alert tone="success" live title={t(saved === "email" ? "signin.checkMail" : "member.saved")}>
              {saved === "email" ? t("signin.emailSent", { email: values.email.trim() }) : undefined}
            </Alert>
          )}
          {error && (
            <Alert tone="danger" live title={error.code === "INVALID_INPUT" ? t("trip.check", { count: error.fields?.length ?? 1 }) : message}>
              {t("member.nothingChanged")}
            </Alert>
          )}
        </div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <Card>
          <form noValidate onSubmit={onSubmit(save)} className="grid gap-4">
            <h2 className="text-section">{t("member.details")}</h2>
            <TextField label={t("forms.name")} autoComplete="name" maxLength={120} {...field("name")} />
            <TextField type="email" icon={Mail} label={t("forms.email")} hint={t("member.emailHint")} autoComplete="email" maxLength={254} {...field("email")} />
            <TextField type="tel" label={t("forms.phone")} hint={t("forms.phoneHint")} autoComplete="tel" placeholder="+31 6 12 34 56 78" maxLength={40} {...field("phone")} />
            <div className="grid md:flex">
              <Button type="submit" loading={pending}>
                {t("common.save")}
              </Button>
            </div>
          </form>
        </Card>
        <div className="grid gap-4">
          <Card className="grid gap-3">
            <h2 className="text-section">{t("pwa.title")}</h2>
            <p className="text-muted">{t("pwa.cardText")}</p>
            <div className="grid md:flex">
              <ButtonLink href="/mijn/profiel/telefoon" variant="secondary">
                {t("pwa.cardAction")}
              </ButtonLink>
            </div>
          </Card>
          <Card className="grid gap-3">
            <h2 className="text-section">{t("member.helpTitle")}</h2>
            <p className="text-muted">{t("member.helpCard")}</p>
            <div className="grid md:flex">
              <ButtonLink href="/mijn/profiel/hulp" variant="secondary">
                {t("member.helpPage")}
              </ButtonLink>
            </div>
          </Card>
          <Button variant="quiet" className="md:justify-self-start" onClick={signOut}>
            {t("nav.signOut")}
          </Button>
        </div>
      </div>
    </>
  );
}

const hints: Record<Locale, string> = { nl: "Voor de website en e-mails", en: "Website and emails in English", tr: "Site ve e-postalar Türkçe" };

/** Seçim hemen uygulanır ve hesaba yazılır; başka cihazda da geçerlidir. */
export function MemberPreferences() {
  const t = useTranslations();
  const router = useRouter();
  const locale = useLocale();
  const [theme] = useTheme();
  const [stored, setStored] = useState(theme);
  const { submit, message } = useSubmit();
  const [chosen, setChosen] = useState<Locale>(locale);
  const [send] = useState(() => submit);
  useEffect(() => {
    if (theme === stored) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tema ortak bileşende değişir, hesaba burada yazılır
    setStored(theme);
    void send({ method: "PUT", path: "/me/preferences", body: { theme: theme.toUpperCase() } });
  }, [theme, stored, send]);
  const change = async (next: Locale) => {
    setChosen(next);
    if (!(await submit({ method: "PUT", path: "/me/preferences", body: { locale: next.toUpperCase() } }))) return setChosen(locale);
    rememberLocale(next);
    router.refresh();
  };
  return (
    <div className="grid gap-4">
      {message && <Alert tone="danger" live title={message} />}
      <Card className="grid gap-3">
        <h2 className="text-section">{t("preferences.language")}</h2>
        <p>{t("member.languageText")}</p>
        <RadioCards legend={t("preferences.language")} hideLegend value={chosen} onChange={(next) => void change(next)} options={locales.map((value) => ({ value, label: <span lang={value}>{localeNames[value]}</span>, hint: <span lang={value}>{hints[value]}</span> }))} />
      </Card>
      <Card className="grid gap-3">
        <h2 className="text-section">{t("preferences.theme")}</h2>
        <div>
          <ThemeSwitcher />
        </div>
        <p className="text-muted">{t("member.themeText")}</p>
      </Card>
    </div>
  );
}

export function PrivacyPanel({ email, requestedAt, confirmed }: { email: string; requestedAt: string | null; confirmed: number }) {
  const t = useTranslations("member.privacy");
  const common = useTranslations("common");
  const format = useFormat();
  const router = useRouter();
  const ask = useSubmit();
  const remove = useSubmit();
  const [sent, setSent] = useState(false);
  const [asking, setAsking] = useState(false);
  return (
    <div className="grid gap-4">
      {sent && (
        <Alert tone="success" live title={t("sent")}>
          {t("sentText", { email })}
        </Alert>
      )}
      {ask.message && <Alert tone="danger" live title={ask.message} />}
      <Card className="grid gap-3">
        <h2 className="text-section">{t("export")}</h2>
        {requestedAt ? (
          <p>{t("pending", { date: format.dateNumeric(toLocal(requestedAt).date) })}</p>
        ) : (
          <>
            <p>{t("exportText")}</p>
            <div className="grid md:flex">
              <Button
                variant="secondary"
                loading={ask.pending}
                onClick={async () => {
                  if (!(await ask.submit({ method: "POST", path: "/me/privacy" }))) return;
                  setSent(true);
                  router.refresh();
                }}
              >
                {t("exportAction")}
              </Button>
            </div>
          </>
        )}
      </Card>
      <Card className="grid gap-3">
        <h2 className="text-section">{t("cookies")}</h2>
        <div className="grid gap-2 md:flex">
          <ButtonLink href="/cookies" variant="quiet">
            {t("cookieSettings")}
          </ButtonLink>
          <ButtonLink href="/privacy" variant="quiet">
            {t("statement")}
          </ButtonLink>
        </div>
      </Card>
      <Card className="grid gap-3">
        <h2 className="text-section">{t("delete")}</h2>
        <p>{t("deleteText")}</p>
        <div className="grid md:flex">
          <Button variant="danger" onClick={() => setAsking(true)}>
            {t("delete")}
          </Button>
        </div>
      </Card>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        tone="danger"
        busy={remove.pending}
        title={t("deleteTitle")}
        actions={
          <>
            <Button
              variant="danger"
              loading={remove.pending}
              onClick={async () => {
                if (await remove.submit({ method: "DELETE", path: "/me/account" })) window.location.replace("/inloggen/verwijderd");
              }}
            >
              {t("delete")}
            </Button>
            <Button variant="secondary" disabled={remove.pending} onClick={() => setAsking(false)}>
              {common("back")}
            </Button>
          </>
        }
      >
        <p>{confirmed ? t("deleteOpen", { count: confirmed }) : t("deleteNone")}</p>
        {remove.message && <p role="alert" className="mt-3 font-semibold text-danger">{remove.message}</p>}
      </Dialog>
    </div>
  );
}

export function ReminderSwitch({ initial }: { initial: boolean }) {
  const t = useTranslations("member.notify");
  const { submit, pending, message } = useSubmit();
  const [on, setOn] = useState(initial);
  const change = async (next: boolean) => {
    setOn(next);
    if (!(await submit({ method: "PUT", path: "/me/preferences", body: { reminderEmails: next } }))) setOn(!next);
  };
  return (
    <div>
      <Switch label={t("reminder")} checked={on} saving={pending} onChange={(next) => void change(next)} />
      <p className="text-muted">{t("reminderText")}</p>
      {message && <p role="alert" className="font-semibold text-danger">{message}</p>}
    </div>
  );
}

export function HelpPage() {
  const t = useTranslations("member.help");
  const contact = useTranslations("contact");
  const rows = [
    { href: "/mijn/ritten", icon: CarFront, label: t("change") },
    { href: "/contact", icon: EuroIcon, label: t("payment") },
    { href: "/mijn/documenten", icon: FileText, label: t("documents") },
    { href: "/klachten", icon: TriangleAlert, label: t("complaint") },
  ];
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
      <Card>
        <ul>
          {rows.map(({ href, icon: Icon, label }) => (
            <li key={href} className="border-b border-hairline">
              <Link href={href} className="flex min-h-14 items-center gap-3 font-semibold hover:text-primary">
                <Icon aria-hidden className="size-5 shrink-0 text-primary" />
                <span className="flex-1">{label}</span>
                <ChevronRight aria-hidden className="size-5 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="grid gap-3">
        <h2 className="text-section">{contact("direct")}</h2>
        {([[Phone, "phoneSoon"], [Mail, "emailSoon"]] as const).map(([Icon, key]) => (
          <p key={key} className="flex items-center gap-3 font-semibold">
            <Icon aria-hidden className="size-5 text-primary" />
            {contact(key)}
          </p>
        ))}
      </Card>
    </div>
  );
}
