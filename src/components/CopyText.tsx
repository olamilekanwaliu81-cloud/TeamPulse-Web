"use client";

import { useState } from "react";

/** A button that copies a long text. If the browser refuses, it says so: the text is always on the page to copy by hand. */
export function CopyText({ text, label, className = "btn primary" }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"" | "done" | "failed">("");
  return (
    <button className={className} type="button" aria-live="polite" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setState("done"); } catch { setState("failed"); }
      setTimeout(() => setState(""), 3000);
    }}>{state === "done" ? "Copied ✓" : state === "failed" ? "Could not copy. Select the text instead" : label}</button>
  );
}
