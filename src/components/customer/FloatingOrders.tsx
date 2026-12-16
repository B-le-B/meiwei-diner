"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ORDER_TYPES, STATUS_LABEL, timeAgo, yuan } from "@/lib/constants";
import type { OrderDTO } from "@/lib/types";

const ACTIVE = new Set(["pending", "preparing", "ready"]);

const DOT: Record<string, string> = {
  pending: "bg-amber-500",
  preparing: "bg-blue-500",
  ready: "bg-green-500",
};

/**
 * 悬浮的「我的订单」入口。
 *
 * 默认是一个圆形悬浮球，显示进行中订单数；点一下展开最近几单的卡片面板，
 * 可以直接跳订单详情，也可以去完整列表。面板外点击 / Esc 收起。
 * 位置在右上角并留出安全区，避免遮挡底部结算栏。
 */
export default function FloatingOrders({ latestOrderId }: { latestOrderId?: string }) {
  const [orders, setOrders] = useState<OrderDTO[] | null>(null);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    let ids: string[] = [];
    try {
      ids = JSON.parse(localStorage.getItem("diner_orders") || "[]");
    } catch {
      ids = [];
    }
    if (!ids.length) {
      setOrders([]);
      return;
    }
    try {
      const res = await fetch(`/api/orders?ids=${ids.join(",")}`, { cache: "no-store" });
      const data = await res.json();
      setOrders(Array.isArray(data) ? data : []);
    } catch {
      // 网络波动时保留已有列表
    }
  }, []);

  // 首次加载 + 有进行中订单时每 20 秒刷新状态
  useEffect(() => {
    load();
  }, [load, latestOrderId]);

  const hasActive = !!orders?.some((o) => ACTIVE.has(o.status));
  useEffect(() => {
    if (!hasActive) return;
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [hasActive, load]);

  // 展开后：点外部或 Esc 收起
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const activeCount = orders?.filter((o) => ACTIVE.has(o.status)).length ?? 0;
  const recent = orders?.slice(0, 3) ?? [];

  return (
    <div
      ref={rootRef}
      /* 停靠在与内容列右缘对齐的位置，不压住卡片上的加减按钮 */
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+6.5rem)] z-40 mx-auto flex max-w-3xl justify-start px-4"
    >
      <div className="pointer-events-auto relative">
        <button
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? "收起我的订单" : "展开我的订单"}
          title="我的订单"
          className="relative flex h-12 w-12 items-center justify-center rounded-full bg-stone-900 text-xl text-white shadow-xl shadow-black/40 ring-2 ring-orange-400 transition active:scale-95"
        >
          <span>{open ? "×" : "🧾"}</span>
          {!open && activeCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1 text-[11px] font-bold text-white ring-2 ring-stone-900">
              {activeCount}
            </span>
          )}
        </button>

        {open && (
          <div
            ref={panelRef}
            className="menu-pop absolute bottom-full left-0 mb-2 w-[19rem] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-stone-200"
          >
            <div className="flex items-center justify-between border-b border-stone-100 px-4 py-2.5">
              <span className="text-sm font-semibold">我的订单</span>
              <button onClick={() => setOpen(false)} aria-label="关闭" className="-m-1 p-1 text-xl leading-none text-stone-400">
                ×
              </button>
            </div>

            {orders === null && <div className="h-24 animate-pulse bg-stone-50" />}

            {orders !== null && recent.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-stone-400">还没有订单</p>
            )}

            {recent.length > 0 && (
              <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto">
                {recent.map((o) => (
                  <li key={o.id}>
                    <Link
                      href={`/order/${o.id}`}
                      onClick={() => setOpen(false)}
                      className="block px-4 py-3 active:bg-stone-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">
                          #{o.no} · {ORDER_TYPES[o.type]}
                          {o.tableCode ? ` ${o.tableCode}桌` : ""}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 text-xs text-stone-500">
                          <span className={`h-1.5 w-1.5 rounded-full ${DOT[o.status] ?? "bg-stone-300"}`} />
                          {STATUS_LABEL[o.status]}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-stone-400">
                        <span className="truncate">
                          {o.items.map((i) => `${i.name}×${i.quantity}`).join("、")}
                        </span>
                        <span className="ml-2 shrink-0 font-semibold text-orange-600">{yuan(o.total)}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <Link
              href="/orders"
              onClick={() => setOpen(false)}
              className="block border-t border-stone-100 px-4 py-3 text-center text-sm font-medium text-orange-600 active:bg-orange-50"
            >
              查看全部订单 →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}