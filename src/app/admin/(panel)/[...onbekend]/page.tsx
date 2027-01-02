import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth/staff";

/** Panelde olmayan adres: önce giriş istenir, sonra panelin kendi 404 sayfası açılır. */
export default async function UnknownPanelPage() {
  await requireStaff();
  notFound();
}
