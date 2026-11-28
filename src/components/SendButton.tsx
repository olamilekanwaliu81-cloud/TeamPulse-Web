"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions/auth";

type Props = {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  memberId: string;
  label: string;
  className?: string;
  sentLabel?: string;
  /** The server already knows it was sent, for example after the page is reloaded. */
  done?: boolean;
};

/** A button that sends an email. It shows "Sending…", then "Sent", and stays off so it is not sent twice by mistake. */
export function SendButton({ action, memberId, label, className = "btn sm", sentLabel = "Sent ✓", done = false }: Props) {
  const [state, run, pending] = useActionState(action, undefined);
  const sent = done || Boolean(state?.ok);
  return (
    <form action={run} className="resend">
      <input type="hidden" name="id" value={memberId} />
      <button className={sent ? `${className} sent` : className} type="submit" disabled={pending || sent}>
        {pending ? "Sending…" : sent ? sentLabel : label}
      </button>
      <p className={`hint ${state?.error ? "bad" : "good"}`} role="status" aria-live="polite">{state?.error ?? state?.ok ?? ""}</p>
    </form>
  );
}
