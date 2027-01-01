"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/choice";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useRecent } from "@/i18n/use-format";
import { useSubmit } from "./use-submit";

/** Varsayılan kapalı. Açmak kurulum ekranına götürür; kapatmak uygulamadaki kodu veya kurtarma kodunu ister. */
export function TwoStep({ enabled }: { enabled: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState("");
  const wrong = error?.code === "CODE_INVALID" ? message : fieldError("code");
  const turnOff = async () => {
    if (!(await submit({ method: "POST", path: "/auth/setup/disable", body: { code, backup: !/^[\d\s]+$/.test(code) } }))) return;
    setAsking(false);
    setCode("");
    toast({ message: t("security.turnedOff") });
    router.refresh();
  };
  return (
    <>
      <Switch label={t("security.twoStep")} checked={enabled} onChange={(on) => (on ? router.push("/admin/setup") : setAsking(true))} />
      <p className="text-muted">{t(enabled ? "security.twoStepOn" : "security.twoStepOff")}</p>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        tone="warning"
        busy={pending}
        title={t("security.turnOffTitle")}
        actions={
          <>
            <Button variant="danger" block loading={pending} onClick={turnOff}>
              {t("security.turnOff")}
            </Button>
            <Button variant="secondary" block onClick={() => setAsking(false)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        <p className="mb-4">{t("security.turnOffText")}</p>
        {message && !wrong && <Alert tone="danger" live title={message} />}
        <TextField label={t("security.turnOffCode")} autoComplete="one-time-code" maxLength={30} value={code} error={wrong} onChange={(event) => setCode(event.target.value)} />
      </Dialog>
    </>
  );
}

export function DeviceTime({ at }: { at: string }) {
  return useRecent()(at);
}

export function SignOutOthers() {
  const t = useTranslations("security");
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  const run = async () => {
    if (!(await submit({ method: "DELETE", path: "/me/sessions" }))) return;
    toast({ message: t("signedOut") });
    router.refresh();
  };
  return (
    <div className="mt-4 grid justify-items-stretch gap-3 md:justify-items-start">
      {message && <Alert tone="danger" live title={message} />}
      <Button variant="danger" loading={pending} onClick={run}>
        {t("signOutOthers")}
      </Button>
    </div>
  );
}
