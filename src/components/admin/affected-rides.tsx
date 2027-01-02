"use client";

import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/feedback";
import { DataTable } from "@/components/ui/controls";
import { useFormat } from "@/i18n/use-format";
import type { AffectedRide } from "@/server/resources";
import { OpenLink, RecordCard, TableFrame } from "./record-card";

/** Kapatmayı engelleyen işler. Hiçbiri kendiliğinden iptal edilmez veya taşınmaz. */
export function AffectedRides({ rides, driver, hours }: { rides: AffectedRide[]; driver?: boolean; /** Kaynak değil, çalışma saati değişiyor. */ hours?: boolean }) {
  const t = useTranslations();
  const format = useFormat();
  const route = (ride: AffectedRide) => `${ride.from} → ${ride.to}`;
  return (
    <div className="grid gap-4">
      <Alert tone="warning" live title={t(hours ? "availability.affected" : "resources.affected", { count: rides.length })}>
        {t(hours ? "availability.affectedText" : driver ? "resources.affectedDriver" : "resources.affectedCar")}
      </Alert>
      <TableFrame>
        <DataTable
          caption={t("customers.rides")}
          rows={rides}
          rowKey={(ride) => ride.id}
          columns={[
            { key: "ref", header: t("ride.reference"), cell: (ride) => <span className="font-semibold">{ride.ref}</span> },
            { key: "route", header: t("ride.ride"), cell: route },
            { key: "pickup", header: t("ride.pickup"), cell: (ride) => format.dateTimeNumeric(ride.pickupAt) },
            { key: "action", header: t("common.action"), cell: (ride) => <OpenLink href={`/admin/requests/${ride.id}`} name={ride.ref} /> },
          ]}
          card={(ride) => (
            <RecordCard
              title={ride.ref}
              rows={[
                [t("ride.ride"), route(ride)],
                [t("ride.pickup"), format.dateTimeNumeric(ride.pickupAt)],
              ]}
            >
              <OpenLink href={`/admin/requests/${ride.id}`} name={ride.ref} block />
            </RecordCard>
          )}
        />
      </TableFrame>
    </div>
  );
}
