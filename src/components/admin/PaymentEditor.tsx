"use client";

import ImageUploadField from "./ImageUploadField";
import { CHANNEL_META, MODE_HINT, MODE_LABEL } from "@/lib/paymentMeta";
import type { PaymentChannel, PaymentChannelConfig, PaymentConfig, PaymentMode } from "@/db/schema";

/**
 * 支付方式设置：为每个渠道选择启用状态与接入方式。
 * - 到店付款固定为手动模式
 * - 微信 / 支付宝支持模拟、收款码、第三方网关
 * - 银行卡 / Apple Pay / Google Pay 默认走网关，也可演示用模拟
 */
export default function PaymentEditor({
  value,
  onChange,
}: {
  value: PaymentConfig;
  onChange: (c: PaymentConfig) => void;
}) {
  const update = (channel: PaymentChannel, patch: Partial<PaymentChannelConfig>) => {
    onChange({
      channels: value.channels.map((c) => (c.channel === channel ? { ...c, ...patch } : c)),
    });
  };

  const enabledCount = value.channels.filter((c) => c.enabled).length;

  return (
    <div className="space-y-4">
      <p className="text-xs text-stone-400">
        顾客下单时可选已启用的支付方式。当前启用 {enabledCount} 种；至少保留一种，否则顾客无法下单。
      </p>

      {value.channels.map((c) => {
        const meta = CHANNEL_META[c.channel];
        if (!meta) return null;
        return (
          <div key={c.channel} className="rounded-xl border border-stone-200 p-3">
            <div className="flex items-center gap-3">
              <span className="text-xl">{meta.icon}</span>
              <div className="min-w-0 flex-1">
                <div className="font-medium">{meta.label}</div>
                <div className="truncate text-xs text-stone-400">{meta.hint}</div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={c.enabled}
                  onChange={(e) => update(c.channel, { enabled: e.target.checked })}
                  className="h-4 w-4 accent-orange-600"
                />
                启用
              </label>
            </div>

            {c.enabled && meta.modes.length > 1 && (
              <div className="mt-3">
                <label className="mb-1 block text-xs font-medium text-stone-500">接入方式</label>
                <select
                  value={c.mode}
                  onChange={(e) => update(c.channel, { mode: e.target.value as PaymentMode })}
                  className="w-full rounded-lg border border-stone-200 px-3 py-1.5 text-sm"
                >
                  {meta.modes.map((m) => (
                    <option key={m} value={m}>
                      {MODE_LABEL[m]}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-stone-400">{MODE_HINT[c.mode]}</p>
              </div>
            )}

            {c.enabled && c.mode === "qrcode" && (
              <div className="mt-3 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-500">收款码</label>
                  <ImageUploadField
                    value={c.qrUrl}
                    fallbackEmoji="📱"
                    previewClassName="h-16 w-16"
                    onChange={(url) => update(c.channel, { qrUrl: url })}
                  />
                  <p className="mt-1 text-xs text-stone-400">
                    在{meta.label}里保存的「收款码」截图上传即可，顾客扫码付到你的账户。
                  </p>
                </div>
                <input
                  value={c.accountName}
                  onChange={(e) => update(c.channel, { accountName: e.target.value })}
                  maxLength={40}
                  placeholder="收款方名称（选填），如：美味小馆"
                  className="w-full rounded-lg border border-stone-200 px-3 py-1.5 text-sm"
                />
              </div>
            )}

            {c.enabled && c.mode === "gateway" && (
              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                第三方网关需要商户号与 API 密钥。当前为演示环境：顾客会看到「前往支付」提示，
                店员在后台确认到账后订单才标记为已支付。真实接入时在
                <code className="mx-1 rounded bg-amber-100 px-1">src/app/api/orders/[id]/pay/route.ts</code>
                调用网关下单接口即可。
              </p>
            )}

            {c.enabled && (
              <input
                value={c.note}
                onChange={(e) => update(c.channel, { note: e.target.value })}
                maxLength={80}
                placeholder="给顾客的说明（选填），会显示在收银台"
                className="mt-3 w-full rounded-lg border border-stone-200 px-3 py-1.5 text-sm"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}