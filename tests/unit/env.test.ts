import { expect, it } from "vitest";
import { parseEnv } from "@/server/env";

const local = {
  APP_ENV: "development",
  APP_URL: "http://localhost:47300",
  DATABASE_URL: "postgresql://u:geheim@127.0.0.1:47432/easygo",
  BETTER_AUTH_SECRET: "x".repeat(32),
  ROUTING_MODE: "fixture",
  PAYMENT_MODE: "fake",
  MAIL_MODE: "mailpit",
  SMTP_URL: "smtp://127.0.0.1:47025",
  MAIL_FROM: "EasyGo Vervoer <ritten@easygo.test>",
  MAIL_REPLY_TO: "info@easygo.test",
  DOCUMENT_ROOT: "./storage/documents",
};
const live = {
  ...local,
  APP_ENV: "production",
  APP_URL: "https://easygovervoer.nl",
  ROUTING_MODE: "osrm",
  PDOK_BASE_URL: "https://pdok.example",
  OSRM_BASE_URL: "http://osrm:5000",
  PAYMENT_MODE: "live",
  MOLLIE_API_KEY: "live_example",
  MOLLIE_PROFILE_ID: "pfl_example",
  WEBHOOK_BASE_URL: "https://easygovervoer.nl",
  MAIL_MODE: "resend",
  RESEND_API_KEY: "example",
  RESEND_WEBHOOK_SECRET: "example",
};

it("yerel profil anahtarsız, tam canlı profil gerçek sağlayıcılarla geçer", () => {
  expect(parseEnv({ ...local, MOLLIE_API_KEY: "" })).toMatchObject({ PAYMENT_MODE: "fake", PUSH_ENABLED: false, MOLLIE_API_KEY: undefined });
  expect(parseEnv(live).APP_ENV).toBe("production");
});

it.each([
  ["sahte ödeme", { PAYMENT_MODE: "fake" }, "PAYMENT_MODE"],
  ["örnek rota", { ROUTING_MODE: "fixture" }, "ROUTING_MODE"],
  ["Mailpit", { MAIL_MODE: "mailpit" }, "MAIL_MODE"],
  ["HTTP adres", { APP_URL: "http://easygovervoer.nl" }, "APP_URL"],
  ["eksik ödeme anahtarı", { MOLLIE_API_KEY: "" }, "MOLLIE_API_KEY"],
  ["test ödeme anahtarı", { MOLLIE_API_KEY: "test_example" }, "MOLLIE_API_KEY"],
  ["eksik oturum sırrı", { BETTER_AUTH_SECRET: "" }, "BETTER_AUTH_SECRET"],
])("canlı profil %s ile başlamaz", (_, change, key) => {
  expect(() => parseEnv({ ...live, ...change })).toThrow(key);
});

it("yerelde canlı ödeme açılmaz ve hata metni değer sızdırmaz", () => {
  expect(() => parseEnv({ ...live, APP_ENV: "development" })).toThrow("PAYMENT_MODE");
  try {
    parseEnv({ ...local, BETTER_AUTH_SECRET: "kisa-sir", APP_ENV: "x" });
    expect.unreachable();
  } catch (error) {
    expect(String(error)).not.toMatch(/kisa-sir|geheim/);
  }
});
