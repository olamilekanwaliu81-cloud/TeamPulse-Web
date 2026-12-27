"use client";

import { useLayoutEffect, useRef } from "react";

/** The message area. It stays at the newest message when the conversation opens and when one arrives. */
export function ChatScroll({ count, children }: { count: number; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [count]);
  return <div className="chat-scroll" ref={box} role="log" aria-live="polite">{children}</div>;
}
