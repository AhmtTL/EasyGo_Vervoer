import { titled } from "@/components/admin/server";
import { PushPage } from "@/components/pwa/push";
import { requireMember } from "@/server/auth/member";
import { getEnv } from "@/server/env";

export const generateMetadata = titled("member.notify.title");

export default async function MemberPush() {
  await requireMember();
  return <PushPage serverKey={getEnv().PUSH_ENABLED ? (getEnv().VAPID_PUBLIC_KEY ?? null) : null} />;
}
