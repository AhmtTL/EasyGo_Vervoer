import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Locale, Theme } from "@/generated/prisma/client";
import { ApiError } from "@/server/api-error";
import type { StaffActor } from "@/server/audit";
import type { Auth } from "@/server/auth/auth";
import { getAuth } from "@/server/auth/login";
import { currentStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";

export interface Member {
  id: string;
  name: string;
  email: string;
  locale: Locale;
  theme: Theme;
  sessionToken: string;
}

/** Müşteri hesabı. Rol ve durum her istekte veritabanından okunur. */
export async function findMember(auth: Auth, requestHeaders: Headers): Promise<Member | undefined> {
  const result = await auth.api.getSession({ headers: requestHeaders });
  if (!result || result.user.status !== "ACTIVE" || result.user.role !== "CUSTOMER") return undefined;
  const { user, session } = result;
  return { id: user.id, name: user.name, email: user.email, locale: user.locale as Locale, theme: user.theme as Theme, sessionToken: session.token };
}

export function authorizeMember(member: Member | undefined): Member {
  if (!member) throw new ApiError(401, "SIGN_IN_REQUIRED");
  return member;
}

export const memberActor = (member: Member, requestId?: string): StaffActor => ({ id: member.id, label: member.name, requestId });

export const currentMember = cache(async () => findMember(getAuth(), await headers()));

/** Her sayfa kendisi çağırır. Yönetici hesabı müşteri sayfasını açamaz. */
export async function requireMember(): Promise<Member> {
  const member = await currentMember();
  if (!member) redirect((await currentStaff()) ? "/inloggen/geen-toegang" : "/inloggen/uitgelogd");
  return member;
}

/** Girişli müşteriye rezervasyon formunda hazır gelen bilgiler. */
export async function memberContact(): Promise<{ name: string; email: string; phone: string } | undefined> {
  const member = await currentMember();
  if (!member) return undefined;
  const { phone } = await getDb().customer.findUniqueOrThrow({ where: { userId: member.id }, select: { phone: true } });
  return { name: member.name, email: member.email, phone };
}

/** Sitenin üst bölümünde girişin yerini alan bağlantı. */
export async function accountKind(): Promise<"member" | "staff" | undefined> {
  if (await currentMember()) return "member";
  return (await currentStaff()) ? "staff" : undefined;
}
