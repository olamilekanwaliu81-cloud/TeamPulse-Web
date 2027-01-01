"use client";

import { useActionState, useState } from "react";
import { letterAction } from "@/app/actions/goal-review";
import { CopyText } from "./CopyText";

/** The letter, to change, copy, save or send. */
export function LetterEditor({ id, letter, email, sent }: { id: string; letter: string; email: string | null; sent: boolean }) {
  const [text, setText] = useState(letter);
  const [state, run, pending] = useActionState(letterAction, undefined);
  return (
    <form action={run}>
      <input type="hidden" name="id" value={id} />
      <div className="field"><label htmlFor="letter">The letter</label><textarea id="letter" name="letter" rows={24} value={text} onChange={(e) => setText(e.target.value)} /></div>
      <p className={`hint ${state?.error ? "bad" : "good"}`} role="alert" aria-live="polite">{state?.error ?? state?.ok ?? ""}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {email && <button className="btn primary" name="do" value="send" disabled={pending}>{pending ? "One moment…" : `${sent ? "Send again" : "Send"} to ${email}`}</button>}
        <CopyText text={text} label="Copy the letter" className={email ? "btn" : "btn primary"} />
        <button className="btn" name="do" value="save" disabled={pending}>Save without sending</button>
      </div>
    </form>
  );
}
