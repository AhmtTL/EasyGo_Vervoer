import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { SearchField } from "@/components/admin/search-field";
import { titled } from "@/components/admin/server";
import { DocumentList } from "@/components/member/documents";
import { PillTabs } from "@/components/member/shell";
import { ButtonLink } from "@/components/ui/button";
import { StatePanel } from "@/components/ui/feedback";
import { Card } from "@/components/ui/surface";
import { toLocal } from "@/domain/local-time";
import { createFormat } from "@/i18n/format";
import { requireMember } from "@/server/auth/member";
import { getDb } from "@/server/db";
import { listMemberDocuments } from "@/server/member";

export const generateMetadata = titled("member.tabs.documents");
const kinds = ["alles", "facturen", "ritbewijzen"] as const;

export default async function MemberDocuments({ searchParams }: PageProps<"/mijn/documenten">) {
  const member = await requireMember();
  const [t, locale, all] = [await getTranslations(), await getLocale(), await listMemberDocuments(getDb(), member.id)];
  const { soort, q } = await searchParams;
  const kind = kinds.find((value) => value === soort) ?? "alles";
  const search = typeof q === "string" ? q.trim().slice(0, 100) : "";
  // Düzeltme belgesi faturanın parçasıdır.
  const documents = all.filter((item) => (kind === "alles" || (item.type === "RIDE_RECEIPT") === (kind === "ritbewijzen")) && (!search || [item.ref, item.number, item.previous ?? ""].some((text) => text.toLowerCase().includes(search.toLowerCase()))));
  const months = Map.groupBy(documents, (item) => toLocal(item.issuedAt).date.slice(0, 7));
  const hrefOf = (value: string) => {
    const params = new URLSearchParams({ ...(value !== "alles" && { soort: value }), ...(search && { q: search }) });
    return params.size ? `/mijn/documenten?${params}` : "/mijn/documenten";
  };
  return (
    <>
      <PageHeader title={t("member.tabs.documents")} subtitle={t("member.documents.intro")} />
      {all.length === 0 ? (
        <Card className="mx-auto w-full max-w-sm text-center">
          <h2 className="text-section">{t("member.documents.empty")}</h2>
          <p className="mt-2 mb-4 text-muted">{t("member.documents.emptyText")}</p>
          <ButtonLink href="/reserveren" block>
            {t("member.newRide")}
          </ButtonLink>
        </Card>
      ) : (
        <>
          <div className="mb-4">
            <SearchField placeholder={t("member.documents.search")} />
          </div>
          <PillTabs label={t("member.documents.kind")} current={hrefOf(kind)} items={kinds.map((value) => ({ href: hrefOf(value), label: t(`member.documents.kinds.${value}`) }))} />
          {documents.length === 0 && <StatePanel state="noResults" actions={<ButtonLink href="/mijn/documenten">{t("states.noResults.action")}</ButtonLink>} />}
          <div className="grid gap-4">
            {[...months].map(([month, rows]) => (
              <Card key={month} className="grid gap-3">
                <h2 className="text-section">{createFormat(locale).monthYear(`${month}-01`)}</h2>
                <DocumentList documents={rows} />
              </Card>
            ))}
          </div>
          <p className="mt-5 text-muted">{t("member.documents.later")}</p>
        </>
      )}
    </>
  );
}
