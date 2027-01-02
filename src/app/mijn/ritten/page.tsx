import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { SearchField } from "@/components/admin/search-field";
import { titled } from "@/components/admin/server";
import { MemberRideCard } from "@/components/member/rides";
import { PillTabs } from "@/components/member/shell";
import { ButtonLink } from "@/components/ui/button";
import { Alert, StatePanel } from "@/components/ui/feedback";
import { requireMember } from "@/server/auth/member";
import { getDb } from "@/server/db";
import { listMemberRides } from "@/server/member";

export const generateMetadata = titled("nav.myRides");
const tabs = { komend: "upcoming", aanvragen: "requests", eerder: "past" } as const;

export default async function MemberRides({ searchParams }: PageProps<"/mijn/ritten">) {
  const member = await requireMember();
  const t = await getTranslations();
  const { tab, q } = await searchParams;
  const current = typeof tab === "string" && tab in tabs ? (tab as keyof typeof tabs) : "komend";
  const search = typeof q === "string" ? q.trim().slice(0, 100).toLowerCase() : "";
  const all = (await listMemberRides(getDb(), member.id)).filter((ride) => ride.group === tabs[current]);
  if (current === "eerder") all.reverse();
  const rides = all.filter((ride) => !search || [ride.ref, ride.from, ride.to].some((text) => text.toLowerCase().includes(search)));
  const hrefOf = (key: string) => (key === "komend" ? "/mijn/ritten" : `/mijn/ritten?tab=${key}`);
  return (
    <>
      <PageHeader
        title={t("nav.myRides")}
        subtitle={t("member.dutchTime")}
        action={
          <ButtonLink href="/reserveren" variant="secondary">
            {t("member.newRide")}
          </ButtonLink>
        }
      />
      <PillTabs label={t("nav.myRides")} current={hrefOf(current)} items={(Object.keys(tabs) as (keyof typeof tabs)[]).map((key) => ({ href: hrefOf(key), label: t(`member.ridesTabs.${key}`) }))} />
      {current === "eerder" && (all.length > 0 || search) && (
        <div className="mb-5">
          <SearchField placeholder={t("member.searchRide")} />
        </div>
      )}
      {current === "aanvragen" && rides.length > 0 && (
        <div className="mb-4">
          <Alert title={t("member.notConfirmed")}>{t("member.notConfirmedText")}</Alert>
        </div>
      )}
      {rides.length ? (
        <>
          <ul className={`grid items-start gap-4 ${rides.length > 1 ? "md:grid-cols-2" : ""}`}>
            {rides.map((ride) => (
              <li key={ride.id}>
                <MemberRideCard ride={ride} />
              </li>
            ))}
          </ul>
          {current === "komend" && <p className="mt-5 text-muted">{t("member.allConfirmed")}</p>}
        </>
      ) : search ? (
        <StatePanel state="noResults" actions={<ButtonLink href={hrefOf(current)}>{t("states.noResults.action")}</ButtonLink>} />
      ) : (
        <StatePanel state="empty" actions={<ButtonLink href="/reserveren">{t("actions.request")}</ButtonLink>} />
      )}
    </>
  );
}
