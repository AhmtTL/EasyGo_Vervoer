"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/choice";
import { Alert } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { useRecent } from "@/i18n/use-format";
import { useSubmit } from "./use-submit";

/** İki adımlı giriş zorunludur; anahtar yalnız durumu gösterir. */
export function TwoStepStatus() {
  const t = useTranslations("security");
  return <Switch label={t("twoStep")} checked readOnly onChange={() => undefined} />;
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
