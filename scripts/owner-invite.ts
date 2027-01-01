import "./load-env.ts";
import { z } from "zod";
import { ApiError } from "@/server/api-error";
import { getDb } from "@/server/db";
import { getEnv } from "@/server/env";
import { createInvitation, renewInvitation } from "@/server/invitations";

// İlk Owner sabit parolayla değil, e-posta davetiyle açılır. Etkin bir Owner varsa çalışmaz.
const email = z.email().safeParse(process.argv[2]);
if (!email.success) {
  console.error("Kullanım: npm run owner:invite -- ad@voorbeeld.nl");
  process.exit(1);
}
const db = getDb();
const secret = getEnv().BETTER_AUTH_SECRET;
const actor = { id: null, label: "EasyGo Vervoer" };
try {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('owner-bootstrap'))`;
    if (await tx.user.count({ where: { role: "OWNER", status: "ACTIVE" } })) throw new ApiError(409, "OWNER_EXISTS");
    const open = await tx.staffInvitation.findFirst({ where: { email: email.data.toLowerCase(), acceptedAt: null, revokedAt: null } });
    await (open ? renewInvitation(tx, secret, actor, open.id) : createInvitation(tx, secret, actor, { email: email.data, role: "OWNER", locale: "NL" }));
  });
  console.log("Davet kuyruğa alındı. Yerelde ileti: http://localhost:47825");
} catch (error) {
  console.error(error instanceof ApiError ? `Davet oluşturulmadı: ${error.code}` : error);
  process.exitCode = 1;
}
await db.$disconnect();
