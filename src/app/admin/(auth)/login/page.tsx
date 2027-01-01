import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/auth-forms";
import { titled } from "@/components/admin/server";
import { currentStaff } from "@/server/auth/staff";

export const generateMetadata = titled("auth.login.title");

export default async function LoginPage() {
  const staff = await currentStaff();
  if (staff) redirect(staff.twoFactorEnabled ? "/admin" : "/admin/setup");
  return <LoginForm />;
}
