import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { MemberPreferences, PrivacyPanel, ProfileForm, ReminderSwitch } from "@/components/member/profile";
import { PillTabs } from "@/components/member/shell";
import { PushCard } from "@/components/pwa/push";
import { Card } from "@/components/ui/surface";
import { requireMember } from "@/server/auth/member";
import { getDb } from "@/server/db";
import { getEnv } from "@/server/env";
import { countConfirmed, customerOf, openExport } from "@/server/member";

export const generateMetadata = titled("member.tabs.profile");
const tabs = ["gegevens", "voorkeuren", "meldingen", "privacy"] as const;

export default async function ProfilePage({ searchParams }: PageProps<"/mijn/profiel">) {
  const member = await requireMember();
  const db = getDb();
  const t = await getTranslations();
  const chosen = (await searchParams).tab;
  const tab = tabs.find((value) => value === chosen) ?? "gegevens";
  const hrefOf = (value: string) => (value === "gegevens" ? "/mijn/profiel" : `/mijn/profiel?tab=${value}`);
  const customer = await customerOf(db, member.id);
  return (
    <>
      <PageHeader title={t("member.tabs.profile")} subtitle={t("member.profileText")} />
      <PillTabs label={t("member.tabs.profile")} current={hrefOf(tab)} items={tabs.map((value) => ({ href: hrefOf(value), label: t(`member.profileTabs.${value}`) }))} />
      {tab === "gegevens" && <ProfileForm key={`${member.name}-${member.email}-${customer.phone}`} initial={{ name: member.name, email: member.email, phone: customer.phone }} />}
      {tab === "voorkeuren" && <MemberPreferences />}
      {tab === "meldingen" && (
        <div className="grid gap-4">
          <Card className="grid gap-3">
            <h2 className="text-section">{t("member.notify.email")}</h2>
            <div>
              <p className="flex items-center justify-between gap-3">
                <span className="font-semibold">{t("member.notify.always")}</span>
                <span className="text-label font-semibold text-muted">{t("member.notify.alwaysOn")}</span>
              </p>
              <p className="text-muted">{t("member.notify.alwaysText")}</p>
            </div>
            <ReminderSwitch initial={(await db.user.findUniqueOrThrow({ where: { id: member.id }, select: { reminderEmails: true } })).reminderEmails} />
          </Card>
          <PushCard serverKey={getEnv().PUSH_ENABLED ? (getEnv().VAPID_PUBLIC_KEY ?? null) : null} />
        </div>
      )}
      {tab === "privacy" && <PrivacyPanel email={member.email} requestedAt={(await openExport(db, customer.id))?.createdAt.toISOString() ?? null} confirmed={await countConfirmed(db, member.id)} />}
    </>
  );
}
