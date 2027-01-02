import { z } from "zod";
import { normalizePhone, PHONE } from "@/domain/contact";
import { MAX_RIDES, MAX_STOPS } from "@/domain/trip";
import { contactSubjects } from "@/server/contact";
import { rejectionReasons } from "@/domain/contact";

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);
const email = z.email().max(254);
const phone = z
  .string()
  .max(40)
  .transform(normalizePhone)
  .pipe(z.string().regex(PHONE));
const optionalPhone = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || null)
  .pipe(phone.nullable());
const locale = z.enum(["NL", "EN", "TR"]);
const staffRole = z.enum(["OWNER", "ADMIN"]);
const date = z.iso.date();
const cents = z.int().min(0).max(10_000_000);
const factor = z.int().min(10_000).max(100_000);
const bps = z.int().min(0).max(10_000);
const minute = z.int().min(0).max(1439);
const moment = {
  date: z.union([date, z.literal("")]),
  time: z.union([z.iso.time({ precision: -1 }), z.literal("")]),
  occurrence: z.enum(["first", "second"]).optional(),
  arrival: z.boolean().optional(),
  passengers: z.int().min(1).max(60),
};
const bookingToken = z.string().min(20).max(200);
const dayMinute = z.int().min(0).max(1440);
const assignment = z.object({ vehicleId: z.uuid(), driverId: z.uuid() });
const chosenMoment = { date: moment.date, time: moment.time, occurrence: moment.occurrence };
const specialPrice = z.object({ cents: cents.min(100), reason: text(300) });

export const schemas = {
  loginLink: z.object({ email }),
  loginVerify: z.object({ token: z.string().min(20).max(200) }),
  code: z.object({ code: z.string().trim().transform((value) => value.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/)) }),
  secondFactor: z.object({ code: z.string().trim().min(6).max(30), backup: z.boolean().default(false) }),
  accept: z.object({ token: z.string().min(20).max(200), name: text(120) }),
  invite: z.object({ email, role: staffRole, locale }),
  access: z.object({ role: staffRole, status: z.enum(["ACTIVE", "DISABLED"]), reason: z.string().trim().max(300).optional() }),
  resource: z.discriminatedUnion("type", [
    z.object({ type: z.literal("DRIVER"), name: text(120), phone: optionalPhone, active: z.boolean() }),
    z.object({
      type: z.literal("VEHICLE"),
      name: text(80),
      licensePlate: optionalText(16).transform((value) => value?.toUpperCase() ?? null),
      passengerCapacity: z.int().min(1).max(60),
      status: z.enum(["ACTIVE", "MAINTENANCE", "OUT_OF_SERVICE"]),
      statusNote: optionalText(300),
    }),
  ]),
  block: z
    .object({ resourceId: z.uuid().nullable(), dateFrom: date, dateTo: date, startMinute: dayMinute.nullish(), endMinute: dayMinute.nullish(), reason: text(300) })
    .refine((value) => (value.startMinute == null) === (value.endMinute == null) && (value.startMinute == null || (value.dateFrom === value.dateTo && value.endMinute! > value.startMinute)), { path: ["endMinute"] }),
  approve: z.object({ assignments: z.array(assignment).min(1).max(MAX_RIDES) }),
  reject: z.object({ reason: z.enum(rejectionReasons), note: optionalText(2000) }),
  proposal: z.object({ rides: z.array(z.object({ ...chosenMoment, ...assignment.shape })).min(1).max(MAX_RIDES), prices: z.array(specialPrice.nullable()).max(MAX_RIDES), message: optionalText(600) }),
  proposalOptions: z.object({ rides: z.array(z.object(chosenMoment)).min(1).max(MAX_RIDES), prices: z.array(specialPrice.nullable()).max(MAX_RIDES) }),
  assignment,
  base: z.object({ placeId: z.string().min(1).max(100) }),
  manualBooking: z
    .object({
      quoteId: z.uuid(),
      customerId: z.uuid().nullable(),
      name: text(120),
      email,
      phone,
      locale,
      paymentChoice: z.enum(["ONLINE", "IN_VEHICLE"]),
      inVehicleMethod: z.enum(["CASH", "PIN"]).nullable(),
      acceptanceMethod: z.enum(["PHONE", "EMAIL", "IN_PERSON"]),
      acceptanceNote: optionalText(600),
      internalNote: optionalText(2000),
      accepted: z.literal(true),
      sendMail: z.boolean(),
      assignments: z.array(assignment).min(1).max(MAX_RIDES),
    })
    .refine((value) => (value.paymentChoice === "IN_VEHICLE") === (value.inVehicleMethod !== null), { path: ["inVehicleMethod"] }),
  quotePlan: z.object({ assignments: z.array(assignment.nullable()).max(MAX_RIDES) }),
  dayHours: z.object({ weekday: z.int().min(1).max(7), validFrom: date, hours: z.array(z.object({ startMinute: dayMinute, endMinute: dayMinute })).max(4), keepRides: z.boolean() }),
  exception: z
    .object({ kind: z.enum(["CLOSED", "OTHER_HOURS", "HOLIDAY", "VACATION"]), dateFrom: date, dateTo: date, startMinute: dayMinute.nullable(), endMinute: dayMinute.nullable(), resourceId: z.uuid().nullable(), reason: optionalText(300) })
    .refine((value) => value.kind !== "OTHER_HOURS" || (value.startMinute !== null && value.endMinute !== null && value.endMinute > value.startMinute), { path: ["endMinute"] }),
  customerSettings: z.object({
    showAvailability: z.boolean(),
    slotMinutes: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20), z.literal(30), z.literal(60)]),
    bufferMinutes: z.int().min(0).max(240),
    minimumNoticeMinutes: z.int().min(0).max(10_080),
    maximumAdvanceDays: z.int().min(1).max(730),
    quoteValidityMinutes: z.int().min(5).max(1440),
    proposalReplyMinutes: z.int().min(5).max(10_080),
    airportMarginMinutes: z.int().min(0).max(240),
  }),
  availability: z.object({ locale, points: z.array(z.string().min(1).max(100)).min(2).max(MAX_STOPS + 2), date, passengers: z.int().min(1).max(60) }),
  proposalAnswer: z.object({ token: bookingToken, proposalId: z.uuid(), decision: z.enum(["ACCEPT", "DECLINE"]) }),
  customer: z.object({ name: text(120), email, phone, companyName: optionalText(160), locale, internalNote: optionalText(2000) }),
  /** Kapalı kalemin değeri de doğrulanır; yeniden açıldığında geçersiz değer yayına girmez. */
  tariff: z
    .object({
      perKmCents: cents,
      minimumCents: cents,
      insideBaseCents: cents.min(1).nullable(),
      startEnabled: z.boolean(),
      startCents: cents,
      perMinuteEnabled: z.boolean(),
      perMinuteCents: cents,
      perStopEnabled: z.boolean(),
      perStopCents: cents,
      waitingEnabled: z.boolean(),
      waitingPerMinuteCents: cents,
      nightEnabled: z.boolean(),
      nightMultiplierBps: factor,
      nightStartMinute: minute,
      nightEndMinute: minute,
      weekendEnabled: z.boolean(),
      weekendMultiplierBps: factor,
      holidayEnabled: z.boolean(),
      holidayMultiplierBps: factor,
      outOfRegionEnabled: z.boolean(),
      outOfRegionCents: cents,
      emptyDriveEnabled: z.boolean(),
      emptyDrivePerKmCents: cents,
      returnDiscountEnabled: z.boolean(),
      returnDiscountBps: bps,
      effectiveDate: date,
    })
    // Diğer alanlar hatalıyken de denetlenir; form bütün hataları birlikte gösterir.
    .refine((value) => value.nightStartMinute !== value.nightEndMinute, { path: ["nightEndMinute"], when: ({ value }) => Boolean(value && typeof value === "object") }),
  route: z
    .object({
      originAreaId: z.uuid(),
      destinationAreaId: z.uuid(),
      direction: z.enum(["ONE_WAY", "BOTH"]),
      priceCents: cents.min(1).nullable(),
      active: z.boolean(),
      validFrom: date.nullable(),
      validTo: date.nullable(),
    })
    .refine((value) => !value.validFrom || !value.validTo || value.validFrom <= value.validTo, { path: ["validTo"] }),
  holidays: z
    .object({ holidays: z.array(z.object({ date, name: text(80), active: z.boolean() })).max(200) })
    .refine(({ holidays }) => new Set(holidays.map((day) => day.date)).size === holidays.length, { path: ["date"] }),
  pricePreview: z.object({ metres: z.int().min(1).max(2_000_000), minutes: z.int().min(0).max(2880), pickupDate: date, pickupTime: z.iso.time({ precision: -1 }), originAreaId: z.uuid().nullable(), destinationAreaId: z.uuid().nullable() }),
  policy: z.object({ enabled: z.boolean(), freeMinutes: z.int().min(0).max(43_200), rateBps: bps, capsCents: z.tuple([cents, cents, cents, cents]) }),
  policyPreview: z.object({ grossCents: cents, netLossCents: cents }),
  costs: z.object({ perKmCents: cents.nullable(), perHourCents: cents.nullable(), extraPerRideCents: cents.nullable() }),
  area: z.object({
    name: text(80),
    isCore: z.boolean(),
    active: z.boolean(),
    settlements: z
      .array(z.object({ code: z.string().trim().regex(/^\d{4}$/), name: text(80) }))
      .max(50)
      .refine((items) => new Set(items.map((item) => item.code)).size === items.length),
  }),
  place: z
    .object({
      address: text(200),
      latitude: z.number().min(50.7).max(53.7).nullable(),
      longitude: z.number().min(3.2).max(7.3).nullable(),
      settlementCode: z.string().regex(/^\d{4}$/).nullable().default(null),
      active: z.boolean(),
      names: z.object({ NL: text(60), EN: text(60), TR: text(60) }),
      meetingPoints: z.object({ NL: optionalText(160), EN: optionalText(160), TR: optionalText(160) }),
    })
    .refine((value) => (value.latitude === null) === (value.longitude === null), { path: ["longitude"] })
    .refine((value) => !value.active || value.latitude !== null, { path: ["latitude"] }),
  order: z.object({ direction: z.enum(["up", "down"]) }),
  review: z.object({ reviewOutOfRegion: z.boolean() }),
  trip: z.object({
    /** Yalnız yönetici ucunda okunur. */
    prices: z.array(specialPrice.nullable()).max(MAX_RIDES).optional(),
    locale,
    rides: z
      .array(
        z.object({
          kind: z.enum(["OUT", "RETURN", "EXTRA"]),
          points: z.array(z.string().min(1).max(100).nullable()).min(2).max(MAX_STOPS + 2),
          ...moment,
        }),
      )
      .min(1)
      .max(MAX_RIDES),
  }),
  /** Fiyat gibi tanınmayan alanlar sessizce atılmaz, istek reddedilir. */
  booking: z
    .strictObject({
      quoteId: z.uuid(),
      name: text(120),
      email,
      phone,
      locale,
      paymentChoice: z.enum(["ONLINE", "IN_VEHICLE"]),
      inVehicleMethod: z.enum(["CASH", "PIN"]).nullable(),
      termsVersion: text(40),
      accepted: z.literal(true),
    })
    .refine((value) => (value.paymentChoice === "IN_VEHICLE") === (value.inVehicleMethod !== null), { path: ["inVehicleMethod"] }),
  bookingToken: z.object({ token: bookingToken }),
  bookingLink: z.object({ reference: text(40), email }),
  quoteRequest: z.object({
    name: text(120),
    email,
    phone,
    locale,
    message: optionalText(2000),
    rides: z
      .array(z.object({ ...moment, points: z.array(z.object({ id: z.string().min(1).max(100).nullable(), text: text(200) })).min(2).max(MAX_STOPS + 2) }))
      .min(1)
      .max(MAX_RIDES),
  }),
  contact: z.object({ kind: z.enum(["QUESTION", "COMPLAINT"]), name: text(120), email, subject: z.enum(contactSubjects), reference: optionalText(40), message: text(4000), locale }),
  settlement: z
    .object({ method: z.enum(["CASH", "POS"]), amountCents: cents.min(1), terminalRef: optionalText(40), received: z.literal(true) })
    .refine((value) => value.method === "CASH" || value.terminalRef !== null, { path: ["terminalRef"] }),
  resolution: z.object({ resolution: text(600) }),
  guestCancel: z.object({ token: bookingToken, rideIds: z.array(z.uuid()).min(1).max(MAX_RIDES), free: z.boolean(), reason: optionalText(600) }),
  staffCancel: z.object({ initiator: z.enum(["CUSTOMER", "COMPANY"]), receivedAt: z.iso.datetime({ offset: true }).nullable(), reason: text(600) }),
  decision: z.object({ feeCents: cents, reason: optionalText(1000) }),
  evidence: z.object({ name: text(120), content: z.base64().min(8).max(7_000_000), note: optionalText(300), netLossCents: cents }),
  dispute: z.object({ token: bookingToken, rideId: z.uuid(), message: text(4000) }),
  disputeResolution: z.object({ feeCents: cents, resolution: text(1000) }),
  incident: z.object({ kind: z.enum(["NO_SHOW", "TERMINATED_EARLY"]), reason: text(600) }),
  incidentResolution: z.object({ refundCents: cents, resolution: text(1000) }),
  refundByHand: z.object({ evidenceNote: text(300) }),
  move: z.object({ ...chosenMoment, agreed: z.literal(true) }),
  dayClosing: z.object({ date, countedCents: cents, expectedCents: cents, explanation: optionalText(600) }),
  fakePayment: z.object({ outcome: z.enum(["PAID", "FAILED", "CANCELED", "EXPIRED", "PENDING"]) }),
  preferences: z.object({ locale, theme: z.enum(["SYSTEM", "LIGHT", "DARK"]), reminderEmails: z.boolean() }).partial().refine((value) => Object.keys(value).length > 0),
  register: z.object({ name: text(120), email, locale }),
  profile: z.object({ name: text(120), email, phone }),
  push: z.object({ endpoint: z.url({ protocol: /^https$/ }).max(1000), keys: z.object({ p256dh: text(200), auth: text(100) }) }),
  pushOff: z.object({ endpoint: z.string().min(1).max(1000) }),
  privacyDone: z.object({ note: text(1000) }),
};
