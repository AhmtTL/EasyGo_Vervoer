import { CarFront, EuroIcon, FileText, Globe, IdCard, Settings, Tags, Users } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";

export const generateMetadata = titled("admin.more");

/** Telefonda alt çubuğa sığmayan bölümler. */
export default async function MorePage() {
  await requireStaff();
  const t = await getTranslations();
  const items = [
    { href: "/admin/customers", icon: Users, label: t("admin.customers") },
    { href: "/admin/vehicles", icon: CarFront, label: t("admin.vehicles") },
    { href: "/admin/drivers", icon: IdCard, label: t("admin.drivers") },
    { href: "/admin/payments", icon: EuroIcon, label: t("admin.payments") },
    { href: "/admin/invoices", icon: FileText, label: t("admin.invoices") },
    { href: "/admin/fares", icon: Tags, label: t("admin.fares") },
    { href: "/admin/settings", icon: Settings, label: t("admin.settings") },
    { href: "/", icon: Globe, label: t("nav.website") },
  ];
  return (
    <>
      <PageHeader title={t("admin.more")} />
      <ul className="grid gap-3 md:grid-cols-2">
        {items.map(({ href, icon: Icon, label }) => (
          <li key={href}>
            <Link href={href} className="flex min-h-14 items-center gap-3 rounded-card border border-hairline bg-surface px-5 font-semibold hover:bg-subtle active:bg-pressed">
              <Icon aria-hidden className="size-5 text-primary" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
