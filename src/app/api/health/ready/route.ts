import { getDb, isDatabaseReady } from "@/server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const ok = await isDatabaseReady(getDb());
  return Response.json(
    { status: ok ? "ok" : "unavailable" },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
