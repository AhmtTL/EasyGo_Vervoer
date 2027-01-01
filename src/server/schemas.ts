import { z } from "zod";

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);
const email = z.email().max(254);
/** Ülke koduyla telefon; 06… Hollanda numarası sayılır, boşluk ve ayraçlar saklanmaz. */
const phone = z
  .string()
  .transform((value) => value.replace(/[\s()./-]/g, "").replace(/^00/, "+").replace(/^0(?=[1-9])/, "+31"))
  .pipe(z.string().regex(/^\+\d{8,15}$/));
const optionalPhone = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || null)
  .pipe(phone.nullable());
const locale = z.enum(["NL", "EN", "TR"]);
const staffRole = z.enum(["OWNER", "ADMIN"]);
const date = z.iso.date();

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
  block: z.object({ resourceId: z.uuid(), dateFrom: date, dateTo: date, reason: text(300) }),
  customer: z.object({ name: text(120), email, phone, companyName: optionalText(160), locale, internalNote: optionalText(2000) }),
  preferences: z.object({ locale, theme: z.enum(["SYSTEM", "LIGHT", "DARK"]) }),
};
