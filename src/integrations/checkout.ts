import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ProviderEnvironment } from "@/generated/prisma/client";
import { getEnv, type Env } from "@/server/env";

export type ProviderStatus = "OPEN" | "PENDING" | "PAID" | "FAILED" | "CANCELED" | "EXPIRED";

export interface ProviderPayment {
  id: string;
  status: ProviderStatus;
  amountCents: number;
  currency: string;
  profileId: string | null;
  environment: ProviderEnvironment;
  method: string | null;
  /** Ödenebilir durumdayken müşterinin gideceği sayfa. */
  checkoutUrl: string | null;
  expiresAt: Date | null;
  paidAt: Date | null;
  attemptId: string | null;
  /** Bankanın müşteriye geri aldığı tutar. */
  chargedBackCents: number;
}

export type ProviderRefundStatus = "PENDING" | "SUCCEEDED" | "FAILED" | "CANCELED";
export interface ProviderRefund {
  id: string;
  status: ProviderRefundStatus;
  amountCents: number;
  /** İadeyi açan kaydımızın kimliği. */
  refundId: string | null;
}
export interface NewRefund {
  refundId: string;
  paymentId: string;
  amountCents: number;
  description: string;
  idempotencyKey: string;
}

export interface NewPayment {
  attemptId: string;
  amountCents: number;
  description: string;
  redirectUrl: string;
  webhookUrl: string;
  locale: string;
  /** Aynı anahtarla yinelenen istek aynı ödemeyi döndürür. */
  idempotencyKey: string;
}

/** Ödeme sağlayıcısı. Sonuç yalnız get ile okunur; bildirim gövdesine güvenilmez. */
export interface Checkout {
  provider: "mollie" | "fake";
  environment: ProviderEnvironment;
  profileId: string | null;
  create(input: NewPayment): Promise<ProviderPayment>;
  /** Bu hesapta olmayan ödeme için undefined. */
  get(id: string): Promise<ProviderPayment | undefined>;
  refund(input: NewRefund): Promise<ProviderRefund>;
  /** Ödemenin bütün iadeleri; sonucu bilinmeyen istek önce burada aranır (EC-17). */
  refunds(paymentId: string): Promise<ProviderRefund[]>;
}

export class CheckoutError extends Error {
  readonly code = "CHECKOUT_UNAVAILABLE";
  constructor(
    message: string,
    /** Sağlayıcı isteği kesin olarak reddetti; para hareketi yoktur. */
    readonly rejected = false,
  ) {
    super(message);
  }
}

const TIMEOUT = 10_000;
const molliePaymentId = /^tr_[A-Za-z0-9]{4,64}$/;
interface MolliePayment {
  id: string;
  mode: "test" | "live";
  status: string;
  amount: { value: string; currency: string };
  profileId?: string;
  method?: string | null;
  expiresAt?: string;
  paidAt?: string;
  amountChargedBack?: { value: string; currency: string };
  metadata?: { attemptId?: string } | null;
  _links?: { checkout?: { href: string } };
}
interface MollieRefund {
  id: string;
  status: string;
  amount: { value: string; currency: string };
  metadata?: { refundId?: string } | null;
}
const refundStatuses: Record<string, ProviderRefundStatus> = { queued: "PENDING", pending: "PENDING", processing: "PENDING", refunded: "SUCCEEDED", failed: "FAILED", canceled: "CANCELED" };
const statuses: Record<string, ProviderStatus> = { open: "OPEN", pending: "PENDING", authorized: "PENDING", paid: "PAID", failed: "FAILED", canceled: "CANCELED", expired: "EXPIRED" };

/** İki ondalıklı metni senti kaybetmeden okur. */
export function centsOf(value: string): number {
  const match = /^(\d{1,7})\.(\d{2})$/.exec(value);
  return match ? Number(match[1]) * 100 + Number(match[2]) : Number.NaN;
}

export function createMollieCheckout({ apiKey, profileId, environment }: { apiKey: string; profileId: string; environment: "TEST" | "LIVE" }, request: typeof fetch = fetch): Checkout {
  const call = async (route: string, init?: RequestInit) => {
    try {
      return await request(`https://api.mollie.com/v2/${route}`, { ...init, signal: AbortSignal.timeout(TIMEOUT), headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", ...init?.headers } });
    } catch {
      throw new CheckoutError("Sağlayıcıya ulaşılamadı");
    }
  };
  const read = (payment: MolliePayment): ProviderPayment => ({
    id: payment.id,
    // Tanınmayan durum kesin sonuç sayılmaz.
    status: statuses[payment.status] ?? "PENDING",
    amountCents: centsOf(payment.amount.value),
    currency: payment.amount.currency,
    profileId: payment.profileId ?? null,
    environment: payment.mode === "live" ? "LIVE" : "TEST",
    method: payment.method ?? null,
    checkoutUrl: payment._links?.checkout?.href ?? null,
    expiresAt: payment.expiresAt ? new Date(payment.expiresAt) : null,
    paidAt: payment.paidAt ? new Date(payment.paidAt) : null,
    attemptId: payment.metadata?.attemptId ?? null,
    chargedBackCents: payment.amountChargedBack ? centsOf(payment.amountChargedBack.value) : 0,
  });
  const readRefund = (refund: MollieRefund): ProviderRefund => ({ id: refund.id, status: refundStatuses[refund.status] ?? "PENDING", amountCents: centsOf(refund.amount.value), refundId: refund.metadata?.refundId ?? null });
  return {
    provider: "mollie",
    environment,
    profileId,
    async create({ attemptId, amountCents, description, redirectUrl, webhookUrl, locale, idempotencyKey }) {
      const response = await call("payments", {
        method: "POST",
        headers: { "idempotency-key": idempotencyKey },
        // Mollie'nin dil listesinde Türkçe yoktur; o zaman sağlayıcı tarayıcı dilini kullanır.
        body: JSON.stringify({ amount: { currency: "EUR", value: (amountCents / 100).toFixed(2) }, description, redirectUrl, webhookUrl, locale: { nl: "nl_NL", en: "en_US" }[locale], metadata: { attemptId } }),
      });
      if (!response.ok) throw new CheckoutError(`Sağlayıcı ${response.status} döndürdü`);
      return read((await response.json()) as MolliePayment);
    },
    async get(id) {
      if (!molliePaymentId.test(id)) return undefined;
      const response = await call(`payments/${id}`);
      if (response.status === 404) return undefined;
      if (!response.ok) throw new CheckoutError(`Sağlayıcı ${response.status} döndürdü`);
      return read((await response.json()) as MolliePayment);
    },
    async refund({ refundId, paymentId, amountCents, description, idempotencyKey }) {
      const response = await call(`payments/${encodeURIComponent(paymentId)}/refunds`, {
        method: "POST",
        headers: { "idempotency-key": idempotencyKey },
        body: JSON.stringify({ amount: { currency: "EUR", value: (amountCents / 100).toFixed(2) }, description, metadata: { refundId } }),
      });
      if (!response.ok) throw new CheckoutError(`Sağlayıcı ${response.status} döndürdü`, [400, 404, 410, 422].includes(response.status));
      return readRefund((await response.json()) as MollieRefund);
    },
    async refunds(paymentId) {
      const response = await call(`payments/${encodeURIComponent(paymentId)}/refunds?limit=250`);
      if (!response.ok) throw new CheckoutError(`Sağlayıcı ${response.status} döndürdü`);
      const body = (await response.json()) as { _embedded?: { refunds?: MollieRefund[] } };
      return (body._embedded?.refunds ?? []).map(readRefund);
    },
  };
}

interface FakePayment {
  id: string;
  key: string;
  attemptId: string;
  status: ProviderStatus;
  amountCents: number;
  currency: string;
  description: string;
  redirectUrl: string;
  paidAt: string | null;
  expiresAt: string;
  chargedBackCents?: number;
  refunds?: ProviderRefund[];
  /** Sıradaki iade isteğinin sonucu: LOST isteği kaydeder ama yanıtı düşürür. */
  nextRefund?: "FAILED" | "PENDING" | "REJECTED" | "LOST";
}
const fakeId = /^tr_fake[a-f0-9]{24}$/;
const FAKE_MINUTES = 15;

/** Yerel sağlayıcı: kayıtlar özel belge klasöründedir, web ve worker aynı sonucu görür. Dışarıya istek gitmez. */
export function createFakeCheckout(root: string, appUrl: string) {
  const folder = path.resolve(root, "fake-payments");
  const file = (id: string) => path.join(folder, `${id}.json`);
  const save = async (payment: FakePayment) => {
    await mkdir(folder, { recursive: true });
    const temporary = `${file(payment.id)}.${randomBytes(6).toString("hex")}`;
    await writeFile(temporary, JSON.stringify(payment));
    await rename(temporary, file(payment.id));
  };
  const load = async (id: string): Promise<FakePayment | undefined> => {
    if (!fakeId.test(id)) return undefined;
    const text = await readFile(file(id), "utf8").catch(() => undefined);
    if (!text) return undefined;
    const payment = JSON.parse(text) as FakePayment;
    return payment.status === "OPEN" && new Date(payment.expiresAt) <= new Date() ? { ...payment, status: "EXPIRED" } : payment;
  };
  const read = (payment: FakePayment): ProviderPayment => ({
    id: payment.id,
    status: payment.status,
    amountCents: payment.amountCents,
    currency: payment.currency,
    profileId: null,
    environment: "FAKE",
    method: payment.status === "PAID" ? "ideal" : null,
    checkoutUrl: payment.status === "OPEN" ? new URL(`/betalen/test/${payment.id}`, appUrl).href : null,
    expiresAt: new Date(payment.expiresAt),
    paidAt: payment.paidAt ? new Date(payment.paidAt) : null,
    attemptId: payment.attemptId,
    chargedBackCents: payment.chargedBackCents ?? 0,
  });
  return {
    provider: "fake" as const,
    environment: "FAKE" as const,
    profileId: null,
    async create({ attemptId, amountCents, description, redirectUrl, idempotencyKey }: NewPayment) {
      // Kimlik anahtardan türer: yinelenen istek ikinci ödeme açmaz.
      const id = `tr_fake${Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(idempotencyKey))).toString("hex").slice(0, 24)}`;
      const existing = await load(id);
      if (existing) return read(existing);
      const payment: FakePayment = { id, key: idempotencyKey, attemptId, status: "OPEN", amountCents, currency: "EUR", description, redirectUrl, paidAt: null, expiresAt: new Date(Date.now() + FAKE_MINUTES * 60_000).toISOString() };
      await save(payment);
      return read(payment);
    },
    async get(id: string) {
      const payment = await load(id);
      return payment && read(payment);
    },
    async refund({ refundId, paymentId, amountCents }: NewRefund) {
      const payment = await load(paymentId);
      if (!payment) throw new CheckoutError("Ödeme bulunamadı", true);
      const refunds = payment.refunds ?? [];
      const same = refunds.find((item) => item.refundId === refundId);
      if (same) return same;
      const next = payment.nextRefund;
      const used = refunds.filter((item) => item.status === "PENDING" || item.status === "SUCCEEDED").reduce((sum, item) => sum + item.amountCents, 0);
      if (next === "REJECTED" || used + amountCents > payment.amountCents) throw new CheckoutError("Sağlayıcı 422 döndürdü", true);
      const refund: ProviderRefund = { id: `re_fake${randomBytes(12).toString("hex")}`, status: next === "FAILED" || next === "PENDING" ? next : "SUCCEEDED", amountCents, refundId };
      await save({ ...payment, refunds: [...refunds, refund], nextRefund: undefined });
      if (next === "LOST") throw new CheckoutError("Yanıt alınamadı");
      return refund;
    },
    async refunds(paymentId: string) {
      return (await load(paymentId))?.refunds ?? [];
    },
    details: load,
    /** Deneme sayfasındaki seçim; testler uyumsuz tutarı da buradan kurar. */
    async settle(id: string, change: Partial<Pick<FakePayment, "status" | "amountCents" | "currency" | "refunds" | "nextRefund" | "chargedBackCents">>) {
      const payment = await load(id);
      if (!payment) return undefined;
      const next = { ...payment, ...change, paidAt: change.status === "PAID" ? new Date().toISOString() : payment.paidAt };
      await save(next);
      return next;
    },
  } satisfies Checkout & Record<string, unknown>;
}
export type FakeCheckout = ReturnType<typeof createFakeCheckout>;

export const fakeCheckout = (env: Env = getEnv()) => (env.PAYMENT_MODE === "fake" ? createFakeCheckout(env.DOCUMENT_ROOT, env.APP_URL) : undefined);

export function currentCheckout(env: Env = getEnv()): Checkout {
  const fake = fakeCheckout(env);
  if (fake) return fake;
  return createMollieCheckout({ apiKey: env.MOLLIE_API_KEY!, profileId: env.MOLLIE_PROFILE_ID!, environment: env.PAYMENT_MODE === "live" ? "LIVE" : "TEST" });
}
