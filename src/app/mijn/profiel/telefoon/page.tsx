import { titled } from "@/components/admin/server";
import { InstallPage } from "@/components/pwa/pwa";
import { requireMember } from "@/server/auth/member";

export const generateMetadata = titled("pwa.title");

export default async function MemberInstall() {
  await requireMember();
  return <InstallPage />;
}
