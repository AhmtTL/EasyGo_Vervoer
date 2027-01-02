import type { AcceptanceMethod, InVehicleMethod, Locale, PaymentChoice, Prisma, RideStatus } from "@/generated/prisma/client";
import { TERMS_VERSION } from "@/domain/contact";
import { estimateCosts, type CostRates } from "@/domain/costs";
import { addDays, addMonths, resolveLocalTime, startOfMonth, toLocal, today } from "@/domain/local-time";
import { assessRides, type Assessment, type Assignment, type Conflict, type DriveBetween, type Plan, type RideAssessment } from "@/domain/planning";
import { ApiError } from "@/server/api-error";
import type { StaffActor } from "@/server/audit";
import { cancellationsOf } from "@/server/cancellations";
import { consumeQuote } from "@/server/bookings";
import type { Db } from "@/server/db";
import { approveBooking } from "@/server/decisions";
import { currentCosts } from "@/server/operations";
import { jobOf, loadPlan, spanOf } from "@/server/planning";
import { nextRef } from "@/server/sequence";
import { quoteRides, rideView } from "@/server/trips";

type Tx = Prisma.TransactionClient;
export const PAGE_SIZE = 20;
const open = ["PENDING", "ALTERNATIVE_PROPOSED"] as const;
const DAY = 24 * 3_600_000;

const withRides = { rides: { orderBy: { seq: "asc" }, include: { acceptedQuoteRide: { include: quoteRides.rides.include }, assignments: { where: { endedAt: null }, include: { vehicle: true, driver: true } } } } } satisfies Prisma.BookingInclude;
type WithRides = Prisma.BookingGetPayload<{ include: typeof withRides }>;
const jobsOf = (booking: WithRides) => booking.rides.map((ride) => jobOf(ride.acceptedQuoteRide));
const routeOf = (stops: { label: string }[]) => ({ from: stops[0]?.label ?? "", to: stops.at(-1)?.label ?? "" });

export const dayStart = (date: string) => {
  const result = resolveLocalTime(date, "00:00");
  return new Date(result.kind === "valid" ? result.instant : `${date}T00:00:00Z`);
};

/** Karar bekleyen bütün talepler; her biri tek başına güncel takvimle denetlenir. */
export async function openRequests(db: Db, drive: DriveBetween) {
  const bookings = await db.booking.findMany({ where: { status: { in: [...open] } }, include: withRides, orderBy: { createdAt: "asc" }, take: 200 });
  const pending = bookings.filter((booking) => booking.status === "PENDING");
  const plan = pending.length ? await loadPlan(db, drive, ...spanOf(pending.flatMap(jobsOf))) : null;
  const rows = await Promise.all(
    bookings.map(async (booking) => {
      const first = booking.rides[0]!;
      // Rota hizmeti yanıt vermezse liste yine açılır; durum ayrıntıda denetlenir.
      const conflicts = plan && booking.status === "PENDING" ? await assessRides(plan, jobsOf(booking)).then((all) => all.flatMap((item) => item.conflicts)).catch(() => []) : [];
      return {
        id: booking.id,
        ref: booking.ref,
        ...routeOf(first.acceptedQuoteRide.stops),
        pickupAt: first.pickupAt.toISOString(),
        createdAt: booking.createdAt.toISOString(),
        rides: booking.rides.length,
        customer: booking.contactName,
        phone: booking.contactPhone,
        state: booking.status === "ALTERNATIVE_PROPOSED" ? ("proposed" as const) : first.pickupAt <= new Date() ? ("passed" as const) : conflicts.length ? ("conflict" as const) : ("new" as const),
        totalCents: booking.rides.reduce((sum, ride) => sum + ride.acceptedQuoteRide.grossCents, 0),
      };
    }),
  );
  return rows.sort((a, b) => a.pickupAt.localeCompare(b.pickupAt));
}
export type RequestRow = Awaited<ReturnType<typeof openRequests>>[number];

export interface RideFilter {
  search: string;
  month: string | null;
  status: RideStatus | null;
  resourceId: string | null;
  page: number;
}

export async function listRides(db: Db, { search, month, status, resourceId, page }: RideFilter) {
  const contains = { contains: search, mode: "insensitive" as const };
  const where: Prisma.RideWhereInput = {
    ...(status && { status }),
    ...(month && { pickupAt: { gte: dayStart(`${month}-01`), lt: dayStart(addMonths(`${month}-01`, 1)) } }),
    ...(resourceId && { assignments: { some: { endedAt: null, OR: [{ vehicle: { resourceId } }, { driver: { resourceId } }] } } }),
    ...(search && { OR: [{ booking: { ref: contains } }, { booking: { contactName: contains } }, { acceptedQuoteRide: { stops: { some: { address: contains } } } }] }),
  };
  const [total, rides] = await Promise.all([
    db.ride.count({ where }),
    db.ride.findMany({ where, orderBy: [{ pickupAt: "desc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { booking: { select: { id: true, ref: true, status: true, contactName: true } }, acceptedQuoteRide: { select: { grossCents: true, stops: { orderBy: { seq: "asc" }, select: { label: true } } } } } }),
  ]);
  return {
    total,
    rows: rides.map(({ id, status: state, pickupAt, booking, acceptedQuoteRide }) => ({ id, bookingId: booking.id, ref: booking.ref, customer: booking.contactName, bookingStatus: booking.status, status: state, pickupAt: pickupAt.toISOString(), ...routeOf(acceptedQuoteRide.stops), grossCents: acceptedQuoteRide.grossCents })),
  };
}
export type RideRow = Awaited<ReturnType<typeof listRides>>["rows"][number];

const neighbour = (busy: Assessment["next"]) => busy && { ref: busy.ref, bookingId: busy.bookingId, start: new Date(busy.start).toISOString(), end: new Date(busy.end).toISOString() };

/** Yönetici ekranındaki planlama satırları. Sonraki iş varsa üsse dönüş yazılmaz; o sürüş sonraki işin yaklaşmasıdır. */
function planningView(result: RideAssessment, ride: { metres: number; seconds: number; grossCents: number; vatBps: number }, rates: CostRates) {
  const { approach, onward, previous, next } = result.vehicle;
  const costs =
    approach && onward
      ? estimateCosts(rates, { emptyBeforeMetres: approach.metres, loadedMetres: ride.metres, emptyAfterMetres: next ? 0 : onward.metres, totalSeconds: approach.seconds + ride.seconds + (next ? 0 : onward.seconds), grossCents: ride.grossCents, vatBps: ride.vatBps })
      : null;
  return {
    vehicleId: result.vehicle.resourceId,
    vehicle: result.vehicle.name,
    driverId: result.driver.resourceId,
    driver: result.driver.name,
    conflicts: result.conflicts,
    freeVehicles: result.freeVehicles,
    freeDrivers: result.freeDrivers,
    previous: neighbour(previous),
    next: neighbour(next),
    approach,
    onward,
    costs,
  };
}
export type PlanningView = ReturnType<typeof planningView>;

export const resourceOptions = (plan: Plan) => {
  const pick = (items: Plan["vehicles"]) => items.filter((item) => item.active).map(({ id, name, capacity }) => ({ id, name, capacity }));
  return { vehicles: pick(plan.vehicles), drivers: pick(plan.drivers) };
};

export async function getRequest(db: Db, drive: DriveBetween, id: string) {
  const booking = await db.booking.findUnique({
    where: { id },
    include: { ...withRides, decidedBy: { select: { name: true } }, recordedBy: { select: { name: true } }, customer: { select: { id: true, companyName: true } }, proposals: { orderBy: { createdAt: "desc" }, include: { quote: { include: quoteRides } } } },
  });
  if (!booking) throw new ApiError(404, "NOT_FOUND");
  const jobs = jobsOf(booking);
  const plan = await loadPlan(db, drive, ...spanOf(jobs), { bookingId: id });
  const assigned = booking.rides.map(({ assignments: [item] }) => item && { vehicleId: item.vehicle.resourceId, driverId: item.driver.resourceId });
  const decided = !["PENDING", "ALTERNATIVE_PROPOSED", "CONFIRMED"].includes(booking.status);
  const [planning, rates, history, cancellations, incidents] = await Promise.all([
    // Rota hizmeti yoksa karar ekranı yine açılır, ama planlama bilinmeden onay verilemez.
    decided ? null : assessRides(plan, jobs, assigned).catch(() => null),
    currentCosts(db),
    db.auditLog.findMany({ where: { targetType: "booking", targetId: id }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, action: true, actorLabel: true, createdAt: true } }),
    cancellationsOf(db, id),
    db.rideIncident.findMany({ where: { ride: { bookingId: id } }, select: { id: true, kind: true, resolvedAt: true } }),
  ]);
  const active = booking.proposals.find((item) => item.status === "ACTIVE");
  return {
    id,
    ref: booking.ref,
    status: booking.status,
    source: booking.source,
    revision: booking.revision,
    createdAt: booking.createdAt.toISOString(),
    customer: { id: booking.customer.id, name: booking.contactName, email: booking.contactEmail, phone: booking.contactPhone, company: booking.customer.companyName, locale: booking.locale },
    paymentChoice: booking.paymentChoice,
    inVehicleMethod: booking.inVehicleMethod,
    acceptanceMethod: booking.acceptanceMethod,
    acceptanceNote: booking.acceptanceNote,
    recordedBy: booking.recordedBy?.name ?? null,
    decidedBy: booking.decidedBy?.name ?? null,
    decidedAt: booking.decidedAt?.toISOString() ?? null,
    customerReason: booking.customerReason,
    internalNote: booking.internalNote,
    passed: booking.rides.some((ride) => ride.pickupAt <= new Date()),
    rides: booking.rides.map((ride, index) => ({
      id: ride.id,
      status: ride.status,
      revision: ride.revision,
      ...rideView(ride.acceptedQuoteRide),
      standardCents: ride.acceptedQuoteRide.standardCents,
      manualReason: ride.acceptedQuoteRide.manualReason,
      assigned: assigned[index] ?? null,
      planning: planning && planningView(planning[index]!, ride.acceptedQuoteRide, rates),
    })),
    totalCents: booking.rides.reduce((sum, ride) => sum + ride.acceptedQuoteRide.grossCents, 0),
    proposal: active ? { id: active.id, expiresAt: active.expiresAt.toISOString(), secondsLeft: Math.max(0, Math.round((active.expiresAt.getTime() - Date.now()) / 1000)), message: active.message, totalCents: active.quote.totalCents, rides: active.quote.rides.map(rideView) } : null,
    resources: resourceOptions(plan),
    cancellations: [...cancellations.values()],
    incidents: incidents.map(({ id: key, kind, resolvedAt }) => ({ id: key, kind, open: !resolvedAt })),
    history: history.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })),
  };
}
export type RequestDetail = Awaited<ReturnType<typeof getRequest>>;

export async function overview(db: Db, drive: DriveBetween) {
  const date = today();
  const [requests, rides] = await Promise.all([openRequests(db, drive), db.ride.findMany({ where: { pickupAt: { gte: dayStart(date), lt: dayStart(addDays(date, 1)) }, status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] } }, orderBy: { pickupAt: "asc" }, include: { booking: { select: { id: true, ref: true } }, acceptedQuoteRide: { select: { seconds: true, stops: { orderBy: { seq: "asc" }, select: { label: true } } } } } })]);
  return {
    now: new Date().toISOString(),
    requests,
    today: rides.map(({ id, status, pickupAt, booking, acceptedQuoteRide: { seconds, stops } }) => ({ id, bookingId: booking.id, ref: booking.ref, status, pickupAt: pickupAt.toISOString(), endsAt: new Date(pickupAt.getTime() + seconds * 1000).toISOString(), ...routeOf(stops) })),
  };
}
export type Overview = Awaited<ReturnType<typeof overview>>;

export interface CalendarEntry {
  id: string;
  kind: "pending" | "confirmed" | "inProgress" | "completed" | "hold" | "conflict" | "blocked";
  start: string;
  end: string;
  ref: string | null;
  bookingId: string | null;
  route: { from: string; to: string } | null;
  customer: { name: string; phone: string } | null;
  resources: { id: string; name: string }[];
  reason: string | null;
  expiresAt: string | null;
  /** Yalnız elle konan kapanış kaldırılabilir. */
  blockId: string | null;
}

/** [from, to) aralığındaki işler, süreli tutmalar, kapanışlar ve karar bekleyen talepler. */
export async function calendar(db: Db, drive: DriveBetween, from: string, to: string): Promise<{ entries: CalendarEntry[]; resources: { id: string; type: "VEHICLE" | "DRIVER"; name: string }[] }> {
  const [start, end] = [dayStart(from), dayStart(to)];
  const [blocks, pending, resources, exceptions] = await Promise.all([
    db.block.findMany({
      where: { active: true, startsAt: { lt: end }, endsAt: { gt: start } },
      orderBy: { startsAt: "asc" },
      include: { ride: { include: { booking: { select: { id: true, ref: true, contactName: true, contactPhone: true } }, acceptedQuoteRide: { select: { seconds: true, waitingMinutes: true, stops: { orderBy: { seq: "asc" }, select: { label: true } } } } } } },
    }),
    db.booking.findMany({ where: { status: "PENDING", rides: { some: { pickupAt: { gte: new Date(start.getTime() - DAY), lt: end } } } }, include: withRides }),
    db.resource.findMany({ orderBy: { createdAt: "asc" }, include: { vehicle: { select: { name: true } }, driver: { select: { name: true } } } }),
    db.dayException.findMany({ where: { kind: { not: "OTHER_HOURS" }, dateFrom: { lt: new Date(to) }, dateTo: { gte: new Date(from) } } }),
  ]);
  const named = resources.map(({ id, type, vehicle, driver }) => ({ id, type, name: (vehicle ?? driver)!.name }));
  const nameOf = (id: string) => named.filter((item) => item.id === id).map(({ name }) => ({ id, name }));
  const entries = new Map<string, CalendarEntry>();
  for (const block of blocks) {
    const { ride } = block;
    // Aracın ve şoförün bloğu takvimde tek iştir.
    const id = ride ? `${block.type}-${ride.id}` : block.id;
    const found = entries.get(id);
    if (found) {
      found.resources.push(...nameOf(block.resourceId));
      continue;
    }
    entries.set(id, {
      id,
      kind: !ride ? "blocked" : block.type === "HOLD" ? "hold" : ride.status === "IN_PROGRESS" ? "inProgress" : ride.status === "COMPLETED" ? "completed" : "confirmed",
      start: block.startsAt.toISOString(),
      end: (ride ? new Date(block.startsAt.getTime() + ride.acceptedQuoteRide.seconds * 1000 + ride.acceptedQuoteRide.waitingMinutes * 60_000) : block.endsAt).toISOString(),
      ref: ride?.booking.ref ?? null,
      bookingId: ride?.booking.id ?? null,
      route: ride && routeOf(ride.acceptedQuoteRide.stops),
      customer: ride && { name: ride.booking.contactName, phone: ride.booking.contactPhone },
      resources: nameOf(block.resourceId),
      reason: block.reason,
      expiresAt: block.expiresAt?.toISOString() ?? null,
      blockId: block.type === "CLOSED" ? block.id : null,
    });
  }
  if (pending.length) {
    const plan = await loadPlan(db, drive, ...spanOf(pending.flatMap(jobsOf)));
    for (const booking of pending) {
      const jobs = jobsOf(booking);
      const results = await assessRides(plan, jobs).catch(() => null);
      booking.rides.forEach((ride, index) => {
        entries.set(ride.id, {
          id: ride.id,
          kind: results?.[index]!.conflicts.length ? "conflict" : "pending",
          start: ride.pickupAt.toISOString(),
          end: new Date(jobs[index]!.end).toISOString(),
          ref: booking.ref,
          bookingId: booking.id,
          route: routeOf(ride.acceptedQuoteRide.stops),
          customer: { name: booking.contactName, phone: booking.contactPhone },
          resources: [],
          reason: null,
          expiresAt: null,
          blockId: null,
        });
      });
    }
  }
  for (const item of exceptions) {
    const [first, last] = [item.dateFrom, item.dateTo].map((date) => date.toISOString().slice(0, 10)) as [string, string];
    for (let date = first < from ? from : first; date <= last && date < to; date = addDays(date, 1)) {
      entries.set(`${item.id}-${date}`, { id: `${item.id}-${date}`, kind: "blocked", start: dayStart(date).toISOString(), end: new Date(dayStart(addDays(date, 1)).getTime() - 60_000).toISOString(), ref: null, bookingId: null, route: null, customer: null, resources: item.resourceId ? nameOf(item.resourceId) : [], reason: item.reason ?? item.kind, expiresAt: null, blockId: null });
    }
  }
  return { entries: [...entries.values()].filter((item) => item.end > start.toISOString() && item.start < end.toISOString()).sort((a, b) => a.start.localeCompare(b.start)), resources: named };
}
export type CalendarData = Awaited<ReturnType<typeof calendar>>;
export const firstOfMonth = () => startOfMonth(today()).slice(0, 7);
export const localDate = (at: Date) => toLocal(at.toISOString()).date;

export interface ManualInput {
  quoteId: string;
  customerId: string | null;
  name: string;
  email: string;
  phone: string;
  locale: Locale;
  paymentChoice: PaymentChoice;
  inVehicleMethod: InVehicleMethod | null;
  acceptanceMethod: Exclude<AcceptanceMethod, "WEB">;
  acceptanceNote: string | null;
  internalNote: string | null;
  sendMail: boolean;
  assignments: Assignment[];
}

/** BR-07: telefonla alınan rit aynı takvim denetiminden geçer ve müşterinin onayıyla birlikte tek işlemde kesinleşir. */
export async function createManualBooking(tx: Tx, drive: DriveBetween, actor: StaffActor, input: ManualInput): Promise<string> {
  await consumeQuote(tx, input.quoteId);
  const quote = await tx.quote.findUniqueOrThrow({ where: { id: input.quoteId }, include: { rides: { orderBy: { seq: "asc" } } } });
  const { name, email, phone, locale } = input;
  const customer = input.customerId ? await tx.customer.findFirst({ where: { id: input.customerId, anonymizedAt: null }, select: { id: true } }) : await tx.customer.create({ data: { name, email: email.toLowerCase(), phone, locale }, select: { id: true } });
  if (!customer) throw new ApiError(404, "NOT_FOUND", { field: "customerId" });
  const booking = await tx.booking.create({
    data: {
      ref: await nextRef(tx, "booking"),
      source: "MANUAL",
      customerId: customer.id,
      initialQuoteId: quote.id,
      contactName: name,
      contactEmail: email.toLowerCase(),
      contactPhone: phone,
      locale,
      termsVersion: TERMS_VERSION,
      acceptedAt: new Date(),
      acceptanceMethod: input.acceptanceMethod,
      acceptanceNote: input.acceptanceNote,
      recordedById: actor.id,
      paymentChoice: input.paymentChoice,
      inVehicleMethod: input.inVehicleMethod,
      internalNote: input.internalNote,
      rides: { create: quote.rides.map(({ id, seq, pickupAt }) => ({ seq, acceptedQuoteRideId: id, pickupAt })) },
    },
  });
  // Çevrim içi ödeyecek müşteri bağlantıyı yalnız e-postayla alabilir.
  return approveBooking(tx, drive, actor, booking.id, null, input.assignments, input.sendMail || input.paymentChoice === "ONLINE");
}

/** Kaydedilmemiş teklifin takvim denetimi; manuel rit sihirbazı kullanır. */
export async function planQuote(db: Db, drive: DriveBetween, quoteId: string, chosen: (Assignment | undefined)[] = []) {
  const quote = await db.quote.findUnique({ where: { id: quoteId }, include: quoteRides });
  if (!quote) throw new ApiError(404, "NOT_FOUND");
  const jobs = quote.rides.map(jobOf);
  const [plan, rates] = await Promise.all([loadPlan(db, drive, ...spanOf(jobs)), currentCosts(db)]);
  const results = await assessRides(plan, jobs, chosen);
  return { rides: results.map((result, index) => planningView(result, quote.rides[index]!, rates)), resources: resourceOptions(plan) };
}
export type QuotePlan = Awaited<ReturnType<typeof planQuote>>;
export type PlanConflict = Conflict & { ride: number };
