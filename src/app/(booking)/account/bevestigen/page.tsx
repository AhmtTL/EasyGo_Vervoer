import { titled } from "@/components/admin/server";
import { ConfirmLink } from "@/components/member/auth";

export const generateMetadata = titled("signin.create");

export default function ConfirmAccountPage() {
  return <ConfirmLink kind="register" />;
}
