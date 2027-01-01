import { VerifyLink } from "@/components/admin/auth-forms";
import { titled } from "@/components/admin/server";

export const generateMetadata = titled("auth.verify.title");

export default function VerifyPage() {
  return <VerifyLink />;
}
