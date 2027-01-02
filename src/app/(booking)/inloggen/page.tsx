import { redirect } from "next/navigation";
import { titled } from "@/components/admin/server";
import { MemberLogin } from "@/components/member/auth";
import { accountKind } from "@/server/auth/member";

export const generateMetadata = titled("signin.title");

export default async function SignInPage() {
  const kind = await accountKind();
  if (kind) redirect(kind === "member" ? "/mijn" : "/admin");
  return <MemberLogin />;
}
