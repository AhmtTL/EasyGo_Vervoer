import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Locale, Theme, UserRole } from "@/generated/prisma/client";
import { ApiError } from "@/server/api-error";
import type { Actor } from "@/server/audit";
import type { Auth } from "@/server/auth/auth";
import { getAuth } from "@/server/auth/login";

export interface Staff {
  id: string;
  name: string;
  email: string;
  role: Extract<UserRole, "OWNER" | "ADMIN">;
  locale: Locale;
  theme: Theme;
  twoFactorEnabled: boolean;
  sessionToken: string;
}

/** Rol ve durum her istekte veritabanından okunur; çerezdeki eski yetki geçerli sayılmaz. */
export async function findStaff(auth: Auth, requestHeaders: Headers): Promise<Staff | undefined> {
  const result = await auth.api.getSession({ headers: requestHeaders });
  if (!result) return undefined;
  const { user, session } = result;
  if (user.status !== "ACTIVE" || (user.role !== "OWNER" && user.role !== "ADMIN")) return undefined;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    locale: user.locale as Locale,
    theme: user.theme as Theme,
    twoFactorEnabled: user.twoFactorEnabled === true,
    sessionToken: session.token,
  };
}

export type Access = "pending" | "staff" | "owner";

/** pending: ikinci adımı henüz kurulmamış oturum; yalnız kurulum ve çıkış yapabilir. */
export function authorize(staff: Staff | undefined, access: Access): Staff {
  if (!staff) throw new ApiError(401, "SIGN_IN_REQUIRED");
  if (access !== "pending" && !staff.twoFactorEnabled) throw new ApiError(403, "TWO_FACTOR_REQUIRED");
  if (access === "owner" && staff.role !== "OWNER") throw new ApiError(403, "FORBIDDEN");
  return staff;
}

export const actorOf = (staff: Staff, requestId?: string): Actor => ({ id: staff.id, label: staff.name, requestId });

export const currentStaff = cache(async () => findStaff(getAuth(), await headers()));

/** Sayfalar için: eksik adımda ilgili ekrana yönlendirir. Her sayfa kendisi çağırır, yerleşime güvenilmez. */
export async function requireStaff(): Promise<Staff> {
  const staff = await currentStaff();
  if (!staff) redirect("/admin/login");
  if (!staff.twoFactorEnabled) redirect("/admin/setup");
  return staff;
}
