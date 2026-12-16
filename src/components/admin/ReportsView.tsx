"use client";

import { useEffect, useState } from "react";
import { ORDER_TYPES, PAYMENT_METHODS, yuan } from "@/lib/constants";
import { CHANNEL_META, isPaymentChannel } from "@/lib/paymentMeta";

type Report = {
  today: { orders: number; revenue: number; avg: number };
  active: number;
  cancelledToday: number;
  payments: { count: number; amount: number; unpaidOrders: number; refunded: number };
  daily: { day: string; revenue: number; orders: number }[];
  top: { name: string; qty: number; revenue: number }[];
  byType: { type: string; orders: number; revenue: number }[];
  byChannel: { method: string; amount: number; count: number }[];
};

export default function ReportsView() {
  const [r, setR] = useState<Report | null>(null);

  useEffect(() => {
    const load = () =>
      fetch("/api/admin/reports", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((d) => d && setR(d));
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);

  if (!r) return <div className="h-60 animate-pulse rounded-2xl bg-white" />;

  const maxRev = Math.max(1, ...r.daily.map((d) => d.revenue));
  const maxQty = Math.max(1, ...r.top.map((t) => t.qty));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="今日营业额" value={yuan(r.today.revenue)} accent />
        <Stat label="今日订单数" value={String(r.today.orders)} sub={`客单价 ${yuan(r.today.avg)}`} />
        <Stat
          label="今日实收"
          value={yuan(r.payments.amount)}
          sub={`${r.payments.count} 笔流水 · 待收款 ${r.payments.unpaidOrders} 单${
            r.payments.refunded ? ` · 退款 ${r.payments.refunded} 单` : ""
          }`}
        />
        <Stat label="进行中订单" value={String(r.active)} sub={`今日取消 ${r.cancelledToday}`} />
      </div>

      <section className="rounded-2xl bg-white p-5">
        <h2 className="mb-4 font-semibold">近 7 日营业额</h2>
        <div className="flex h-48 items-end gap-2 sm:gap-4">
          {r.daily.map((d) => (
            <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs text-stone-500">{d.revenue ? yuan(d.revenue) : ""}</span>
              <div
                className="w-full max-w-12 rounded-t-lg bg-gradient-to-t from-orange-500 to-amber-400"
                style={{ height: `${Math.max(d.revenue ? 4 : 1, (d.revenue / maxRev) * 100)}%` }}
                title={`${d.orders} 单`}
              />
              <span className="text-xs text-stone-400">{d.day}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl bg-white p-5">
          <h2 className="mb-3 font-semibold">热销菜品 TOP 8（近 7 日）</h2>
          {r.top.length === 0 && <p className="py-6 text-center text-sm text-stone-400">暂无数据</p>}
          <ol className="space-y-3">
            {r.top.map((t, i) => (
              <li key={t.name}>
                <div className="flex justify-between text-sm">
                  <span>
                    <span className="mr-2 inline-block w-5 text-center font-bold text-orange-600">{i + 1}</span>
                    {t.name}
                  </span>
                  <span className="text-stone-500">
                    {t.qty} 份 · {yuan(t.revenue)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-stone-100">
                  <div className="h-full rounded-full bg-orange-400" style={{ width: `${(t.qty / maxQty) * 100}%` }} />
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-2xl bg-white p-5">
          <h2 className="mb-3 font-semibold">用餐方式分布（近 7 日）</h2>
          {r.byType.length === 0 && <p className="py-6 text-center text-sm text-stone-400">暂无数据</p>}
          <ul className="space-y-3">
            {r.byType.map((t) => (
              <li key={t.type} className="flex items-center justify-between rounded-xl bg-stone-50 px-4 py-3">
                <span className="font-medium">{ORDER_TYPES[t.type] ?? t.type}</span>
                <span className="text-sm text-stone-500">
                  {t.orders} 单 · <span className="font-semibold text-orange-600">{yuan(t.revenue)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="rounded-2xl bg-white p-5">
        <h2 className="mb-1 font-semibold">收款方式分布（近 7 日）</h2>
        <p className="mb-3 text-xs text-stone-400">按实际收款渠道统计，已扣除退款。</p>
        {r.byChannel.length === 0 && <p className="py-6 text-center text-sm text-stone-400">暂无收款记录</p>}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {r.byChannel.map((c) => {
            const meta = isPaymentChannel(c.method) ? CHANNEL_META[c.method] : null;
            return (
              <li key={c.method} className="flex items-center gap-3 rounded-xl bg-stone-50 px-4 py-3">
                <span className="text-xl">{meta?.icon ?? "💰"}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{PAYMENT_METHODS[c.method] ?? meta?.label ?? c.method}</div>
                  <div className="text-xs text-stone-400">{c.count} 笔</div>
                </div>
                <span className={`shrink-0 font-semibold ${c.amount < 0 ? "text-red-500" : "text-orange-600"}`}>
                  {yuan(c.amount)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 ${accent ? "bg-gradient-to-br from-orange-500 to-red-500 text-white" : "bg-white"}`}>
      <div className={`text-sm ${accent ? "text-orange-100" : "text-stone-500"}`}>{label}</div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
      {sub && <div className="text-xs text-stone-400">{sub}</div>}
    </div>
  );
}
