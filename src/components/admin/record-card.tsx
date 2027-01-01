import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Card, DetailRow } from "@/components/ui/surface";

/** Dar ekranda tablo satırının kartı. */
export function RecordCard({ title, rows, children, flat }: { title: ReactNode; rows: [string, ReactNode][]; children?: ReactNode; flat?: boolean }) {
  return (
    <Card className={flat ? "p-4" : undefined}>
      <p className="mb-1 text-section break-words">{title}</p>
      <dl>
        {rows.map(([label, value]) => (
          <DetailRow key={label} label={label}>
            {value}
          </DetailRow>
        ))}
      </dl>
      {children && <div className="mt-3 grid gap-2">{children}</div>}
    </Card>
  );
}

/** Aynı sayfadaki "Openen" düğmeleri ekran okuyucuda kayıt adıyla ayrılır. */
export function OpenLink({ href, name, block }: { href: string; name: string; block?: boolean }) {
  const t = useTranslations("common");
  return (
    <ButtonLink href={href} variant="secondary" block={block}>
      {t("open")}
      <span className="sr-only">: {name}</span>
    </ButtonLink>
  );
}

/** Tablonun kart çerçevesi; dar ekranda kartlar kendi çerçevesini taşır. */
export function TableFrame({ children }: { children: ReactNode }) {
  return <div className="md:overflow-hidden md:rounded-card md:border md:border-hairline md:bg-surface md:[&_tbody_tr:last-child]:border-b-0">{children}</div>;
}
