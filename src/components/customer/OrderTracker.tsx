"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ORDER_TYPES, PAYMENT_METHODS, PAYMENT_STATUS, STATUS_FLOW, STATUS_LABEL, yuan } from "@/lib/constants";
import type { PublicChannel } from "@/lib/payment";
import type { OrderDTO } from "@/lib/types";
import { useEventStream } from "@/lib/useOrders";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import CheckoutPanel from "./CheckoutPanel";

const HINTS: Record<string, string> = {
  pending: "订单已提交，等待商家接单…",
  preparing: "商家正在为您精心制作",
  ready: "您的餐品已做好，请取餐 / 等待上菜",
  completed: "订单已完成，感谢光临！",
  cancelled: "订单已取消",
};

type Checkout = {
  channels: PublicChannel[];
  payment: {
    channel: string;
    mode: "manual" | "simulated" | "qrcode" | "gateway";
    qrUrl: string;
    accountName: string;
    note: string;
    redirectUrl: string;
  } | null;
};

export default function OrderTracker({ id }: { id: string }) {
  const [order, setOrder] = useState<OrderDTO | null>(null);
  const [checkout, setCheckout] = useState<Checkout>({ channels: [], payment: null });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      // 收银台接口同时返回订单、可用渠道与收款码，一次请求即可
      const res = await fetch(`/api/orders/${id}/pay`, { cache: "no-store" });
      if (res.status === 404) return setError("订单不存在");
      if (!res.ok) return;
      const data = await res.json();
      setOrder(data.order);
      setCheckout({ channels: data.channels ?? [], payment: data.payment ?? null });
      setError("");
    } catch {
      // 网络波动时保留当前数据，下次刷新重试
    }
  }, [id]);

  const finished = order?.status === "completed" || order?.status === "cancelled";
  // 终态后不再订阅事件
  const { state: connection } = useEventStream(finished ? null : `/api/orders/${id}/stream`, load);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (finished) return;
    // SSE 不可用时的兜底轮询
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [finished, load]);

  async function cancel() {
    setCancelOpen(false);
    setBusy(true);
    const res = await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel" }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return toast(data.error || "取消失败", "error");
    setOrder(data);
    toast("订单已取消", "success");
  }

  
  if (error) {
    return (
      <div className="p-10 text-center">
        <p className="text-stone-500">{error}</p>
        <Link href="/" className="mt-4 inline-block rounded-full bg-orange-600 px-6 py-2 text-white">
          返回点餐
        </Link>
      </div>
    );
  }
  if (!order) return <div className="m-4 h-64 animate-pulse rounded-2xl bg-white" />;

  const cancelled = order.status === "cancelled";
  const stepIdx = STATUS_FLOW.indexOf(order.status);
  const needPay = order.paymentStatus === "unpaid" && !cancelled && order.status !== "completed";

  return (
    <div className="space-y-4 p-4">
      <section className="rounded-3xl bg-gradient-to-br from-orange-500 to-red-500 p-6 text-white">
        <div className="flex items-start justify-between">
          <p className="text-sm text-orange-100">
            订单 #{order.no} · {ORDER_TYPES[order.type]}
            {order.tableCode ? ` · ${order.tableCode} 桌` : ""}
          </p>
          {!finished && (
            <span className="inline-flex items-center gap-1 text-[11px] text-orange-100/90">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connection === "live" ? "bg-white" : connection === "connecting" ? "bg-white/60 animate-pulse" : "bg-white/40"
                }`}
              />
              {connection === "live" ? "实时更新" : connection === "connecting" ? "连接中" : "定时刷新"}
            </span>
          )}
        </div>
        <h1 className="mt-1 text-2xl font-bold">{STATUS_LABEL[order.status]}</h1>
        <p className="mt-1 text-sm text-orange-50">
          {HINTS[order.status]}
          {cancelled && order.cancelReason ? `（${order.cancelReason}）` : ""}
        </p>

        {!cancelled && (
          <ol className="mt-5 flex items-center">
            {STATUS_FLOW.map((s, i) => (
              <li key={s} className="flex flex-1 flex-col items-center last:flex-none">
                <div className="flex w-full items-center">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      i <= stepIdx ? "bg-white text-orange-600" : "bg-white/30 text-white"
                    }`}
                  >
                    {i < stepIdx ? "✓" : i + 1}
                  </span>
                  {i < STATUS_FLOW.length - 1 && <span className={`h-0.5 flex-1 ${i < stepIdx ? "bg-white" : "bg-white/30"}`} />}
                </div>
              </li>
            ))}
          </ol>
        )}
        {!cancelled && (
          <div className="mt-2 grid grid-cols-4 text-center text-[11px] text-orange-50">
            {STATUS_FLOW.map((s) => (
              <span key={s}>{STATUS_LABEL[s]}</span>
            ))}
          </div>
        )}
      </section>

      {needPay && (
        <CheckoutPanel
          order={order}
          channels={checkout.channels}
          payInfo={checkout.payment}
          onUpdated={(next) => {
            setOrder(next);
            void load();
          }}
        />
      )}

      <section className="rounded-2xl bg-white p-4">
        <h2 className="mb-2 font-semibold">菜品明细</h2>
        <ul className="divide-y divide-stone-100">
          {order.items.map((it) => (
            <li key={it.id} className="flex justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <div className="font-medium">
                  {it.name} <span className="text-stone-400">×{it.quantity}</span>
                </div>
                {(it.options || it.note) && (
                  <div className="text-xs text-stone-400">
                    {it.options}
                    {it.note ? `${it.options ? "；" : ""}备注:${it.note}` : ""}
                  </div>
                )}
              </div>
              <span className="shrink-0 font-medium">{yuan(it.price * it.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-center justify-between border-t border-stone-100 pt-3">
          <span className="text-stone-500">合计</span>
          <span className="text-xl font-bold text-orange-600">{yuan(order.total)}</span>
        </div>
      </section>

      <section className="space-y-1.5 rounded-2xl bg-white p-4 text-sm text-stone-600">
        <Row label="支付方式" value={PAYMENT_METHODS[order.paymentMethod]} />
        <Row label="支付状态" value={PAYMENT_STATUS[order.paymentStatus]} />
        {order.customerName && <Row label="称呼" value={order.customerName} />}
        {order.phone && <Row label="手机号" value={order.phone} />}
        {order.address && <Row label="配送地址" value={order.address} />}
        {order.note && <Row label="备注" value={order.note} />}
        <Row label="下单时间" value={new Date(order.createdAt).toLocaleString("zh-CN")} />
      </section>

      <div className="flex gap-3">
        <Link href="/" className="flex-1 rounded-full bg-orange-600 py-3 text-center font-semibold text-white">
          继续点餐
        </Link>
        {order.status === "pending" && order.paymentStatus === "unpaid" && (
          <button
            disabled={busy}
            onClick={() => setCancelOpen(true)}
            className="flex-1 rounded-full border border-stone-300 bg-white py-3 font-semibold text-stone-600 disabled:opacity-60"
          >
            取消订单
          </button>
        )}
      </div>

      <ConfirmDialog
        open={cancelOpen}
        title="取消订单？"
        description="商家接单后将无法自行取消。"
        confirmText="取消订单"
        cancelText="再想想"
        danger
        busy={busy}
        onConfirm={cancel}
        onClose={() => setCancelOpen(false)}
      />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="shrink-0 text-stone-400">{label}</span>
      <span className="text-right text-stone-700">{value}</span>
    </div>
  );
}