type RideStatus = "PENDING" | "CONFIRMED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | "NOT_ACCEPTED";
type PaymentAttemptStatus = "CREATED" | "OPEN" | "PENDING" | "PAID" | "FAILED" | "CANCELED" | "EXPIRED" | "UNKNOWN";

/** Ödenecek yolculuk durumları; reddedilen veya iptal edilen yolculuğun borcu yoktur. */
export const payableRides: RideStatus[] = ["CONFIRMED", "IN_PROGRESS", "COMPLETED"];

export interface RideBalance {
  rideId: string;
  grossCents: number;
  paidCents: number;
  openCents: number;
}

export function rideBalances(rides: { id: string; status: RideStatus; grossCents: number; allocations: { amountCents: number }[] }[]): RideBalance[] {
  return rides.map(({ id, status, grossCents, allocations }) => {
    const paidCents = allocations.reduce((sum, item) => sum + item.amountCents, 0);
    return { rideId: id, grossCents, paidCents, openCents: payableRides.includes(status) ? Math.max(0, grossCents - paidCents) : 0 };
  });
}

export const openTotal = (balances: RideBalance[]) => balances.reduce((sum, item) => sum + item.openCents, 0);

/** Tahsilatı ritlere sırayla dağıtır. Borçtan fazlası dağıtılamaz; böyle bir tutar incelemeye gider. */
export function allocate(amountCents: number, balances: RideBalance[]): { rideId: string; amountCents: number }[] | undefined {
  if (amountCents <= 0 || amountCents > openTotal(balances)) return undefined;
  let left = amountCents;
  return balances.flatMap(({ rideId, openCents }) => {
    const part = Math.min(left, openCents);
    left -= part;
    return part > 0 ? [{ rideId, amountCents: part }] : [];
  });
}

export type PaymentState = "notDue" | "onlineDue" | "inVehicle" | "checking" | "paid" | "failed" | "review";

/** Ödeme durumu randevu durumundan ayrıdır: başarısız deneme randevuyu bozmaz (BR-08). */
export function paymentState({ status, choice, balances, attempt, review }: { status: string; choice: "ONLINE" | "IN_VEHICLE"; balances: RideBalance[]; attempt?: PaymentAttemptStatus; review: boolean }): PaymentState {
  if (review) return "review";
  if (!["CONFIRMED", "COMPLETED", "CANCELLED"].includes(status)) return "notDue";
  if (openTotal(balances) === 0) return balances.some((item) => item.paidCents > 0) ? "paid" : "notDue";
  if (attempt === "PENDING" || attempt === "UNKNOWN") return "checking";
  if (choice === "IN_VEHICLE") return "inVehicle";
  return attempt && ["FAILED", "CANCELED", "EXPIRED"].includes(attempt) ? "failed" : "onlineDue";
}

