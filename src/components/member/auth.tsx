"use client";

import { Check, Mail } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { onSubmit, Problem, useToken } from "@/components/admin/auth-forms";
import { go, type NextStep } from "@/components/admin/go";
import { useSubmit } from "@/components/admin/use-submit";
import { Button, ButtonLink } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/surface";

/** Giriş ve hesap ekranlarının ortak çerçevesi. */
export function AuthPage({ title, text, children }: { title: string; text?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-xl gap-4 md:py-4">
      <div>
        <h1 className="text-display-mobile md:text-heading">{title}</h1>
        {text && <p className="mt-2 wrap-anywhere text-muted">{text}</p>}
      </div>
      {children}
    </div>
  );
}

function Sent({ email, again }: { email: string; again: () => void }) {
  const t = useTranslations("auth.sent");
  return (
    <div role="status">
      <AuthPage title={t("title")} text={useTranslations("signin")("sent", { email })}>
        <div>
          <Button variant="secondary" onClick={again}>
            {t("again")}
          </Button>
        </div>
      </AuthPage>
    </div>
  );
}

const useLinkRequest = () => {
  const form = useSubmit();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const send = async () => {
    if (await form.submit({ method: "POST", path: "/auth/link", body: { email: email.trim() } })) setSentTo(email.trim());
  };
  return { form, email, setEmail, sentTo, setSentTo, send };
};

function LinkForm({ request: { form, email, setEmail, send }, submit }: { request: ReturnType<typeof useLinkRequest>; submit: string }) {
  const t = useTranslations("forms");
  const invalid = form.fieldError("email");
  return (
    <Card>
      <form noValidate onSubmit={onSubmit(send)} className="grid gap-4">
        {!invalid && <Problem>{form.message}</Problem>}
        <TextField type="email" name="email" autoComplete="email" icon={Mail} label={t("email")} error={invalid} value={email} maxLength={254} onChange={(event) => setEmail(event.target.value)} />
        <Button type="submit" block loading={form.pending}>
          {submit}
        </Button>
      </form>
    </Card>
  );
}

export function MemberLogin() {
  const t = useTranslations("signin");
  const request = useLinkRequest();
  if (request.sentTo) return <Sent email={request.sentTo} again={() => request.setSentTo("")} />;
  return (
    <AuthPage title={t("title")} text={t("text")}>
      <LinkForm request={request} submit={t("submit")} />
      <Card className="grid gap-3">
        <h2 className="text-section">{t("noAccount")}</h2>
        <p>{t("noAccountText")}</p>
        <div className="grid gap-2 md:flex">
          <ButtonLink href="/reserveren" variant="secondary">
            {t("request")}
          </ButtonLink>
          <ButtonLink href="/account" variant="quiet">
            {t("create")}
          </ButtonLink>
        </div>
      </Card>
    </AuthPage>
  );
}

/** Sayfayı açmak bağlantıyı harcamaz; yalnız düğme harcar. */
export function ConfirmLink({ kind }: { kind: "login" | "register" | "email" }) {
  const t = useTranslations("signin");
  const token = useToken();
  const { submit, pending, error, message } = useSubmit();
  const request = useLinkRequest();
  const [done, setDone] = useState(false);
  const confirm = async () => {
    const path = { login: "/auth/verify", register: "/auth/register/verify", email: "/auth/email" }[kind];
    const result = await submit<{ next: NextStep }>({ method: "POST", path, body: { token } });
    if (result && kind === "email") setDone(true);
    else if (result) go(result);
  };
  if (request.sentTo) return <Sent email={request.sentTo} again={() => request.setSentTo("")} />;
  if (done) {
    return (
      <div role="status">
        <AuthPage title={t("emailDone")} text={t("emailDoneText")}>
          <div>
            <ButtonLink href="/mijn/profiel">{t("toProfile")}</ButtonLink>
          </div>
        </AuthPage>
      </div>
    );
  }
  const expired = token === "" || (error && ["LINK_INVALID", "INVALID_INPUT"].includes(error.code));
  if (expired) {
    return (
      <AuthPage title={t(kind === "login" ? "expired" : "linkExpired")} text={t(kind === "login" ? "expiredText" : `${kind}Expired`)}>
        {kind === "login" ? (
          <LinkForm request={request} submit={t("submitNew")} />
        ) : (
          <div>
            <ButtonLink href={kind === "register" ? "/account" : "/mijn/profiel"}>{t(kind === "register" ? "create" : "toProfile")}</ButtonLink>
          </div>
        )}
      </AuthPage>
    );
  }
  return (
    <AuthPage title={t(`confirm.${kind}.title`)} text={t(`confirm.${kind}.text`)}>
      <Card className="grid gap-4">
        <Problem>{message}</Problem>
        <Button block loading={pending} onClick={confirm}>
          {t(`confirm.${kind}.submit`)}
        </Button>
      </Card>
    </AuthPage>
  );
}

export function RegisterForm() {
  const t = useTranslations();
  const locale = useLocale();
  const form = useSubmit();
  const [values, setValues] = useState({ name: "", email: "" });
  const [sentTo, setSentTo] = useState("");
  const send = async () => {
    const email = values.email.trim();
    if (await form.submit({ method: "POST", path: "/auth/register", body: { name: values.name.trim(), email, locale: locale.toUpperCase() } })) setSentTo(email);
  };
  if (sentTo) return <Sent email={sentTo} again={() => setSentTo("")} />;
  const wrong = { name: form.fieldError("name"), email: form.fieldError("email") };
  return (
    <AuthPage title={t("signin.create")} text={t("signin.createText")}>
      <Card>
        <form noValidate onSubmit={onSubmit(send)} className="grid gap-4">
          <Benefits items={[t("signin.benefit1"), t("signin.benefit2"), t("signin.benefit3")]} />
          {!wrong.name && !wrong.email && <Problem>{form.message}</Problem>}
          <TextField name="name" autoComplete="name" label={t("forms.name")} error={wrong.name} value={values.name} maxLength={120} onChange={(event) => setValues({ ...values, name: event.target.value })} />
          <TextField type="email" name="email" autoComplete="email" icon={Mail} label={t("forms.email")} error={wrong.email} value={values.email} maxLength={254} onChange={(event) => setValues({ ...values, email: event.target.value })} />
          <Button type="submit" block loading={form.pending}>
            {t("signin.create")}
          </Button>
          <ButtonLink href="/reserveren" variant="quiet" block>
            {t("signin.without")}
          </ButtonLink>
        </form>
      </Card>
    </AuthPage>
  );
}

export const Benefits = ({ items }: { items: string[] }) => (
  <ul className="grid gap-2">
    {items.map((item) => (
      <li key={item} className="flex gap-3">
        <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
        {item}
      </li>
    ))}
  </ul>
);

