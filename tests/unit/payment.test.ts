import { PNG } from "pngjs";
import { expect, it } from "vitest";
import { allocate, openTotal, paymentState, rideBalances } from "@/domain/payment";
import { centsOf, createMollieCheckout } from "@/integrations/checkout";
import { renderEmail } from "@/server/email-template";
import { qrPng } from "@/worker/qr-png";

const ride = (id: string, grossCents: number, paid: number[] = [], status: "CONFIRMED" | "CANCELLED" = "CONFIRMED") => ({ id, status, grossCents, allocations: paid.map((amountCents) => ({ amountCents })) });

it("tahsilat ritlere kuruşu kaybetmeden sırayla dağıtılır; fazlası dağıtılmaz", () => {
  const balances = rideBalances([ride("a", 6000, [1000]), ride("b", 4501), ride("c", 9000, [], "CANCELLED")]);
  expect(openTotal(balances)).toBe(9501);
  expect(allocate(9501, balances)).toEqual([{ rideId: "a", amountCents: 5000 }, { rideId: "b", amountCents: 4501 }]);
  expect(allocate(5001, balances)).toEqual([{ rideId: "a", amountCents: 5000 }, { rideId: "b", amountCents: 1 }]);
  expect(allocate(9502, balances)).toBeUndefined();
  expect(allocate(0, balances)).toBeUndefined();
});

it("BR-08: ödeme durumu rezervasyon ve denemeden türer", () => {
  const due = rideBalances([ride("a", 6000)]);
  const paid = rideBalances([ride("a", 6000, [6000])]);
  const base = { status: "CONFIRMED", choice: "ONLINE", balances: due, review: false } as const;
  expect(paymentState({ ...base, status: "PENDING" })).toBe("notDue");
  expect(paymentState(base)).toBe("onlineDue");
  expect(paymentState({ ...base, attempt: "OPEN" })).toBe("onlineDue");
  expect(paymentState({ ...base, attempt: "UNKNOWN" })).toBe("checking");
  expect(paymentState({ ...base, attempt: "CANCELED" })).toBe("failed");
  expect(paymentState({ ...base, choice: "IN_VEHICLE" })).toBe("inVehicle");
  expect(paymentState({ ...base, balances: paid, attempt: "FAILED" })).toBe("paid");
  expect(paymentState({ ...base, review: true })).toBe("review");
});

it("Mollie isteği tutar, anahtar ve tekillik taşır; tanınmayan durum kesin sonuç sayılmaz", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const answer = { id: "tr_abc123", mode: "test", status: "yeni-durum", amount: { value: "60.05", currency: "EUR" }, profileId: "pfl_1", metadata: { attemptId: "deneme" }, _links: { checkout: { href: "https://pay.example/1" } } };
  const checkout = createMollieCheckout({ apiKey: "test_x", profileId: "pfl_1", environment: "TEST" }, (async (url: string, init: RequestInit) => (calls.push({ url, init }), Response.json(answer))) as unknown as typeof fetch);
  const payment = await checkout.create({ attemptId: "deneme", amountCents: 6005, description: "x", redirectUrl: "https://a/terug", webhookUrl: "https://a/hook", locale: "tr", idempotencyKey: "payment:1" });
  expect(payment).toMatchObject({ status: "PENDING", amountCents: 6005, environment: "TEST", attemptId: "deneme", checkoutUrl: "https://pay.example/1" });
  expect(calls[0]!.init.headers).toMatchObject({ authorization: "Bearer test_x", "idempotency-key": "payment:1" });
  expect(JSON.parse(calls[0]!.init.body as string)).toMatchObject({ amount: { currency: "EUR", value: "60.05" } });
  expect(await checkout.get("../kotu")).toBeUndefined();
  expect(calls).toHaveLength(1);
  const broken = createMollieCheckout({ apiKey: "test_x", profileId: "pfl_1", environment: "TEST" }, (async () => new Response(null, { status: 503 })) as typeof fetch);
  await expect(broken.get("tr_abc123")).rejects.toMatchObject({ code: "CHECKOUT_UNAVAILABLE" });
  expect([centsOf("0.10"), centsOf("10")]).toEqual([10, Number.NaN]);
});

it("ödeme iletisi adresi, kare kodu ve eki birlikte taşır", () => {
  const image = qrPng("https://easygo.test/betalen#anahtar");
  const png = PNG.sync.read(image);
  expect(png.width).toBe(png.height);
  expect([png.data[0], png.data[(png.width * 4 * 8 + 4 * 8) * 4]]).toEqual([255, 0]);
  const mail = renderEmail({ to: "a@example.test", locale: "nl", subject: "x", heading: "x", text: "x", button: "Betalen", url: "https://easygo.test/betalen#anahtar", qr: { image, text: "Scan" }, note: "x", logoUrl: "https://easygo.test/logo.png" });
  expect(mail.attachments).toMatchObject([{ cid: "qr@easygo", contentType: "image/png" }]);
  expect(mail.html).toContain("cid:qr@easygo");
});

it("Mollie iadesi kendi anahtarımızı taşır; kesin ret ile yanıtsız istek ayrılır", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const connect = (answer: () => Response) => createMollieCheckout({ apiKey: "test_x", profileId: "pfl_1", environment: "TEST" }, (async (url: string, init: RequestInit) => (calls.push({ url, init }), answer())) as unknown as typeof fetch);
  const input = { refundId: "iade", paymentId: "tr_abc123", amountCents: 805, description: "x", idempotencyKey: "refund:iade" };
  const row = { id: "re_1", status: "refunded", amount: { value: "8.05", currency: "EUR" }, metadata: { refundId: "iade" } };
  expect(await connect(() => Response.json(row)).refund(input)).toEqual({ id: "re_1", status: "SUCCEEDED", amountCents: 805, refundId: "iade" });
  expect(calls[0]!.url).toBe("https://api.mollie.com/v2/payments/tr_abc123/refunds");
  expect(calls[0]!.init.headers).toMatchObject({ "idempotency-key": "refund:iade" });
  expect(await connect(() => Response.json({ _embedded: { refunds: [{ ...row, status: "queued" }] } })).refunds("tr_abc123")).toMatchObject([{ status: "PENDING" }]);
  await expect(connect(() => new Response(null, { status: 422 })).refund(input)).rejects.toMatchObject({ rejected: true });
  await expect(connect(() => new Response(null, { status: 503 })).refund(input)).rejects.toMatchObject({ rejected: false });
});
