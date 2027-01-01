import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/auth-forms";
import { titled } from "@/components/admin/server";
import { currentStaff } from "@/server/auth/staff";

export const generateMetadata = titled("auth.login.title");

export default async function LoginPage() {
  if (await currentStaff()) redirect("/admin");
  return <LoginForm />;
}
