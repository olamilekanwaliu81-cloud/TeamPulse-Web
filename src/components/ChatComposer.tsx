"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { sendMessage } from "@/app/actions/messages";

/** The message box: grows as you type, sends with Enter on a computer, and keeps your words if sending fails. */
export function ChatComposer({ memberId, max, quick }: { memberId: string; max: number; quick: string[] }) {
  const [text, setText] = useState("");
  const [state, run, pending] = useActionState(sendMessage, undefined);
  const box = useRef<HTMLTextAreaElement>(null);
  const last = useRef("");

  useEffect(() => { if (state?.error) setText((t) => t || last.current); }, [state]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [text]);

  return (
    <form className="chat-composer" action={(data) => { last.current = text; setText(""); run(data); }}>
      {quick.length > 0 && !text && (
        <div className="chat-quick">{quick.map((q) => <button key={q} type="button" onClick={() => { setText(q); box.current?.focus(); }}>{q}</button>)}</div>
      )}
      {state?.error && <p className="hint bad" role="alert">{state.error}</p>}
      <div className="chat-input">
        <input type="hidden" name="member" value={memberId} />
        <textarea ref={box} name="body" rows={1} maxLength={max} value={text} placeholder="Write a message…" aria-label="Your message"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // On a phone, Enter makes a new line and the button sends.
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || !window.matchMedia("(pointer: fine)").matches) return;
            e.preventDefault();
            if (text.trim() && !pending) e.currentTarget.form?.requestSubmit();
          }} />
        <button type="submit" className="chat-send" disabled={pending || !text.trim()} aria-label="Send">
          {pending ? <span className="chat-spin" /> : <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21.2 12.9c.8-.3.8-1.5 0-1.8L3.4 3.6c-.7-.3-1.4.3-1.3 1l1.3 6.1c.1.4.4.7.8.7l8.3.6-8.3.6c-.4 0-.7.3-.8.7l-1.3 6.1c-.1.7.6 1.3 1.3 1Z" /></svg>}
        </button>
      </div>
      {text.length > max - 200 && <p className="chat-left">{max - text.length} characters left</p>}
    </form>
  );
}
