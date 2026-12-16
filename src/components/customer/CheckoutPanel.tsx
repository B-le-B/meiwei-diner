"use client";

import { useCallback, useEffect, useState } from "react";
import { yuan } from "@/lib/constants";
import type { PublicChannel } from "@/lib/payment";
import type { OrderDTO } from "@/lib/types";
import type { PaymentMode } from "@/db/schema";
import { useToast } from "@/components/ui/Toast";
import PaymentPicker, { channelHint } from "./PaymentPicker";

type PayInfo = {
  channel: string;
  mode: PaymentMode;
  qrUrl: string;
  accountName: string;
  note: string;
  redirectUrl: string;
};

/**
 * 收银台：待支付订单的支付方式选择与付款操作。
 *
 * - 模拟模式：点「立即支付」直接成功（演示环境）
 * - 收款码模式：展示商家收款码，顾客扫码后点「我已支付」，等店员确认到账
 * - 网关模式：真实接入时跳转第三方收银台；演示环境给出说明
 */
export default function CheckoutPanel({
  order,
  channels,
  payInfo,
  onUpdated,
}: {
  order: OrderDTO;
  channels: PublicChannel[];
  payInfo: PayInfo | null;
  onUpdated: (order: OrderDTO) => void;
}) {
  const [channel, setChannel] = useState(order.paymentMethod);
  const [busy, setBusy] = useState(false);
  const [declared, setDeclared] = useState(false);
  const toast = useToast();

  // 改选渠道后回到待确认状态
  const changeChannel = useCallback((next: string) => {
    setChannel(next);
    setDeclared(false);
  }, []);

  // 订单被店员确认收款后收银台会卸载；若只是状态变了，这里同步收起等待提示
  useEffect(() => {
    if (order.paymentStatus !== "unpaid") setDeclared(false);
  }, [order.paymentStatus]);

  const selected = channels.find((c) => c.channel === channel);
  const offline = selected && !selected.online;

  async function pay() {
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "支付失败");
      const next: OrderDTO = data.order;
      onUpdated(next);

      if (next.paymentStatus === "paid") {
        toast("支付成功", "success");
        return;
      }

      // 已经跳出到第三方收银台
      if (data.payment?.redirectUrl) {
        window.location.href = data.payment.redirectUrl;
        return;
      }

      // 收款码 / 网关（演示）：先通知店员，等店员确认到账
      setDeclared(true);
      toast(selected?.mode === "qrcode" ? "已通知店员确认，请稍候" : "已发起支付，等待店员确认到账", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "支付失败", "error");
    } finally {
      setBusy(false);
    }
  }

  const mode = selected?.mode ?? payInfo?.mode ?? "simulated";
  const qr = selected?.qrUrl || (payInfo?.channel === channel ? payInfo.qrUrl : "");

  return (
    <section className="space-y-3 rounded-2xl bg-white p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">选择支付方式</h2>
        <span className="text-lg font-bold text-orange-600">{yuan(order.total)}</span>
      </div>

      <PaymentPicker channels={channels} value={channel} onChange={changeChannel} />
      <p className="text-xs text-stone-400">{channelHint(selected)}</p>

      {/* 收款码 */}
      {mode === "qrcode" && (
        <div className="rounded-xl border border-stone-200 p-4 text-center">
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="收款码" className="mx-auto h-48 w-48 rounded-lg object-contain" />
          ) : (
            <p className="py-10 text-sm text-stone-400">商家尚未上传收款码，请到前台付款</p>
          )}
          {selected?.accountName && <p className="mt-2 text-sm text-stone-600">收款方：{selected.accountName}</p>}
          <p className="mt-2 text-xs text-stone-400">
            请用 {selected?.label} 扫码付款 {yuan(order.total)}，完成后点击下方按钮通知店员。
          </p>
        </div>
      )}

      {/* 已声明付款，等待店员确认 */}
      {declared && order.paymentStatus === "unpaid" && (
        <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          已通知店员确认到账，确认后订单会自动更新，本页无需刷新。
        </div>
      )}

      {!offline && (
        <button
          disabled={busy || declared}
          onClick={pay}
          style={!busy && !declared && selected ? { backgroundColor: selected.color } : undefined}
          className="w-full rounded-full bg-orange-600 py-3 font-semibold text-white disabled:opacity-60"
        >
          {busy
            ? "处理中…"
            : declared
              ? "等待店员确认…"
              : mode === "qrcode"
                ? "我已支付"
                : mode === "gateway"
                  ? `前往${selected?.label ?? "支付"}`
                  : `使用${selected?.label ?? "在线支付"}支付`}
        </button>
      )}

      {offline && (
        <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-500">
          已选择到店付款，可凭订单号在前台结账。改选上面的线上方式可立即支付。
        </p>
      )}
    </section>
  );
}