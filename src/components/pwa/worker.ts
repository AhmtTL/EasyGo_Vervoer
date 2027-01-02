import en from "@/messages/en.json";
import nl from "@/messages/nl.json";
import tr from "@/messages/tr.json";

/** Kişisel bilgi gösteren bölümler. Çevrimdışıyken içerikleri değil, yalnız açıklama gösterilir. */
export const PRIVATE_PATHS = ["/mijn", "/aanvraag", "/betalen", "/admin"];

/**
 * Önbelleğe yalnız içeriği adreste sürümlenen derleme dosyaları ve logo girer.
 * Sayfalar, veri istekleri ve belgeler ağdan okunur ve hiçbir zaman saklanmaz.
 */
export const serviceWorker = (version: string, offline: string) => `const CACHE = "easygo-${version}";
const LOGO = "/brand/easygo-logo.png";
const OFFLINE = ${JSON.stringify(offline)};
self.addEventListener("install", (event) => event.waitUntil(caches.open(CACHE).then((cache) => cache.add(LOGO))));
self.addEventListener("activate", (event) => event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener("message", (event) => event.data === "update" && self.skipWaiting());
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => new Response(OFFLINE, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } })));
    return;
  }
  if (!url.pathname.startsWith("/_next/static/") && url.pathname !== LOGO) return;
  event.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(request);
    if (hit) return hit;
    const response = await fetch(request);
    if (response.status === 200) event.waitUntil(cache.put(request, response.clone()));
    return response;
  }));
});
`;

/** Kendi başına çalışan sayfa: dil ve tema çerezden, metin adresin bölümüne göre seçilir. Açılan adres değişmez. */
export function offlinePage(): string {
  const texts = { nl: nl.pwa.offline, en: en.pwa.offline, tr: tr.pwa.offline };
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EasyGo Vervoer</title><style>
:root{color-scheme:light dark;--page:light-dark(#f4f7fc,#0b1020);--ink:light-dark(#0b1020,#f4f7ff);--muted:light-dark(#4b5b76,#b7c7e0);--card:light-dark(#fff,#16213a);--line:light-dark(#d9e2f0,#2b3b5c);--soft:light-dark(#e4eefc,#14294a)}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink);font:16px/1.5 Inter,system-ui,sans-serif}
header{background:#0b1020;padding:8px 20px}header img{display:block}
main{max-width:64rem;margin:0 auto;padding:28px 20px;display:grid;gap:16px}
h1{font-size:1.75rem;line-height:1.25;margin:0}p{margin:0}.muted{color:var(--muted)}
.card,.note{border-radius:12px;padding:20px}.card{background:var(--card);border:1px solid var(--line);display:grid;gap:16px}.note{background:var(--soft)}
button{min-height:48px;padding:0 20px;border:0;border-radius:8px;background:#1557c8;color:#fff;font:600 1rem Inter,system-ui,sans-serif;cursor:pointer;justify-self:start}
button:focus-visible{outline:3px solid #ff7a26;outline-offset:2px}[hidden]{display:none}
@media(max-width:767px){button{justify-self:stretch}}</style></head><body>
<header><img src="/brand/easygo-logo.png" alt="EasyGo Vervoer" width="72" height="72"></header>
<main><div><h1 id="title"></h1><p id="intro" class="muted"></p></div><div class="card"><p id="text"></p><button id="retry" type="button"></button></div><div id="note" class="note"><strong id="ride"></strong><p id="rideText"></p></div></main>
<script>
const texts=${JSON.stringify(texts).replaceAll("<", "\\u003c")};
const cookie=(name)=>(document.cookie.match(new RegExp("(?:^|; )"+name+"=([^;]*)"))||[])[1];
const locale=texts[cookie("easygo_locale")]?cookie("easygo_locale"):"nl";
const t=texts[locale],theme=cookie("easygo_theme");
const hidden=${JSON.stringify(PRIVATE_PATHS)}.some((path)=>location.pathname===path||location.pathname.startsWith(path+"/"));
document.documentElement.lang=locale;
if(theme==="light"||theme==="dark")document.documentElement.style.colorScheme=theme;
const put=(id,text)=>{document.getElementById(id).textContent=text};
put("title",hidden?t.privateTitle:t.title);put("intro",hidden?t.privateText:"");put("text",hidden?t.privateAction:t.text);put("retry",t.retry);put("ride",t.ride);put("rideText",t.rideText);
document.getElementById("note").hidden=hidden;
document.getElementById("retry").onclick=()=>location.reload();
// Bağlantı olayı ağdan önce gelebilir; sayfa ancak sunucu yanıt verince yenilenir.
const check=()=>{if(navigator.onLine)fetch("/api/health/live",{cache:"no-store"}).then((response)=>{if(response.ok)location.reload()}).catch(()=>{})};
addEventListener("online",check);setInterval(check,5000);
</script></body></html>`;
}
