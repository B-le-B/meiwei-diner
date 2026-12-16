import {
  DEFAULT_PAYMENT_CONFIG,
  type PaymentChannel,
  type PaymentChannelConfig,
  type PaymentConfig,
  type PaymentMode,
} from "@/db/schema";
import { CHANNEL_META, isPaymentChannel, isPaymentMode } from "./paymentMeta";

export { CHANNEL_META, isPaymentChannel, isPaymentMode } from "./paymentMeta";
export type { ChannelMeta } from "./paymentMeta";

/** 该模式下顾客下单后是否需要先付款 */
export function isOnlineChannel(channel: PaymentChannel): boolean {
  return CHANNEL_META[channel]?.online ?? false;
}

/** 渠道当前是否可用于线上付款（启用 + 线上渠道） */
export function isPayable(cfg: PaymentChannelConfig): boolean {
  return cfg.enabled && isOnlineChannel(cfg.channel);
}

/**
 * 校验并补全支付配置。
 * 非法渠道被丢弃、非法模式回落到该渠道支持的第一种，保证存进库里的数据永远可渲染。
 */
export function sanitizePaymentConfig(raw: unknown, fallback = DEFAULT_PAYMENT_CONFIG): PaymentConfig {
  const list = (raw as { channels?: unknown } | null)?.channels;
  if (!Array.isArray(list)) return cloneConfig(fallback);

  const byChannel = new Map<PaymentChannel, PaymentChannelConfig>();
  for (const item of list) {
    const c = item as Partial<PaymentChannelConfig> | null;
    if (!c || !isPaymentChannel(c.channel)) continue;
    const meta = CHANNEL_META[c.channel];
    const mode: PaymentMode = isPaymentMode(c.mode) && meta.modes.includes(c.mode) ? c.mode : meta.modes[0];
    const qrUrl = String(c.qrUrl ?? "").trim().slice(0, 500);
    if (qrUrl && !/^(https?:\/\/|\/)/.test(qrUrl)) {
      throw new Error("收款码地址需以 http(s):// 或 / 开头");
    }
    byChannel.set(c.channel, {
      channel: c.channel,
      enabled: Boolean(c.enabled),
      mode,
      qrUrl,
      accountName: String(c.accountName ?? "").trim().slice(0, 40),
      note: String(c.note ?? "").trim().slice(0, 80),
    });
  }

  // 缺失的渠道用默认值补齐；未知渠道已在上方丢弃
  const channels = (Object.keys(CHANNEL_META) as PaymentChannel[]).map(
    (ch) =>
      byChannel.get(ch) ??
      fallback.channels.find((x) => x.channel === ch) ?? {
        channel: ch,
        enabled: false,
        mode: "manual" as PaymentMode,
        qrUrl: "",
        accountName: "",
        note: "",
      },
  );

  // 至少保留一种可用支付方式，否则顾客无法下单
  if (!channels.some((c) => c.enabled)) channels[0] = { ...channels[0], enabled: true };
  return { channels };
}

function cloneConfig(c: PaymentConfig): PaymentConfig {
  return { channels: c.channels.map((x) => ({ ...x })) };
}

/** 收银台可选的支付方式（已启用） */
export function payableChannels(config: PaymentConfig | null | undefined): PaymentChannelConfig[] {
  return (config ?? DEFAULT_PAYMENT_CONFIG).channels.filter((c) => c.enabled);
}

/** 按渠道取配置，缺失时回落到默认值 */
export function channelConfig(config: PaymentConfig | null | undefined, channel: PaymentChannel): PaymentChannelConfig {
  return (
    (config ?? DEFAULT_PAYMENT_CONFIG).channels.find((c) => c.channel === channel) ??
    DEFAULT_PAYMENT_CONFIG.channels.find((c) => c.channel === channel) ?? {
      channel,
      enabled: false,
      mode: "manual",
      qrUrl: "",
      accountName: "",
      note: "",
    }
  );
}

/**
 * 顾客端看到的支付方式。
 * 不含商户凭据，只暴露本来就要展示给顾客的字段。
 */
export type PublicChannel = {
  channel: PaymentChannel;
  label: string;
  icon: string;
  hint: string;
  online: boolean;
  mode: PaymentMode;
  qrUrl: string;
  accountName: string;
  note: string;
  color: string;
};

export function publicChannels(config: PaymentConfig | null | undefined): PublicChannel[] {
  return payableChannels(config)
    .map((c) => {
      const meta = CHANNEL_META[c.channel];
      if (!meta) return null;
      return {
        channel: c.channel,
        label: meta.label,
        icon: meta.icon,
        hint: c.note || meta.hint,
        online: meta.online,
        mode: c.mode,
        // 收款码只在收款码模式下展示
        qrUrl: c.mode === "qrcode" ? c.qrUrl : "",
        accountName: c.accountName,
        note: c.note,
        color: meta.color,
      };
    })
    .filter((x): x is PublicChannel => x !== null);
}

/** 模拟网关单号：真实接入时由第三方返回 */
export function mockTransactionId(prefix = "mock"): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/** 校验订单渠道是否允许当前支付动作 */
export function paymentActionAllowed(mode: PaymentMode): { simulated: boolean; needsConfirm: boolean } {
  return {
    simulated: mode === "simulated",
    // 收款码 / 网关支付完成后，都需要店员确认到账才能算已收款
    needsConfirm: mode === "qrcode" || mode === "gateway",
  };
}