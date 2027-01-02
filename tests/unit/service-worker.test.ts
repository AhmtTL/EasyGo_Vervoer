import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { offlinePage, PRIVATE_PATHS, serviceWorker } from "@/components/pwa/worker";

const ORIGIN = "https://easygo.test";
type Listener = (event: Record<string, unknown>) => void;

/** Worker metnini sahte tarayıcıda çalıştırır; önbelleğe yazılan her adres kayda geçer. */
function run(network: (url: string) => Promise<Response>) {
  const listeners = new Map<string, Listener>();
  const stored = new Map<string, Response>();
  const deleted: string[] = [];
  let skipped = 0;
  const cache = {
    add: async (url: string) => void stored.set(url, new Response("logo")),
    match: async ({ url }: Request) => stored.get(new URL(url).pathname)?.clone(),
    put: async ({ url }: Request, response: Response) => void stored.set(new URL(url).pathname, response),
  };
  const self = { addEventListener: (type: string, listener: Listener) => listeners.set(type, listener), location: { origin: ORIGIN }, clients: { claim: async () => undefined }, skipWaiting: () => (skipped += 1) };
  const caches = { open: async () => cache, keys: async () => ["easygo-oud", "easygo-v2"], delete: async (key: string) => deleted.push(key) };
  runInNewContext(serviceWorker("v2", offlinePage()), { self, caches, URL, Response, Promise, fetch: (request: Request) => network(request.url) });
  async function open(path: string, { mode = "cors", method = "GET" } = {}) {
    let answer: Promise<Response> | undefined;
    const waits: Promise<unknown>[] = [];
    listeners.get("fetch")!({ request: { url: new URL(path, ORIGIN).href, mode, method }, respondWith: (value: Promise<Response>) => (answer = value), waitUntil: (value: Promise<unknown>) => waits.push(value) });
    const response = await answer;
    await Promise.all(waits);
    return response;
  }
  return { listeners, stored, deleted, open, skips: () => skipped };
}

describe("uygulama çalışanı", () => {
  it("kişisel sayfa, veri ve belgeyi önbelleğe almaz; yalnız derleme dosyasını saklar", async () => {
    const worker = run(async () => new Response("inhoud", { status: 200 }));
    for (const path of ["/mijn", "/mijn/ritten/1", "/aanvraag", "/betalen", "/admin", "/"]) expect(await (await worker.open(path, { mode: "navigate" }))!.text()).toBe("inhoud");
    for (const path of ["/api/v1/me/calendar", "/api/v1/me/documents/1", "/mijn?_rsc=1", "https://elders.test/_next/static/a.js"]) expect(await worker.open(path)).toBeUndefined();
    expect(await worker.open("/_next/static/a.js", { method: "POST" })).toBeUndefined();
    expect([...worker.stored.keys()]).toEqual([]);
    await worker.open("/_next/static/a.js");
    expect([...worker.stored.keys()]).toEqual(["/_next/static/a.js"]);
  });

  it("bağlantı yokken yalnız açıklama sayfası gelir; sürüm değişince eski önbellek silinir", async () => {
    const worker = run(async () => Promise.reject(new TypeError("offline")));
    const page = (await worker.open("/mijn/ritten/1", { mode: "navigate" }))!;
    expect([page.status, page.headers.get("cache-control")]).toEqual([503, "no-store"]);
    expect(await page.text()).toContain("Dit kunnen we nu niet tonen");
    let done: Promise<unknown> | undefined;
    worker.listeners.get("activate")!({ waitUntil: (value: Promise<unknown>) => (done = value) });
    await done;
    expect(worker.deleted).toEqual(["easygo-oud"]);
    // Güncelleme yalnız müşterinin isteğiyle geçer.
    worker.listeners.get("message")!({ data: "iets" });
    expect(worker.skips()).toBe(0);
    worker.listeners.get("message")!({ data: "update" });
    expect(worker.skips()).toBe(1);
  });

  it("kişisel bölümler bellidir ve açıklama üç dilde vardır", () => {
    expect(PRIVATE_PATHS).toEqual(["/mijn", "/aanvraag", "/betalen", "/admin"]);
    for (const text of ["U heeft geen internet", "internet"]) expect(offlinePage()).toContain(text);
    for (const locale of ['"nl":', '"en":', '"tr":']) expect(offlinePage()).toContain(locale);
  });
});
