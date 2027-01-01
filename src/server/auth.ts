import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { magicLink, twoFactor } from "better-auth/plugins";
import type { Mailer } from "@/integrations/mail";
import type { Db } from "@/server/db";

interface AuthOptions {
  db: Db;
  mailer: Mailer;
  baseURL: string;
  secret: string;
}

/**
 * Parolasız e-posta bağlantısı ve TOTP. Kendiliğinden kayıt kapalıdır: personel davetle, müşteri S08 akışıyla gelir.
 * HTTP ucu, davet ve rol kontrolleriyle birlikte S02'de açılır.
 */
export function createAuth({ db, mailer, baseURL, secret }: AuthOptions) {
  return betterAuth({
    appName: "EasyGo Vervoer",
    baseURL,
    secret,
    database: prismaAdapter(db, { provider: "postgresql", transaction: true }),
    advanced: { database: { generateId: "uuid" } },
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
        expiresIn: 15 * 60,
        storeToken: "hashed",
        sendMagicLink: async ({ email, url }) => {
          await mailer.send({
            to: email,
            subject: "Inloggen bij EasyGo Vervoer",
            text: `Gebruik deze link om in te loggen. De link is 15 minuten geldig.\n\n${url}`,
          });
        },
      }),
      twoFactor({ issuer: "EasyGo Vervoer", allowPasswordless: true }),
    ],
  });
}
