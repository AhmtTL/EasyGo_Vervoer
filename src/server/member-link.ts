import { ApiError } from "@/server/api-error";
import { getAuth } from "@/server/auth/login";
import { findMember } from "@/server/auth/member";
import { getDb } from "@/server/db";
import { getEnv } from "@/server/env";
import { memberBooking } from "@/server/member";

/** Ortak sayfanın kişisel anahtarı yalnız yönlendirmede, adresin # bölümünde bulunur. */
export async function openWithToken(request: Request, id: string, path: "/betalen" | "/aanvraag/annuleren"): Promise<Response> {
  const go = (to: string) => new Response(null, { status: 303, headers: { location: to, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
  const member = await findMember(getAuth(), request.headers);
  if (!member) return go("/inloggen/uitgelogd");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return go("/mijn/ritten");
  try {
    return go(`${path}#${(await memberBooking(getDb(), getEnv().BETTER_AUTH_SECRET, member.id, id)).token}`);
  } catch (error) {
    if (error instanceof ApiError) return go("/mijn/ritten");
    throw error;
  }
}
