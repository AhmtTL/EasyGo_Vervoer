import { notFound } from "next/navigation";
import { titled } from "@/components/admin/server";
import { InstallGuide } from "@/components/pwa/pwa";
import { requireMember } from "@/server/auth/member";

export const generateMetadata = titled("pwa.title");

export default async function MemberInstallGuide({ params }: PageProps<"/mijn/profiel/telefoon/[toestel]">) {
  await requireMember();
  const { toestel } = await params;
  if (toestel !== "android" && toestel !== "iphone") notFound();
  return <InstallGuide device={toestel} />;
}
