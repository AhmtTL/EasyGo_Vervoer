import { LOCALE_COOKIE, THEME_COOKIE } from "@/i18n/config";
import { ApiError } from "@/server/api-error";
import { createAuth, LOGIN_LINK_MINUTES, type Auth } from "@/server/auth/auth";
import { seal } from "@/server/crypto";
import { getDb, type Db } from "@/server/db";
import { getEnv } from "@/server/env";
import { limit } from "@/server/rate-limit";

export const STAFF_ROLES = ["OWNER", "ADMIN"] as const;

/** Bağlantı istek sırasında gönderilmez; şifreli olarak kuyruğa girer. */
export function queueLoginLink(db: Db, secret: string) {
  return async (email: string, token: string) => {
    const user = await db.user.findUniqueOrThrow({ where: { email }, select: { locale: true } });
    await db.outboxEvent.create({
      data: {
        eventKey: `login:${crypto.randomUUID()}`,
        type: "auth.login_link",
        payload: { email, locale: user.locale },
        sealedPayload: seal(secret, token),
        sealedExpiresAt: new Date(Date.now() + LOGIN_LINK_MINUTES * 60_000),
      },
    });
  };
}

const store = globalThis as typeof globalThis & { easygoAuth?: Auth };
export function getAuth(): Auth {
  const env = getEnv();
  return (store.easygoAuth ??= createAuth({
    db: getDb(),
    baseURL: env.APP_URL,
    secret: env.BETTER_AUTH_SECRET,
    sendLoginLink: queueLoginLink(getDb(), env.BETTER_AUTH_SECRET),
  }));
}

/** Better Auth'un hız sınırı ve kaynak denetimi yalnız handler'da çalışır; bu yüzden çağrılar oradan geçer. */
export function callAuth(auth: Auth, baseURL: string, request: Request, path: string, body?: object): Promise<Response> {
  const headers = new Headers({ origin: new URL(baseURL).origin });
  for (const name of ["cookie", "user-agent", "x-forwarded-for"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (body) headers.set("content-type", "application/json");
  return auth.handler(new Request(`${new URL(baseURL).origin}/api/auth${path}`, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) }));
}

/** Hesabın var olup olmadığı yanıttan anlaşılmaz. */
export async function requestLoginLink(db: Db, auth: Auth, baseURL: string, request: Request, input: string): Promise<void> {
  const email = input.toLowerCase();
  await limit(db, `login:${email}`, 5, 15 * 60);
  const user = await db.user.findFirst({ where: { email, status: "ACTIVE", role: { in: [...STAFF_ROLES] } }, select: { id: true } });
  if (user) await callAuth(auth, baseURL, request, "/sign-in/magic-link", { email });
}

export type NextStep = "admin" | "security" | "two-factor" | "login";

const codes: Record<string, [number, string]> = {
  INVALID_CODE: [422, "CODE_INVALID"],
  INVALID_BACKUP_CODE: [422, "CODE_INVALID"],
  INVALID_TWO_FACTOR_COOKIE: [401, "SIGN_IN_REQUIRED"],
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: [401, "SIGN_IN_REQUIRED"],
  TOTP_NOT_ENABLED: [409, "TWO_FACTOR_INACTIVE"],
  TOTP_ALREADY_ENABLED: [409, "TWO_FACTOR_ACTIVE"],
  INVITATION_INVALID: [410, "INVITATION_INVALID"],
  EMAIL_IN_USE: [409, "EMAIL_IN_USE"],
};

/** Kitaplık yanıtını kendi hata sözleşmemize çevirir. Oturum anahtarı gövdede istemciye dönmez. */
export async function readAuth<T = Record<string, unknown>>(response: Response, fallback = "SIGN_IN_REQUIRED"): Promise<T> {
  if (response.ok) return (await response.json()) as T;
  if (response.status === 429) throw new ApiError(429, "RATE_LIMITED");
  const body = (await response.json().catch(() => ({}))) as { code?: string };
  const [status, code] = codes[body.code ?? ""] ?? [response.status >= 500 ? 503 : 401, response.status >= 500 ? "UNEXPECTED" : fallback];
  throw new ApiError(status, code);
}

export function cookiesOf(...responses: Response[]): Headers {
  const headers = new Headers();
  for (const response of responses) for (const cookie of response.headers.getSetCookie()) headers.append("set-cookie", cookie);
  return headers;
}

/** Tamamlanan girişte son giriş zamanı yazılır ve kayıtlı dil ile tema çerezlere geçer. */
export async function completeLogin(db: Db, userId: string, headers: Headers): Promise<void> {
  const user = await db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() }, select: { locale: true, theme: true } });
  for (const [name, value] of [[LOCALE_COOKIE, user.locale], [THEME_COOKIE, user.theme]] as const) {
    headers.append("set-cookie", `${name}=${value.toLowerCase()}; Path=/; Max-Age=31536000; SameSite=Lax`);
  }
}
