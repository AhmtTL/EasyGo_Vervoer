import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { magicLink, twoFactor } from "better-auth/plugins";
import { z } from "zod";
import { ApiError } from "@/server/api-error";
import type { Db } from "@/server/db";
import { acceptInvitation } from "@/server/invitations";

interface AuthOptions {
  db: Db;
  baseURL: string;
  secret: string;
  sendLoginLink: (email: string, token: string) => Promise<void>;
}

export const LOGIN_LINK_MINUTES = 15;

/**
 * İkinci adım eklentisi kendiliğinden yalnız parolalı girişi durdurur. Buradaki tek giriş yolu e-posta bağlantısı
 * olduğu için aynı denetim bağlantı doğrulamasına bağlanır: adımı açmış kullanıcı kod girmeden oturum açamaz.
 * Adım varsayılan olarak kapalıdır; her kullanıcı Ayarlar → Güvenlik ekranından açar.
 */
function secondFactor() {
  const plugin = twoFactor({ issuer: "EasyGo Vervoer", allowPasswordless: true });
  const [hook] = plugin.hooks.after;
  hook!.matcher = (context) => context.path === "/magic-link/verify";
  return plugin;
}

/** Davet kabulü kullanıcıyı açar ve aynı istekte oturum çerezini yazar. */
const staffInvitations = (db: Db) =>
  ({
    id: "staff-invitations",
    endpoints: {
      acceptStaffInvitation: createAuthEndpoint(
        "/staff/accept",
        { method: "POST", body: z.object({ token: z.string().min(20).max(200), name: z.string().trim().min(1).max(120) }) },
        async (ctx) => {
          const created = await acceptInvitation(db, ctx.body).catch((error: unknown) => {
            if (error instanceof ApiError) throw new APIError("BAD_REQUEST", { code: error.code, message: error.code });
            throw error;
          });
          const user = await ctx.context.internalAdapter.findUserById(created.id);
          const session = user && (await ctx.context.internalAdapter.createSession(user.id));
          if (!session) throw new APIError("UNAUTHORIZED", { code: "SIGN_IN_REQUIRED", message: "SIGN_IN_REQUIRED" });
          await setSessionCookie(ctx, { session, user });
          return ctx.json({ userId: user.id });
        },
      ),
    },
    rateLimit: [{ pathMatcher: (path) => path === "/staff/accept", window: 60, max: 10 }],
  }) satisfies BetterAuthPlugin;

/**
 * Parolasız e-posta bağlantısı ve TOTP. Kendiliğinden kayıt kapalıdır: personel davetle, müşteri S08 akışıyla gelir.
 * Better Auth'un kendi uçları dışarı açılmaz; yalnız src/app/api/v1/auth altındaki yollar çağırır.
 */
export function createAuth({ db, baseURL, secret, sendLoginLink }: AuthOptions) {
  return betterAuth({
    appName: "EasyGo Vervoer",
    baseURL,
    secret,
    telemetry: { enabled: false },
    database: prismaAdapter(db, { provider: "postgresql", transaction: true }),
    advanced: { database: { generateId: "uuid" } },
    session: { expiresIn: 12 * 3600, updateAge: 3600 },
    rateLimit: { enabled: true, storage: "database" },
    user: {
      additionalFields: {
        role: { type: "string", input: false, defaultValue: "CUSTOMER" },
        status: { type: "string", input: false, defaultValue: "ACTIVE" },
        locale: { type: "string", input: false, defaultValue: "NL" },
        theme: { type: "string", input: false, defaultValue: "SYSTEM" },
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Kapatılmış hesap yeni oturum açamaz.
          before: async (session) => {
            const user = await db.user.findUnique({ where: { id: session.userId }, select: { status: true } });
            return user?.status === "ACTIVE";
          },
        },
      },
    },
    plugins: [
      magicLink({
        disableSignUp: true,
        expiresIn: LOGIN_LINK_MINUTES * 60,
        storeToken: "hashed",
        sendMagicLink: ({ email, token }) => sendLoginLink(email, token),
      }),
      secondFactor(),
      staffInvitations(db),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
