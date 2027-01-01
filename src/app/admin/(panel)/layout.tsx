import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/shell";
import { requireStaff } from "@/server/auth/staff";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const { name, email } = await requireStaff();
  return (
    <AdminShell name={name} email={email}>
      {children}
    </AdminShell>
  );
}
