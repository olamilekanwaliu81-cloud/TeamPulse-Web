"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { markRead } from "@/app/actions/messages";

/** Marks the conversation as read while it is open, and looks for new messages every 10 seconds. */
export function ThreadLive({ memberId, unread }: { memberId: string; unread: number }) {
  const router = useRouter();
  useEffect(() => { if (unread) markRead(memberId); }, [memberId, unread]);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 10_000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
