"use client";

import type { PublicChannel } from "@/lib/payment";

/**
 * 支付方式选择：横向大按钮，图标 + 名称，选中态用渠道品牌色描边。
 * 收银台（下单页）与订单页改选渠道共用。
 */
export default function PaymentPicker({
  channels,
  value,
  onChange,
  compact = false,
}: {
  channels: PublicChannel[];
  value: string;
  onChange: (channel: string) => void;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 gap-2 sm:grid-cols-3"}>
      {channels.map((c) => {
        const on = value === c.channel;
        return (
          <button
            key={c.channel}
            type="button"
            onClick={() => onChange(c.channel)}
            aria-pressed={on}
            className={`flex items-center gap-2 rounded-xl border px-3 transition ${
              compact ? "py-2" : "py-2.5"
            } ${on ? "bg-white font-semibold shadow-sm" : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"}`}
            style={on ? { borderColor: c.color, color: c.color, boxShadow: `0 0 0 1px ${c.color}` } : undefined}
          >
            <span className="w-5 shrink-0 text-center text-lg leading-none">{c.icon}</span>
            <span className="truncate text-sm">{c.label}</span>
            {on && <span className="ml-auto text-xs">✓</span>}
          </button>
        );
      })}
    </div>
  );
}

/** 选中渠道的说明文字（模式相关的提示） */
export function channelHint(c: PublicChannel | undefined): string {
  if (!c) return "";
  if (c.note) return c.note;
  if (c.mode === "manual") return "用餐后 / 取餐时在前台结账";
  if (c.mode === "simulated") return "演示环境：提交后模拟支付成功，不会产生真实扣款";
  if (c.mode === "qrcode") return "提交后展示收款码，扫码付款后请等店员确认到账";
  return "提交后跳转第三方收银台完成支付";
}