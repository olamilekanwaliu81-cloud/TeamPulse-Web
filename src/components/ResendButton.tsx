import { resendInvite } from "@/app/actions/team";
import { SendButton } from "./SendButton";

/** Sends the welcome email again, with the same "Sending…" and "Sent" feedback as every send button. */
export function ResendButton({ memberId, label = "Resend", className }: { memberId: string; label?: string; className?: string }) {
  return <SendButton action={resendInvite} memberId={memberId} label={label} className={className} />;
}
