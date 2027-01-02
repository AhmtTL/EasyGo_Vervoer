import { redirect } from "next/navigation";
import { titled } from "@/components/admin/server";
import { RegisterForm } from "@/components/member/auth";
import { accountKind } from "@/server/auth/member";

export const generateMetadata = titled("signin.create");

export default async function RegisterPage() {
  const kind = await accountKind();
  if (kind) redirect(kind === "member" ? "/mijn" : "/admin");
  return <RegisterForm />;
}
