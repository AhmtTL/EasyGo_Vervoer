"use client";

import { Mail } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { encode } from "uqr";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { go, type NextStep } from "./go";
import { useSubmit } from "./use-submit";


const noSubscribe = () => () => undefined;
/** Anahtar adresin # bölümündedir ve sunucuya kendiliğinden gitmez. null: sayfa henüz tarayıcıda açılmadı. */
const useToken = () => useSyncExternalStore(noSubscribe, () => window.location.hash.slice(1), () => null);

export const onSubmit = (run: () => unknown) => (event: FormEvent) => {
  event.preventDefault();
  run();
};

export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div>
      <h1 className="text-heading">{title}</h1>
      {children && <p className="mt-2 break-words text-muted">{children}</p>}
    </div>
  );
}

export const Problem = ({ children }: { children: ReactNode }) => (children ? <Alert tone="danger" live title={children} /> : null);

export function LoginForm() {
  const t = useTranslations("auth");
  const forms = useTranslations("forms");
  const form = useSubmit();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const send = async () => {
    if (await form.submit({ method: "POST", path: "/auth/link", body: { email: email.trim() } })) setSentTo(email.trim());
  };
  if (sentTo) {
    return (
      <div role="status" className="grid gap-5">
        <Heading title={t("sent.title")}>{t("sent.text", { email: sentTo })}</Heading>
        <Button variant="secondary" onClick={() => setSentTo("")}>
          {t("sent.again")}
        </Button>
      </div>
    );
  }
  const invalid = form.fieldError("email");
  return (
    <form noValidate onSubmit={onSubmit(send)} className="grid gap-5">
      <Heading title={t("login.title")}>{t("login.text")}</Heading>
      {!invalid && <Problem>{form.message}</Problem>}
      <TextField type="email" name="email" autoComplete="email" icon={Mail} label={forms("email")} error={invalid} value={email} onChange={(event) => setEmail(event.target.value)} />
      <Button type="submit" block loading={form.pending}>
        {t("login.submit")}
      </Button>
      <p className="text-label text-muted">{t("login.noAccess")}</p>
    </form>
  );
}

export function VerifyLink() {
  const t = useTranslations("auth");
  const token = useToken();
  const { submit, pending, message } = useSubmit();
  const verify = async () => {
    const result = await submit<{ next: NextStep }>({ method: "POST", path: "/auth/verify", body: { token } });
    if (result) go(result);
  };
  return (
    <div className="grid gap-5">
      <Heading title={t("verify.title")}>{t("verify.text")}</Heading>
      <Problem>{message}</Problem>
      <Button block loading={pending} onClick={verify}>
        {t("verify.submit")}
      </Button>
      <Link href="/admin/login" className="inline-flex min-h-11 items-center justify-center font-semibold text-primary hover:underline">
        {t("verify.newLink")}
      </Link>
    </div>
  );
}

export const codeInput = { inputMode: "numeric", autoComplete: "one-time-code", maxLength: 7 } as const;

export function CodeForm() {
  const t = useTranslations("auth");
  const form = useSubmit();
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState("");
  const wrong = form.error?.code === "CODE_INVALID" ? form.message : form.fieldError("code");
  const signIn = async () => {
    const result = await form.submit<{ next: NextStep }>({ method: "POST", path: "/auth/two-factor", body: { code, backup } });
    if (result) go(result);
  };
  return (
    <form noValidate onSubmit={onSubmit(signIn)} className="grid gap-5">
      <Heading title={t("code.title")}>{t(backup ? "code.backupText" : "code.text")}</Heading>
      {!wrong && <Problem>{form.message}</Problem>}
      {form.error?.code === "SIGN_IN_REQUIRED" ? (
        <ButtonLink href="/admin/login" block>
          {t("toLogin")}
        </ButtonLink>
      ) : (
        <>
          <TextField key={String(backup)} label={t(backup ? "code.backupLabel" : "code.label")} value={code} error={wrong} onChange={(event) => setCode(event.target.value)} {...(backup ? { autoComplete: "off", maxLength: 30 } : codeInput)} />
          <Button type="submit" block loading={form.pending}>
            {t("code.submit")}
          </Button>
          <Button
            variant="quiet"
            block
            onClick={() => {
              setBackup(!backup);
              setCode("");
            }}
          >
            {t(backup ? "code.useApp" : "code.useBackup")}
          </Button>
        </>
      )}
    </form>
  );
}

/** QR tarayıcıda çizilir; sır başka servise gönderilmez. Koyu temada da açık zemin gerekir. */
function QrCode({ value, label }: { value: string; label: string }) {
  const { data, size } = encode(value, { border: 4 });
  const path = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="mx-auto size-52 rounded-field border border-hairline">
      <path fill="#fff" d={`M0 0h${size}v${size}H0z`} />
      <path fill="#0b1020" d={path} />
    </svg>
  );
}

interface Setup {
  uri: string;
  secret: string;
  backupCodes: string[];
}

export function SetupForm() {
  const t = useTranslations("auth.setup");
  const code = useTranslations("auth.code");
  const form = useSubmit();
  const [setup, setSetup] = useState<Setup>();
  const [value, setValue] = useState("");
  const wrong = form.error?.code === "CODE_INVALID" ? form.message : form.fieldError("code");
  const start = async () => setSetup(await form.submit<Setup>({ method: "POST", path: "/auth/setup" }));
  const confirm = async () => {
    const result = await form.submit<{ next: NextStep }>({ method: "POST", path: "/auth/setup/confirm", body: { code: value } });
    if (result) go(result);
  };
  return (
    <form noValidate onSubmit={onSubmit(setup ? confirm : start)} className="grid gap-5">
      <Heading title={t("title")}>{t("text")}</Heading>
      {!wrong && <Problem>{form.message}</Problem>}
      {!setup ? (
        <>
          <Button type="submit" block loading={form.pending}>
            {t("start")}
          </Button>
          <ButtonLink href="/admin/settings/security" variant="quiet" block>
            {t("notNow")}
          </ButtonLink>
        </>
      ) : (
        <>
          <section className="grid gap-3">
            <h2 className="font-semibold">{t("scan")}</h2>
            <QrCode value={setup.uri} label={t("qr")} />
            <p className="text-label text-muted">{t("manual")}</p>
            <code className="rounded-field bg-subtle p-3 text-label break-all">{setup.secret}</code>
          </section>
          <section className="grid gap-3">
            <h2 className="font-semibold">{t("backup")}</h2>
            <p className="text-label text-muted">{t("backupText")}</p>
            <ul className="numeric grid grid-cols-2 gap-x-4 gap-y-1 rounded-field bg-subtle p-3 text-label">
              {setup.backupCodes.map((item) => (
                <li key={item}>
                  <code>{item}</code>
                </li>
              ))}
            </ul>
          </section>
          <section className="grid gap-3">
            <h2 className="font-semibold">{t("confirm")}</h2>
            <TextField label={code("label")} value={value} error={wrong} onChange={(event) => setValue(event.target.value)} {...codeInput} />
            <Button type="submit" block loading={form.pending}>
              {t("submit")}
            </Button>
          </section>
        </>
      )}
    </form>
  );
}

export function InvitationForm() {
  const t = useTranslations();
  const token = useToken();
  const preview = useSubmit();
  const form = useSubmit();
  const [invitation, setInvitation] = useState<{ email: string; role: "OWNER" | "ADMIN" }>();
  const [name, setName] = useState("");
  const load = useRef(preview.submit);
  useEffect(() => {
    if (token === null) return;
    let active = true;
    void load.current<{ email: string; role: "OWNER" | "ADMIN" }>({ method: "POST", path: "/staff/invitations/preview", body: { token } }).then((result) => active && setInvitation(result));
    return () => {
      active = false;
    };
  }, [token]);
  const retry = async () => setInvitation(await preview.submit({ method: "POST", path: "/staff/invitations/preview", body: { token } }));
  const accept = async () => {
    const result = await form.submit<{ next: NextStep }>({ method: "POST", path: "/staff/invitations/accept", body: { token, name } });
    if (result) go(result);
  };
  if (!invitation) {
    return (
      <div className="grid gap-5">
        <Heading title={t("auth.invitation.title")} />
        {preview.error ? (
          <>
            {/* Eksik veya bozuk bağlantı da geçersiz davettir. */}
            <Problem>{preview.error.code === "INVALID_INPUT" ? t("errors.INVITATION_INVALID") : preview.message}</Problem>
            {["UNEXPECTED", "OFFLINE"].includes(preview.error.code) && (
              <Button block onClick={retry}>
                {t("common.retry")}
              </Button>
            )}
          </>
        ) : (
          <p role="status" className="flex items-center gap-3 text-muted">
            <Spinner />
            {t("auth.invitation.loading")}
          </p>
        )}
      </div>
    );
  }
  const wrong = form.fieldError("name");
  return (
    <form noValidate onSubmit={onSubmit(accept)} className="grid gap-5">
      <Heading title={t("auth.invitation.title")}>{t("auth.invitation.text", { email: invitation.email, role: t(`users.roles.${invitation.role}`) })}</Heading>
      {!wrong && <Problem>{form.message}</Problem>}
      <TextField name="name" autoComplete="name" label={t("forms.name")} hint={t("forms.nameHint")} error={wrong} value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
      <Button type="submit" block loading={form.pending}>
        {t("auth.invitation.submit")}
      </Button>
    </form>
  );
}
