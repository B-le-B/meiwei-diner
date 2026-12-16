"use client";

import type { ConnectionState } from "@/lib/useOrders";

const LABEL: Record<ConnectionState, { text: string; dot: string }> = {
  live: { text: "实时更新", dot: "bg-green-500" },
  connecting: { text: "连接中", dot: "bg-amber-400 animate-pulse" },
  polling: { text: "轮询模式", dot: "bg-stone-400" },
};

export function ConnectionBadge({ state, className = "" }: { state: ConnectionState; className?: string }) {
  const s = LABEL[state];
  return (
    <span
      title={state === "live" ? "订单通过实时推送更新" : "实时推送不可用，已自动切换为定时刷新"}
      className={`inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs text-stone-500 ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.text}
    </span>
  );
}