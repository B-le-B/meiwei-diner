"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ORDER_TYPES, STATUS_LABEL, timeAgo, yuan } from "@/lib/constants";
import type { OrderDTO } from "@/lib/types";

const COLORS: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700",
  preparing: "bg-blue-100 text-blue-700",
  ready: "bg-green-100 text-green-700",
  completed: "bg-stone-100 text-stone-500",
  cancelled: "bg-red-50 text-red-500",
};

export default function MyOrders() {
  const [orders, setOrders] = useState<OrderDTO[] | null>(null);

  useEffect(() => {
    let ids: string[] = [];
    try {
      ids = JSON.parse(localStorage.getItem("diner_orders") || "[]");
    } catch {}
    if (!ids.length) {
      setOrders([]);
      return;
    }
    fetch(`/api/orders?ids=${ids.join(",")}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setOrders(Array.isArray(d) ? d : []))
      .catch(() => setOrders([]));
  }, []);

  if (!orders) return <div className="m-4 h-40 animate-pulse rounded-2xl bg-white" />;
  if (!orders.length) {
    return (
      <div className="p-12 text-center text-stone-400">
        <div className="text-6xl">🧾</div>
        <p className="mt-3">还没有订单</p>
        <Link href="/" className="mt-5 inline-block rounded-full bg-orange-600 px-6 py-2 text-white">
          去点餐
        </Link>
      </div>
    );
  }

  return (
    <ul className="space-y-3 p-4">
      {orders.map((o) => (
        <li key={o.id}>
          <Link href={`/order/${o.id}`} className="block rounded-2xl bg-white p-4 shadow-sm active:bg-stone-50">
            <div className="flex items-center justify-between">
              <span className="font-semibold">
                #{o.no} · {ORDER_TYPES[o.type]}
                {o.tableCode ? ` ${o.tableCode}桌` : ""}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${COLORS[o.status]}`}>
                {STATUS_LABEL[o.status]}
              </span>
            </div>
            <p className="mt-2 truncate text-sm text-stone-500">
              {o.items.map((i) => `${i.name}×${i.quantity}`).join("、")}
            </p>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-stone-400">{timeAgo(o.createdAt)}</span>
              <span className="font-bold text-orange-600">{yuan(o.total)}</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
