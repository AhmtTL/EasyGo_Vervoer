import type { ReactNode } from "react";
import { MemberShell } from "@/components/member/shell";
import { requireMember } from "@/server/auth/member";
import { getDb } from "@/server/db";
import { countUnread } from "@/server/member";

export default async function MemberLayout({ children }: { children: ReactNode }) {
  const member = await requireMember();
  return (
    <MemberShell name={member.name} email={member.email} unread={await countUnread(getDb(), member.id)}>
      {children}
    </MemberShell>
  );
}
