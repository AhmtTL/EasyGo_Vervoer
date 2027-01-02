import { titled } from "@/components/admin/server";
import { ConfirmLink } from "@/components/member/auth";

export const generateMetadata = titled("signin.confirm.email.title");

export default function ConfirmEmailPage() {
  return <ConfirmLink kind="email" />;
}
