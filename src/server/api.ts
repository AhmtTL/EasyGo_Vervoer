import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/server/api-error";
import type { StaffActor } from "@/server/audit";
import { getAuth } from "@/server/auth/login";
import { authorizeMember, findMember, type Member } from "@/server/auth/member";
import { actorOf, authorize, findStaff, type Access, type Staff } from "@/server/auth/staff";
import { getDb, type Db } from "@/server/db";
import { getEnv } from "@/server/env";
import { writeOnce } from "@/server/idempotency";

const privateHeaders = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
type Params = Record<string, string>;
type RouteContext = { params: Promise<Params | undefined> };
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const json = (body: unknown, status = 200, headers?: Headers) => {
  const all = new Headers(headers);
  for (const [name, value] of Object.entries(privateHeaders)) all.set(name, value);
  return Response.json(body, { status, headers: all });
};

function failure(error: unknown, requestId: string): Response {
  if (error instanceof ApiError) return json({ error: { code: error.code, requestId, ...error.details } }, error.status);
  // Ham hata kişisel veri içerebilir; yalnız tür ve veritabanı kodu yazılır.
  console.error("istek başarısız:", requestId, (error as Error)?.name, (error as { code?: string })?.code ?? "");
  return json({ error: { code: "UNEXPECTED", requestId } }, 500);
}

/** fields: hatalı bütün alanlar, form hepsini birlikte işaretler. */
export async function readBody<T>(request: Request, schema: z.ZodType<T>, status = 400): Promise<T> {
  const raw: unknown = await request.json().catch(() => undefined);
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const fields = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
  throw new ApiError(status, "INVALID_INPUT", { field: fields[0]?.split(".")[0] ?? "", fields });
}

/** Oturum çereziyle yazan her istek kendi sitemizden gelmelidir. */
function checkOrigin(request: Request) {
  if (request.method !== "GET" && request.headers.get("origin") !== new URL(getEnv().APP_URL).origin) throw new ApiError(403, "BAD_ORIGIN");
}

function checkId({ id }: Params, pattern = uuid) {
  if (id !== undefined && !pattern.test(id)) throw new ApiError(404, "NOT_FOUND");
}

interface Call {
  request: Request;
  db: Db;
  params: Params;
  requestId: string;
}

/** Oturum gerektirmeyen uçlar. */
export const publicRoute =
  <T>(schema: z.ZodType<T>, run: (call: Call & { body: T }) => Promise<Response>, idPattern = uuid) =>
  async (request: Request, context?: RouteContext) => {
    const requestId = randomUUID();
    try {
      checkOrigin(request);
      const params = (await context?.params) ?? {};
      checkId(params, idPattern);
      return await run({ request, db: getDb(), params, requestId, body: await readBody(request, schema) });
    } catch (error) {
      return failure(error, requestId);
    }
  };

interface PublicWriteCall<T> extends Call {
  body: T;
  /** İşi tekillik anahtarıyla bir kez çalıştırır, oluşan kaydın kimliğini döndürür. */
  once: (run: (tx: Prisma.TransactionClient) => Promise<string>) => Promise<string>;
}

/** Oturumsuz yazmalar. Yinelenen istek aynı kaydı bulur; hız sınırı ve yanıt uca aittir. */
export const publicWrite = <T>(action: string, schema: z.ZodType<T>, run: (call: PublicWriteCall<T>) => Promise<Response>) =>
  publicRoute(schema, async (call) => {
    const key = call.request.headers.get("idempotency-key");
    if (!key || key.length > 200) throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED");
    return run({ ...call, once: async (work) => (await writeOnce(call.db, { actorKey: "public", action, key, body: call.body }, work)).id });
  });

/** Oturum gerektirmeyen okuma uçları. */
export const publicGet =
  (run: (call: Call) => Promise<Response>) =>
  async (request: Request, context: RouteContext) => {
    const requestId = randomUUID();
    try {
      const params = (await context.params) ?? {};
      return await run({ request, db: getDb(), params, requestId });
    } catch (error) {
      return failure(error, requestId);
    }
  };

/** Yetki her istekte sunucuda denetlenir; menünün gizli olması erişim denetimi değildir. */
export const staffRoute =
  (access: Access, run: (call: Call & { staff: Staff }) => Promise<Response>) =>
  async (request: Request, context: RouteContext) => {
    const requestId = randomUUID();
    try {
      checkOrigin(request);
      const staff = authorize(await findStaff(getAuth(), request.headers), access);
      // Adreste parametre yoksa Next.js boş değer verir.
      const params = (await context.params) ?? {};
      checkId(params);
      return await run({ request, db: getDb(), params, requestId, staff });
    } catch (error) {
      return failure(error, requestId);
    }
  };

interface WriteCall<T> {
  tx: Prisma.TransactionClient;
  actor: StaffActor;
  staff: Staff;
  body: T;
  id: string;
  request: Request;
}

/** Panel yazmaları: kaynak, yetki, tekillik anahtarı ve doğrulama tek yerde. Yanıt etkilenen kaydın kimliğidir. */
export const writeRoute = <T>(access: Access, action: string, schema: z.ZodType<T> | null, run: (call: WriteCall<T>) => Promise<string>, status = 200, invalidStatus = 400) =>
  staffRoute(access, async ({ request, db, params, requestId, staff }) => {
    const key = request.headers.get("idempotency-key");
    if (!key || key.length > 200) throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED");
    const body = schema ? await readBody(request, schema, invalidStatus) : (undefined as T);
    const id = params.id ?? "";
    const revision = request.headers.get("if-match");
    const result = await writeOnce(db, { actorKey: staff.id, action, key, body: { id, revision, body } }, (tx) =>
      run({ tx, actor: actorOf(staff, requestId), staff, body, id, request }),
    );
    return json({ id: result.id }, status);
  });

/** Müşteri hesabının uçları. Yönetici oturumu burada geçerli değildir. */
export const memberRoute =
  (run: (call: Call & { member: Member }) => Promise<Response>) =>
  async (request: Request, context: RouteContext) => {
    const requestId = randomUUID();
    try {
      checkOrigin(request);
      const member = authorizeMember(await findMember(getAuth(), request.headers));
      const params = (await context.params) ?? {};
      checkId(params);
      return await run({ request, db: getDb(), params, requestId, member });
    } catch (error) {
      return failure(error, requestId);
    }
  };

interface MemberWriteCall<T> {
  tx: Prisma.TransactionClient;
  member: Member;
  requestId: string;
  body: T;
  id: string;
}

/** Müşteri yazmaları; yinelenen istek aynı kaydı döndürür. */
export const memberWrite = <T>(action: string, schema: z.ZodType<T> | null, run: (call: MemberWriteCall<T>) => Promise<string>, status = 200) =>
  memberRoute(async ({ request, db, params, requestId, member }) => {
    const key = request.headers.get("idempotency-key");
    if (!key || key.length > 200) throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED");
    const body = schema ? await readBody(request, schema) : (undefined as T);
    const id = params.id ?? "";
    const result = await writeOnce(db, { actorKey: member.id, action, key, body: { id, body } }, (tx) => run({ tx, member, requestId, body, id }));
    return json({ id: result.id }, status);
  });

/** Yönetici ve müşterinin ortak kullandığı uçlar. */
export const accountRoute =
  (run: (call: Call & { account: { id: string; kind: "staff" | "member" } }) => Promise<Response>) =>
  async (request: Request, context: RouteContext) => {
    const requestId = randomUUID();
    try {
      checkOrigin(request);
      const member = await findMember(getAuth(), request.headers);
      const { id } = member ?? authorize(await findStaff(getAuth(), request.headers), "staff");
      return await run({ request, db: getDb(), params: (await context.params) ?? {}, requestId, account: { id, kind: member ? "member" : "staff" } });
    } catch (error) {
      return failure(error, requestId);
    }
  };

/** Güncellemeler kullanıcının gördüğü sürümü bildirir; araya başka değişiklik girdiyse 412 döner. */
export function revisionOf(request: Request): number {
  const match = /^"?(\d{1,9})"?$/.exec(request.headers.get("if-match") ?? "");
  if (!match) throw new ApiError(400, "REVISION_REQUIRED");
  return Number(match[1]);
}
