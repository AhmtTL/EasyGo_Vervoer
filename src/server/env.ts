import { z } from "zod";

const optional = z.string().trim().transform((value) => value || undefined).optional();
const flag = z.enum(["true", "false"]).default("false").transform((value) => value === "true");

const schema = z
  .object({
    APP_ENV: z.enum(["development", "test", "production"]),
    APP_URL: z.url({ protocol: /^https?$/ }),
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "PostgreSQL adresi olmalı"),
    BETTER_AUTH_SECRET: z.string().min(32, "En az 32 karakter olmalı"),
    ROUTING_MODE: z.enum(["fixture", "osrm"]),
    PDOK_BASE_URL: optional,
    OSRM_BASE_URL: optional,
    PAYMENT_MODE: z.enum(["fake", "test", "live"]),
    MOLLIE_API_KEY: optional,
    MOLLIE_PROFILE_ID: optional,
    WEBHOOK_BASE_URL: optional,
    MAIL_MODE: z.enum(["mailpit", "resend"]),
    SMTP_URL: optional,
    RESEND_API_KEY: optional,
    RESEND_WEBHOOK_SECRET: optional,
    MAIL_FROM: z.string().min(3),
    MAIL_REPLY_TO: z.email(),
    PUSH_ENABLED: flag,
    VAPID_PUBLIC_KEY: optional,
    VAPID_PRIVATE_KEY: optional,
    VAPID_SUBJECT: optional,
    DOCUMENT_ROOT: z.string().min(1),
    WORKER_HEALTH_HOST: z.string().default("127.0.0.1"),
    WORKER_HEALTH_PORT: z.coerce.number().int().min(1).max(65535).default(47301),
  })
  .superRefine((env, ctx) => {
    const fail = (key: string, message: string) => ctx.addIssue({ code: "custom", path: [key], message });
    const need = (reason: string, ...keys: (keyof typeof env)[]) => {
      for (const key of keys) if (!env[key]) fail(key, `${reason} için zorunlu`);
    };

    if (env.ROUTING_MODE === "osrm") need("ROUTING_MODE=osrm", "PDOK_BASE_URL", "OSRM_BASE_URL");
    if (env.PAYMENT_MODE !== "fake") {
      need(`PAYMENT_MODE=${env.PAYMENT_MODE}`, "MOLLIE_API_KEY", "MOLLIE_PROFILE_ID", "WEBHOOK_BASE_URL");
      if (env.MOLLIE_API_KEY && !env.MOLLIE_API_KEY.startsWith(`${env.PAYMENT_MODE}_`)) {
        fail("MOLLIE_API_KEY", `Anahtar ${env.PAYMENT_MODE} ortamına ait değil`);
      }
    }
    if (env.MAIL_MODE === "mailpit") need("MAIL_MODE=mailpit", "SMTP_URL");
    if (env.MAIL_MODE === "resend") need("MAIL_MODE=resend", "RESEND_API_KEY", "RESEND_WEBHOOK_SECRET");
    if (env.PUSH_ENABLED) need("PUSH_ENABLED", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT");

    if (env.APP_ENV === "production") {
      if (!env.APP_URL.startsWith("https://")) fail("APP_URL", "Canlıda HTTPS zorunlu");
      if (env.ROUTING_MODE === "fixture") fail("ROUTING_MODE", "Canlıda örnek rota verisi kullanılamaz");
      if (env.PAYMENT_MODE !== "live") fail("PAYMENT_MODE", "Canlıda sahte veya test ödemesi kullanılamaz");
      if (env.MAIL_MODE !== "resend") fail("MAIL_MODE", "Canlıda Mailpit kullanılamaz");
    } else if (env.PAYMENT_MODE === "live") {
      fail("PAYMENT_MODE", "Canlı ödeme yalnız APP_ENV=production ile açılır");
    }
  });

export type Env = z.infer<typeof schema>;

/** Hata metni yalnız değişken adını ve kuralı içerir; değer yazılmaz. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const lines = result.error.issues.map((issue) => `- ${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Ortam ayarları geçersiz:\n${lines.join("\n")}`);
}

let cached: Env | undefined;
export function getEnv(): Env {
  return (cached ??= parseEnv(process.env));
}
