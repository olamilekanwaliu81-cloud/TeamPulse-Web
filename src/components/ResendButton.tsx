"use client";

import { useActionState } from "react";
import { resendInvite } from "@/app/actions/team";

/** Sends the welcome email again. It shows "Sending…", then "Sent", and stays off so it is not sent twice by mistake. */
export function ResendButton({ memberId, label = "Resend", className = "btn sm" }: { memberId: string; label?: string; className?: string }) {
  const [state, run, pending] = useActionState(resendInvite, undefined);
  const sent = Boolean(state?.ok);
  return (
    <form action={run} className="resend">
      <input type="hidden" name="id" value={memberId} />
      <button className={sent ? `${className} sent` : className} type="submit" disabled={pending || sent}>
        {pending ? "Sending…" : sent ? "Sent ✓" : label}
      </button>
      <p className={`hint ${state?.error ? "bad" : "good"}`} role="status" aria-live="polite">{state?.error ?? state?.ok ?? ""}</p>
    </form>
  );
}
