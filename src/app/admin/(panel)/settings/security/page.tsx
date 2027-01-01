import { Monitor, Smartphone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { DeviceTime, SignOutOthers, TwoStepStatus } from "@/components/admin/security";
import { titled } from "@/components/admin/server";
import { Card } from "@/components/ui/surface";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { listSessions } from "@/server/users";

export const generateMetadata = titled("settings.security");

export default async function SecurityPage() {
  const staff = await requireStaff();
  const t = await getTranslations("security");
  const settings = await getTranslations("settings");
  const sessions = await listSessions(getDb(), staff.id, staff.sessionToken);
  return (
    <>
      <PageHeader title={settings("security")} subtitle={t("subtitle")} back={{ href: "/admin/settings", label: settings("title") }} />
      <div className="grid gap-5">
        <Card>
          <TwoStepStatus />
          <p className="text-muted">{t("required")}</p>
        </Card>
        <Card>
          <h2 className="mb-3 text-section">{t("devices")}</h2>
          <ul className="grid gap-3">
            {sessions.map((session) => {
              const Icon = session.phone ? Smartphone : Monitor;
              return (
                <li key={session.id} className="flex gap-3">
                  <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                  <div>
                    <p className="font-semibold">
                      {t(session.phone ? "phone" : "computer")}, {session.browser === "?" ? t("unknown") : session.browser}
                    </p>
                    <p className="numeric text-muted">{session.current ? t("current") : <DeviceTime at={session.activeAt} />}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          {sessions.length > 1 && <SignOutOthers />}
        </Card>
      </div>
    </>
  );
}
