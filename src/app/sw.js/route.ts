import { offlinePage, serviceWorker } from "@/components/pwa/worker";

// Derlemede bir kez üretilir; her yeni sürüm farklı içerik taşıdığı için tarayıcı güncellemeyi görür.
export const dynamic = "force-static";
const version = Date.now().toString(36);

export const GET = () => new Response(serviceWorker(version, offlinePage()), { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "service-worker-allowed": "/" } });
