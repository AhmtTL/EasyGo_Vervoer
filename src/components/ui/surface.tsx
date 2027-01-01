import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";

export function Card({ className, ...rest }: ComponentProps<"div">) {
  return <div {...rest} className={cx("rounded-card border border-hairline bg-surface p-5", className)} />;
}

export function DetailRow({ label, children, strong, total }: { label: ReactNode; children: ReactNode; strong?: boolean; /** Üstü çizgili toplam satırı. */ total?: boolean }) {
  return (
    <div className={cx("flex flex-wrap justify-between gap-x-4 py-1.5", total && "mt-2 border-t border-hairline pt-3.5")}>
      <dt className="text-muted">{label}</dt>
      <dd className={cx("numeric ml-auto text-right", (strong || total) && "font-semibold")}>{children}</dd>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cx("block animate-pulse rounded-[4px] bg-pressed", className)} />;
}

export function SkeletonCard() {
  return (
    <Card className="grid gap-3">
      <Skeleton className="h-4 w-3/5" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-12" />
    </Card>
  );
}
