import { getTranslations } from "next-intl/server";
import { CustomerRides } from "@/components/admin/customers";
import { PageHeader } from "@/components/admin/page-header";
import { load, titled } from "@/components/admin/server";
import { ButtonLink } from "@/components/ui/button";
import { Card, DetailRow } from "@/components/ui/surface";
import { toLocal } from "@/domain/local-time";
import { localeNames, parseLocale } from "@/i18n/config";
import { requireStaff } from "@/server/auth/staff";
import { getCustomer } from "@/server/customers";
import { getDb } from "@/server/db";

export const generateMetadata = titled("admin.customers");

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  await requireStaff();
  const t = await getTranslations("customers");
  const nav = await getTranslations("admin");
  const customer = await load((await params).id, (id) => getCustomer(getDb(), id));
  const edit = `/admin/customers/${customer.id}/edit`;
  return (
    <>
      <PageHeader title={customer.name} subtitle={t("since", { year: toLocal(customer.createdAt).date.slice(0, 4) })} back={{ href: "/admin/customers", label: nav("customers") }} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <h2 className="mb-3 text-section">{t("rides")}</h2>
          {customer.rides.length ? <CustomerRides rides={customer.rides} /> : <p className="text-muted">{t("noRides")}</p>}
        </Card>
        <div className="grid gap-5">
          <Card>
            <h2 className="mb-2 text-section">{t("details")}</h2>
            <dl className="break-words">
              <DetailRow label={t("phone")}>{customer.phone}</DetailRow>
              <DetailRow label={t("email")}>{customer.email}</DetailRow>
              {customer.companyName && <DetailRow label={t("company")}>{customer.companyName}</DetailRow>}
              <DetailRow label={t("language")}>{localeNames[parseLocale(customer.locale.toLowerCase())]}</DetailRow>
            </dl>
            <div className="mt-3 flex flex-col gap-2 md:flex-row">
              <a href={`tel:${customer.phone}`} className="inline-flex min-h-12 items-center justify-center rounded-field border border-outline bg-surface px-5 font-semibold hover:bg-subtle">
                {t("call")}
              </a>
              <ButtonLink href={edit} variant="secondary">
                {t("edit")}
              </ButtonLink>
            </div>
          </Card>
          <Card>
            <h2 className="mb-2 text-section">{t("note")}</h2>
            <p className="break-words whitespace-pre-wrap">{customer.internalNote ?? t("noNote")}</p>
            <ButtonLink href={`${edit}#notitie`} variant="quiet" className="mt-2">
              {t("editNote")}
            </ButtonLink>
          </Card>
        </div>
      </div>
    </>
  );
}
