import { isInviteCodeRequired } from "@/lib/security/invite";
import { SignupClient } from "./SignupClient";

export const dynamic = "force-dynamic";

export default function SignupPage() {
  return <SignupClient inviteRequired={isInviteCodeRequired()} />;
}