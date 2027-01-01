import { redirect } from "next/navigation";
import { SetupForm } from "@/components/admin/auth-forms";
import { titled } from "@/components/admin/server";
import { currentStaff } from "@/server/auth/staff";

export const generateMetadata = titled("auth.setup.title");

export default async function SetupPage() {
  const staff = await currentStaff();
  if (!staff) redirect("/admin/login");
  if (staff.twoFactorEnabled) redirect("/admin/settings/security");
  return <SetupForm />;
}
