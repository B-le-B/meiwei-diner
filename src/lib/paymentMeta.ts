import type { PaymentChannel, PaymentMode } from "@/db/schema";

/**
 * 支付渠道的展示信息（客户端也用，因此只 `import type`，不引入 schema 运行时）。
 * 渠道的存储结构 / 默认值在 schema.ts；这里是唯一的展示与语义真源。
 */
export type ChannelMeta = {
  label: string;
  /** 列表与按钮上的图标 */
  icon: string;
  /** 简短说明，展示在收银台 */
  hint: string;
  /** 是否属于线上支付（下单后需要先付款）；false = 到店付款 */
  online: boolean;
  /** 该渠道支持的接入方式 */
  modes: PaymentMode[];
  /** 品牌色，用于按钮高亮 */
  color: string;
};

export const CHANNEL_META: Record<PaymentChannel, ChannelMeta> = {
  cash: {
    label: "到店付款",
    icon: "💵",
    hint: "用餐后 / 取餐时在前台结账",
    online: false,
    modes: ["manual"],
    color: "#57534e",
  },
  wechat: {
    label: "微信支付",
    icon: "💚",
    hint: "使用微信扫码或跳转微信完成支付",
    online: true,
    modes: ["simulated", "qrcode", "gateway"],
    color: "#07c160",
  },
  alipay: {
    label: "支付宝",
    icon: "💙",
    hint: "使用支付宝扫码或跳转支付宝完成支付",
    online: true,
    modes: ["simulated", "qrcode", "gateway"],
    color: "#1677ff",
  },
  card: {
    label: "银行卡",
    icon: "💳",
    hint: "通过收银台刷卡或线上银行卡支付",
    online: true,
    modes: ["simulated", "qrcode", "gateway"],
    color: "#475569",
  },
  applepay: {
    label: "Apple Pay",
    icon: "🍎",
    hint: "在支持 Apple Pay 的设备上快速支付",
    online: true,
    modes: ["simulated", "gateway"],
    color: "#111827",
  },
  googlepay: {
    label: "Google Pay",
    icon: "🅶",
    hint: "在支持 Google Pay 的设备上快速支付",
    online: true,
    modes: ["simulated", "gateway"],
    color: "#4285f4",
  },
};

export const ALL_CHANNELS = Object.keys(CHANNEL_META) as PaymentChannel[];

export function isPaymentChannel(v: unknown): v is PaymentChannel {
  return typeof v === "string" && (ALL_CHANNELS as string[]).includes(v);
}

export function isPaymentMode(v: unknown): v is PaymentMode {
  return v === "manual" || v === "simulated" || v === "qrcode" || v === "gateway";
}

export const MODE_LABEL: Record<PaymentMode, string> = {
  manual: "到店收款",
  simulated: "模拟支付",
  qrcode: "收款码",
  gateway: "第三方网关",
};

export const MODE_HINT: Record<PaymentMode, string> = {
  manual: "顾客到店后由店员确认收款",
  simulated: "演示用：顾客点一下即支付成功，不产生真实扣款",
  qrcode: "展示你的收款码，顾客扫码付款后点「我已支付」，店员确认到账",
  gateway: "跳转支付宝 / 微信 / Stripe 等第三方收银台（需配置商户凭据）",
};

/** 该渠道是否属于线上支付 */
export function isOnlineChannel(channel: PaymentChannel): boolean {
  return CHANNEL_META[channel]?.online ?? false;
}

/** 渠道展示名（未知渠道回落到原值，避免旧数据渲染成空白） */
export function channelLabel(channel: string): string {
  return isPaymentChannel(channel) ? CHANNEL_META[channel].label : channel;
}