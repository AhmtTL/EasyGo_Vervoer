import { CodeForm } from "@/components/admin/auth-forms";
import { titled } from "@/components/admin/server";

export const generateMetadata = titled("auth.code.title");

export default function CodePage() {
  return <CodeForm />;
}
