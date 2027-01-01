import { InvitationForm } from "@/components/admin/auth-forms";
import { titled } from "@/components/admin/server";

export const generateMetadata = titled("auth.invitation.title");

export default function InvitationPage() {
  return <InvitationForm />;
}
