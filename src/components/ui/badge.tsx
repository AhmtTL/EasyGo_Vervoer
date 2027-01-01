import { ArrowLeftRight, Ban, CarFront, Check, Clock, Euro, Flag, Minus, RotateCw, X, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { cx } from "./cx";

type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const soft: Record<Tone, string> = {
  neutral: "bg-subtle text-muted",
  info: "bg-info-soft text-info",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};
const line: Record<Tone, string> = {
  neutral: "border-outline text-muted",
  info: "border-info text-info",
  success: "border-success text-success",
  warning: "border-warning text-warning",
  danger: "border-danger text-danger",
};

const ride = {
  pending: ["warning", Clock],
  confirmed: ["success", Check],
  proposed: ["info", ArrowLeftRight],
  rejected: ["danger", Ban],
  withdrawn: ["neutral", Minus],
  expired: ["neutral", Clock],
  cancelled: ["danger", X],
  inProgress: ["info", CarFront],
  completed: ["success", Flag],
} satisfies Record<string, [Tone, LucideIcon]>;

const payment = {
  notDue: "neutral",
  onlineDue: "warning",
  inVehicle: "info",
  checking: "info",
  paid: "success",
  failed: "danger",
  review: "warning",
} satisfies Record<string, Tone>;

const refund = {
  reviewing: "warning",
  requested: "info",
  pending: "info",
  partial: "info",
  full: "success",
  failed: "danger",
  manual: "warning",
} satisfies Record<string, Tone>;

export type RideStatusKey = keyof typeof ride;
export type PaymentStatusKey = keyof typeof payment;
export type RefundStatusKey = keyof typeof refund;
export const rideStatuses = Object.keys(ride) as RideStatusKey[];
export const paymentStatuses = Object.keys(payment) as PaymentStatusKey[];
export const refundStatuses = Object.keys(refund) as RefundStatusKey[];

const shape = "inline-flex min-h-8 items-center gap-1.5 py-1 pr-3 pl-2.5 text-label font-semibold";

// Üç durum ailesi biçimle de ayrılır: dolu hap, düz çerçeve, kesik çerçeve.
export function RideStatus({ status }: { status: RideStatusKey }) {
  const t = useTranslations("ride.status");
  const [tone, Icon] = ride[status];
  return (
    <span className={cx(shape, "rounded-pill", soft[tone])}>
      <Icon aria-hidden className="size-4 shrink-0" />
      {t(status)}
    </span>
  );
}

export function PaymentStatus({ status }: { status: PaymentStatusKey }) {
  const t = useTranslations("ride.payment");
  return (
    <span className={cx(shape, "rounded-[4px] border bg-surface", line[payment[status]])}>
      <Euro aria-hidden className="size-4 shrink-0" />
      {t(status)}
    </span>
  );
}

export function RefundStatus({ status }: { status: RefundStatusKey }) {
  const t = useTranslations("ride.refund");
  return (
    <span className={cx(shape, "rounded-[4px] border border-dashed bg-surface", line[refund[status]])}>
      <RotateCw aria-hidden className="size-4 shrink-0" />
      {t(status)}
    </span>
  );
}
