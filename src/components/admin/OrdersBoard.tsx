"use client";

import { useEffect, useState } from "react";
import { ORDER_TYPES, PAYMENT_METHODS, PAYMENT_STATUS, STATUS_LABEL, yuan } from "@/lib/constants";
import { CHANNEL_META, isPaymentChannel } from "@/lib/paymentMeta";
import type { OrderDTO } from "@/lib/types";
import { beep, useAdminOrders } from "@/lib/useOrders";
import { ConfirmDialog, PromptDialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { ConnectionBadge } from "./ConnectionBadge";
import { isUrgent, orderUrgency, URGENCY_STYLE } from "@/lib/urgency";

const SCOPES = [
  { k: "active", label: "进行中" },
  { k: "today", label: "今日全部" },
  { k: "done", label: "已完成" },
  { k: "cancelled", label: "已取消" },
];

const BADGE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700",
  preparing: "bg-blue-100 text-blue-700",
  ready: "bg-green-100 text-green-700",
  completed: "bg-stone-100 text-stone-500",
  cancelled: "bg-red-50 text-red-500",
};

export default function OrdersBoard() {
  const [scope, setScope] = useState("active");
  const [soundOn, setSoundOn] = useState(true);
  const { orders, error, update, connection } = useAdminOrders(scope, 30_000, soundOn);
  const toast = useToast();
  // 每 15 秒重算一次等待时长，让计时与告警配色能自己推进
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const pendingCount = orders?.filter((o) => o.status === "pending").length ?? 0;
  const urgentCount = orders?.filter((o) => o.status !== "completed" && o.status !== "cancelled" && orderUrgency(o, now).level !== "normal").length ?? 0;
  const criticalCount = orders?.filter((o) => orderUrgency(o, now).level === "critical").length ?? 0;

  useEffect(() => {
    const prefix = criticalCount > 0 ? `🔴 ${criticalCount} 超时` : pendingCount > 0 ? `(${pendingCount}) 新订单` : "";
    document.title = prefix ? `${prefix} · 商家后台` : "商家后台";
  }, [pendingCount, criticalCount]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {SCOPES.map((s) => (
          <button
            key={s.k}
            onClick={() => setScope(s.k)}
            className={`rounded-full px-4 py-2 text-sm font-medium ${
              scope === s.k ? "bg-stone-900 text-white" : "bg-white text-stone-600"
            }`}
          >
            {s.label}
            {s.k === "active" && pendingCount > 0 && (
              <span className="ml-1.5 rounded-full bg-red-500 px-1.5 text-xs text-white">{pendingCount}</span>
            )}
          </button>
        ))}
        {urgentCount > 0 && (
          <span
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
              criticalCount > 0 ? "bg-red-600 text-white" : "bg-orange-100 text-orange-800"
            }`}
          >
            {criticalCount > 0 ? `🔴 ${criticalCount} 单严重超时` : `⚠ ${urgentCount} 单需关注`}
          </span>
        )}
        <ConnectionBadge state={connection} className="ml-1" />
        <button
          onClick={() => {
            setSoundOn((v) => !v);
            if (!soundOn) beep();
          }}
          className="ml-auto rounded-full bg-white px-4 py-2 text-sm text-stone-600"
        >
          {soundOn ? "🔔 提示音开" : "🔕 提示音关"}
        </button>
        {error && <span className="text-sm text-red-500">{error}</span>}
      </div>

      {!orders && <div className="h-40 animate-pulse rounded-2xl bg-white" />}
      {orders && orders.length === 0 && (
        <div className="rounded-2xl bg-white p-16 text-center text-stone-400">
          <div className="text-5xl">📭</div>
          <p className="mt-3">暂无订单</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {orders?.map((o) => (
          <OrderCard
            key={o.id}
            o={o}
            now={now}
            onUpdate={async (id, patch) => {
              const err = await update(id, patch);
              if (err) toast(err, "error");
              else toast("已更新", "success");
              return err;
            }}
          />
        ))}
      </div>
    </div>
  );
}

type UpdateFn = (id: string, patch: Record<string, unknown>) => Promise<string | null>;

function OrderCard({ o, now, onUpdate }: { o: OrderDTO; now: number; onUpdate: UpdateFn }) {
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);

  async function act(patch: Record<string, unknown>) {
    setBusy(true);
    await onUpdate(o.id, patch);
    setBusy(false);
  }

  const btn = "rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50";

  const urgency = orderUrgency(o, now);
  const style = URGENCY_STYLE[urgency.level];
  const urgent = isUrgent(urgency);
  const created = new Date(o.createdAt);

  return (
    <article
      className={`flex flex-col rounded-2xl bg-white p-4 shadow-sm ${
        urgent ? style.lightRing : o.status === "pending" ? "ring-2 ring-amber-400" : ""
      }`}
      title={urgent ? urgency.hint : undefined}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-lg font-bold">
            #{o.no}{" "}
            <span className="text-orange-600">
              {ORDER_TYPES[o.type]}
              {o.tableCode ? ` · ${o.tableCode}桌` : ""}
            </span>
          </div>
          <div className="mt-0.5 text-xs text-stone-400">
            下单 {created.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
          </div>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE[o.status]}`}>
          {STATUS_LABEL[o.status]}
        </span>
      </div>

      {/* 等待时长：最醒目的信息，超时会变红并带脉冲 */}
      <div
        className={`mt-2 flex items-center gap-2 rounded-xl px-3 py-2 ${style.lightBg} ${
          urgency.level === "critical" ? "animate-urgency" : ""
        }`}
      >
        <span className="text-lg leading-none">{urgent ? (urgency.level === "critical" ? "🚨" : "⏰") : "🕒"}</span>
        <span className={`text-2xl font-bold tabular-nums leading-none ${style.lightText}`}>
          {urgency.label}
        </span>
        {urgent && (
          <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${style.lightText} bg-white/70`}>
            {style.label}
          </span>
        )}
      </div>

      <ul className="mt-3 flex-1 space-y-1.5 border-y border-dashed border-stone-200 py-3 text-sm">
        {o.items.map((it) => (
          <li key={it.id} className="flex justify-between gap-2">
            <div className="min-w-0">
              <span className="font-medium">{it.name}</span>
              {(it.options || it.note) && (
                <div className="text-xs text-stone-400">
                  {it.options}
                  {it.note ? `${it.options ? "；" : ""}备注:${it.note}` : ""}
                </div>
              )}
            </div>
            <span className="shrink-0 font-semibold">×{it.quantity}</span>
          </li>
        ))}
      </ul>

      <div className="mt-3 space-y-1 text-sm text-stone-600">
        {o.note && <p className="rounded-lg bg-amber-50 px-3 py-1.5 text-amber-800">📝 {o.note}</p>}
        {(o.customerName || o.phone) && (
          <p>
            👤 {o.customerName}{" "}
            {o.phone && (
              <a href={`tel:${o.phone}`} className="text-blue-600">
                {o.phone}
              </a>
            )}
          </p>
        )}
        {o.address && <p>📍 {o.address}</p>}
        {o.cancelReason && <p className="text-red-500">取消原因：{o.cancelReason}</p>}
        <div className="flex items-center justify-between pt-1">
          <span className="flex items-center gap-1 text-xs">
            {isPaymentChannel(o.paymentMethod) && <span>{CHANNEL_META[o.paymentMethod].icon}</span>}
            {PAYMENT_METHODS[o.paymentMethod] ?? o.paymentMethod} ·{" "}
            <span
              className={
                o.paymentStatus === "paid"
                  ? "font-semibold text-green-600"
                  : o.paymentStatus === "refunded"
                    ? "text-stone-500"
                    : "font-semibold text-red-500"
              }
            >
              {PAYMENT_STATUS[o.paymentStatus] ?? o.paymentStatus}
            </span>
          </span>
          <span className="text-xl font-bold text-orange-600">{yuan(o.total)}</span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {o.status === "pending" && (
          <>
            <button disabled={busy} onClick={() => act({ status: "preparing" })} className={`${btn} flex-1 bg-orange-600 text-white`}>
              接单
            </button>
            <button disabled={busy} onClick={() => setRejectOpen(true)} className={`${btn} border border-stone-300 text-stone-600`}>
              拒单
            </button>
          </>
        )}
        {o.status === "preparing" && (
          <>
            <button disabled={busy} onClick={() => act({ status: "ready" })} className={`${btn} flex-1 bg-blue-600 text-white`}>
              出餐完成
            </button>
            <button disabled={busy} onClick={() => setRejectOpen(true)} className={`${btn} border border-stone-300 text-stone-600`}>
              取消
            </button>
          </>
        )}
        {o.status === "ready" && (
          <button disabled={busy} onClick={() => act({ status: "completed" })} className={`${btn} flex-1 bg-green-600 text-white`}>
            已送达 / 已取餐
          </button>
        )}
        {o.paymentStatus === "unpaid" && o.status !== "cancelled" && o.status !== "completed" && (
          <button disabled={busy} onClick={() => setPayOpen(true)} className={`${btn} border border-green-600 text-green-700`}>
            标记已收款
          </button>
        )}
        {o.paymentStatus === "paid" && (
          <button disabled={busy} onClick={() => setRefundOpen(true)} className={`${btn} border border-red-300 text-red-600`}>
            退款
          </button>
        )}
        <a
          href={`/admin/orders/${o.id}/ticket`}
          target="_blank"
          rel="noreferrer"
          className={`${btn} border border-stone-300 text-stone-600`}
        >
          🖨️ 小票
        </a>
      </div>

      <PromptDialog
        open={rejectOpen}
        title={o.status === "pending" ? "拒单原因" : "取消原因"}
        description="原因会展示给顾客"
        defaultValue="菜品已售完"
        confirmText={o.status === "pending" ? "确认拒单" : "确认取消"}
        danger
        busy={busy}
        onSubmit={(reason) => {
          setRejectOpen(false);
          void act({ status: "cancelled", cancelReason: reason });
        }}
        onClose={() => setRejectOpen(false)}
      />

      <ConfirmDialog
        open={payOpen}
        title="确认已收款？"
        description={`${PAYMENT_METHODS[o.paymentMethod] ?? o.paymentMethod} · ${yuan(o.total)}，将写入一笔收款流水。`}
        confirmText="已收款"
        busy={busy}
        onConfirm={async () => {
          setPayOpen(false);
          await act({ paymentStatus: "paid" });
        }}
        onClose={() => setPayOpen(false)}
      />

      <PromptDialog
        open={refundOpen}
        title="确认退款？"
        description={`将为 ${yuan(o.total)} 写入一笔退款流水，订单支付状态变为「已退款」。`}
        label="退款原因"
        placeholder="如：顾客取消 / 菜品问题"
        defaultValue="顾客申请退款"
        confirmText="确认退款"
        danger
        busy={busy}
        onSubmit={(reason) => {
          setRefundOpen(false);
          void act({ paymentStatus: "refunded", refundReason: reason });
        }}
        onClose={() => setRefundOpen(false)}
      />
    </article>
  );
}