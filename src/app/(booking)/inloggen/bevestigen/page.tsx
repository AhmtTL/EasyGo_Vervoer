import { titled } from "@/components/admin/server";
import { ConfirmLink } from "@/components/member/auth";

export const generateMetadata = titled("signin.title");

export default function ConfirmSignInPage() {
  return <ConfirmLink kind="login" />;
}
