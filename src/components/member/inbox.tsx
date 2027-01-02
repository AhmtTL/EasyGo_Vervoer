"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { NotificationItem } from "@/components/patterns/ride";
import { Card } from "@/components/ui/surface";
import { useFormat } from "@/i18n/use-format";
import type { InboxItem } from "@/server/member";

/** Liste açılınca okunmuş sayılır; "Nieuw" işareti bu açılışta kalır. */
export function Inbox({ items }: { items: InboxItem[] }) {
  const t = useTranslations("inbox");
  const format = useFormat();
  const fresh = items.some((item) => !item.read);
  useEffect(() => {
    if (fresh) void fetch("/api/v1/me/notifications", { method: "POST" }).catch(() => undefined);
  }, [fresh]);
  if (!items.length) {
    return (
      <Card className="py-8 text-center">
        <Bell aria-hidden className="mx-auto mb-3 size-8 text-muted" strokeWidth={1.5} />
        <h2 className="text-section">{t("empty")}</h2>
        <p className="mt-1 text-muted">{t("emptyText")}</p>
      </Card>
    );
  }
  return (
    <Card>
      <ul className="grid gap-3">
        {items.map((item) => {
          const key = item.kind.replace(".", "_") as "booking_received";
          const row = <NotificationItem state={item.read ? "read" : "new"} title={t(`kinds.${key}.title`, { ref: item.ref })} detail={`${t(`kinds.${key}.text`)} · ${format.dateTimeCompact(item.at)}`} />;
          return (
            <li key={item.id}>
              {item.bookingId ? (
                <Link href={`/mijn/ritten/${item.bookingId}`} className="block rounded-card">
                  {row}
                </Link>
              ) : (
                row
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
