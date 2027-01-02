/** Ülke koduyla telefon; 06… Hollanda numarası sayılır, boşluk ve ayraçlar saklanmaz. */
export const normalizePhone = (value: string) => value.replace(/[\s()./-]/g, "").replace(/^00/, "+").replace(/^0(?=[1-9])/, "+31");
export const PHONE = /^\+\d{8,15}$/;

/** Ödeme tercihinin "forms" altındaki metin anahtarı. */
export const paymentLabel = (choice: string | undefined, method: string | null | undefined) => (choice === "ONLINE" ? "payOnline" : method === "CASH" ? "payCash" : "payCard");

/** Koşul metninin sürümü. Metin değişince artırılır; kabul edilen sürüm rezervasyonda saklanır. */
export const TERMS_VERSION = "concept-2027-01";
