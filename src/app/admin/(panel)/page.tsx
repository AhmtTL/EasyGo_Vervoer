import { redirect } from "next/navigation";
import { requireStaff } from "@/server/auth/staff";

// Özet ekranı S06 ile gelir; o zamana kadar ilk çalışan bölüm açılır.
export default async function AdminPage() {
  await requireStaff();
  redirect("/admin/customers");
}
