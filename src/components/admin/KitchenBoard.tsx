"use client";

import { useEffect, useState } from "react";
import { ORDER_TYPES } from "@/lib/constants";
import { useAdminOrders } from "@/lib/useOrders";
import { useToast } from "@/components/ui/Toast";
import { orderUrgency, URGENCY_STYLE } from "@/lib/urgency";

export default function KitchenBoard() {
  const { orders, error, update, connection } = useAdminOrders("active", 30_000, true);
  const toast = useToast();
  // 后厨是长时间盯屏的看板：每 5 秒重算，计时几乎实时跳动
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  const cooking = orders?.filter((o) => o.status === "preparing") ?? [];
  const waiting = orders?.filter((o) => o.status === "pending").length ?? 0;
  // 按等待时长从长到短排列，最着急的排前面
  const sorted = [...cooking].sort(
    (a, b) => orderUrgency(b, now).minutes - orderUrgency(a, now).minutes,
  );
  const urgentCount = cooking.filter((o) => orderUrgency(o, now).level !== "normal").length;
  const criticalCount = cooking.filter((o) => orderUrgency(o, now).level === "critical").length;

  async function finish(id: string) {
    const err = await update(id, { status: "ready" });
    if (err) toast(err, "error");
  }

  return (
    <div className="-m-4 min-h-[calc(100vh-57px)] bg-stone-900 p-4 text-white">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">👨‍🍳 后厨看板</h1>
        <span className="rounded-full bg-white/10 px-3 py-1 text-sm">制作中 {cooking.length}</span>
        {waiting > 0 && (
          <span className="rounded-full bg-amber-500/20 px-3 py-1 text-sm text-amber-300">待前台接单 {waiting}</span>
        )}
        {urgentCount > 0 && (
          <span
            className={`rounded-full px-3 py-1 text-sm font-bold ${
              criticalCount > 0 ? "animate-urgency bg-red-600 text-white" : "bg-orange-500/30 text-orange-200"
            }`}
          >
            {criticalCount > 0 ? `🚨 ${criticalCount} 单严重超时` : `⏰ ${urgentCount} 单偏久`}
          </span>
        )}
        <span
          className="ml-auto inline-flex items-center gap-1.5 text-xs text-stone-400"
          title={connection === "live" ? "订单实时推送中" : "已切换为定时刷新"}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              connection === "live" ? "bg-green-500" : connection === "connecting" ? "bg-amber-400 animate-pulse" : "bg-stone-500"
            }`}
          />
          {connection === "live" ? "实时" : connection === "connecting" ? "连接中" : "轮询"}
        </span>
        {error && <span className="text-sm text-red-400">{error}</span>}
      </div>

      {orders && cooking.length === 0 && (
        <div className="grid place-items-center py-32 text-stone-500">
          <div className="text-6xl">✅</div>
          <p className="mt-3 text-lg">暂无待制作订单</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {sorted.map((o) => {
          const u = orderUrgency(o, now);
          const style = URGENCY_STYLE[u.level];
          const created = new Date(o.createdAt);
          return (
            <article key={o.id} className={`flex flex-col rounded-2xl p-4 ${style.darkCard}`}>
              <div className="flex items-start justify-between gap-2">
                <span className="text-2xl font-bold">
                  #{o.no}{" "}
                  <span className="text-orange-400">{o.tableCode ? `${o.tableCode}桌` : ORDER_TYPES[o.type]}</span>
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${style.darkText}`}>
                  {style.label}
                </span>
              </div>

              {/* 等待时长：后厨最需要一眼看到的信息，占满整行 */}
              <div className={`mt-2 flex items-baseline justify-between rounded-xl px-3 py-2 ${u.level === "normal" ? "bg-white/5" : "bg-black/25"}`}>
                <div className="flex items-baseline gap-1.5">
                  <span className={`text-4xl font-black tabular-nums leading-none ${style.darkText}`}>
                    {u.minutes}
                  </span>
                  <span className={`text-sm ${style.darkText}`}>分钟</span>
                </div>
                <span className="text-xs text-stone-400">
                  下单 {created.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>

              <ul className="my-3 flex-1 space-y-2">
                {o.items.map((it) => (
                  <li key={it.id} className="flex items-start justify-between gap-2 text-lg">
                    <div>
                      <span className="font-semibold">{it.name}</span>
                      {(it.options || it.note) && (
                        <div className="text-sm text-stone-400">
                          {it.options}
                          {it.note ? `${it.options ? "；" : ""}备注:${it.note}` : ""}
                        </div>
                      )}
                    </div>
                    <span className="rounded-lg bg-white/10 px-2 font-bold">×{it.quantity}</span>
                  </li>
                ))}
              </ul>
              {o.note && <p className="mb-3 rounded-lg bg-amber-500/20 px-3 py-1.5 text-sm text-amber-200">📝 {o.note}</p>}
              <button
                onClick={() => finish(o.id)}
                className="rounded-xl bg-green-600 py-3 text-lg font-bold active:bg-green-700"
              >
                出餐完成
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}