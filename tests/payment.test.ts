import { describe, expect, it } from "vitest";
import {
  channelConfig,
  isOnlineChannel,
  isPayable,
  mockTransactionId,
  payableChannels,
  paymentActionAllowed,
  publicChannels,
  sanitizePaymentConfig,
} from "@/lib/payment";
import { CHANNEL_META, isPaymentChannel, channelLabel } from "@/lib/paymentMeta";
import { DEFAULT_PAYMENT_CONFIG, type PaymentConfig } from "@/db/schema";

const withChannel = (channel: string, patch: Record<string, unknown>): PaymentConfig => ({
  channels: DEFAULT_PAYMENT_CONFIG.channels.map((c) => (c.channel === channel ? { ...c, ...patch } : c)),
});

describe("渠道元数据", () => {
  it("识别合法与非法渠道", () => {
    expect(isPaymentChannel("wechat")).toBe(true);
    expect(isPaymentChannel("alipay")).toBe(true);
    expect(isPaymentChannel("bitcoin")).toBe(false);
    expect(isPaymentChannel(null)).toBe(false);
  });

  it("到店付款不算线上渠道", () => {
    expect(isOnlineChannel("cash")).toBe(false);
    expect(isOnlineChannel("wechat")).toBe(true);
    expect(isOnlineChannel("applepay")).toBe(true);
  });

  it("未知渠道回落为原值", () => {
    expect(channelLabel("wechat")).toBe("微信支付");
    expect(channelLabel("legacy_online")).toBe("legacy_online");
  });

  it("每个渠道都声明了支持的模式", () => {
    for (const [key, meta] of Object.entries(CHANNEL_META)) {
      expect(meta.modes.length).toBeGreaterThan(0);
      expect(meta.label.length).toBeGreaterThan(0);
      expect(key).toBeTruthy();
    }
  });
});

describe("支付配置校验", () => {
  it("非法渠道被丢弃，已知渠道补齐", () => {
    const cfg = sanitizePaymentConfig({
      channels: [
        { channel: "wechat", enabled: true, mode: "simulated" },
        { channel: "bitcoin", enabled: true, mode: "simulated" },
      ],
    });
    expect(cfg.channels.some((c) => (c.channel as string) === "bitcoin")).toBe(false);
    expect(cfg.channels).toHaveLength(Object.keys(CHANNEL_META).length);
    expect(cfg.channels.find((c) => c.channel === "wechat")?.enabled).toBe(true);
  });

  it("渠道不支持的模式回落到第一种", () => {
    // Apple Pay 不支持收款码模式
    const cfg = sanitizePaymentConfig({ channels: [{ channel: "applepay", enabled: true, mode: "qrcode" }] });
    expect(cfg.channels.find((c) => c.channel === "applepay")?.mode).toBe("simulated");
  });

  it("全部禁用时强制保留一种可用方式", () => {
    const cfg = sanitizePaymentConfig({
      channels: DEFAULT_PAYMENT_CONFIG.channels.map((c) => ({ ...c, enabled: false })),
    });
    expect(cfg.channels.filter((c) => c.enabled)).toHaveLength(1);
  });

  it("收款码地址必须是合法 URL", () => {
    expect(() =>
      sanitizePaymentConfig({ channels: [{ channel: "wechat", enabled: true, mode: "qrcode", qrUrl: "javascript:alert(1)" }] }),
    ).toThrow(/收款码/);
    const ok = sanitizePaymentConfig({
      channels: [{ channel: "wechat", enabled: true, mode: "qrcode", qrUrl: "/uploads/wx.png" }],
    });
    expect(ok.channels.find((c) => c.channel === "wechat")?.qrUrl).toBe("/uploads/wx.png");
  });

  it("非数组输入回落默认配置", () => {
    expect(sanitizePaymentConfig(null).channels).toHaveLength(Object.keys(CHANNEL_META).length);
    expect(sanitizePaymentConfig({}).channels[0].channel).toBe("cash");
  });

  it("超长字段被截断", () => {
    const cfg = sanitizePaymentConfig({
      channels: [{ channel: "alipay", enabled: true, accountName: "x".repeat(100), note: "y".repeat(200) }],
    });
    const alipay = cfg.channels.find((c) => c.channel === "alipay")!;
    expect(alipay.accountName).toHaveLength(40);
    expect(alipay.note).toHaveLength(80);
  });
});

describe("收银台渠道过滤", () => {
  it("只返回启用的渠道", () => {
    const custom: PaymentConfig = {
      channels: DEFAULT_PAYMENT_CONFIG.channels.map((c) => ({ ...c, enabled: c.channel === "alipay" })),
    };
    const list = payableChannels(custom);
    expect(list).toHaveLength(1);
    expect(list[0].channel).toBe("alipay");
  });

  it("公开渠道只暴露顾客可见字段，且收款码仅在收款码模式下下发", () => {
    const cfg = sanitizePaymentConfig({
      channels: [
        { channel: "wechat", enabled: true, mode: "qrcode", qrUrl: "/uploads/wx.png", accountName: "美味小馆" },
        { channel: "alipay", enabled: true, mode: "simulated", qrUrl: "/uploads/ali.png" },
      ],
    });
    const list = publicChannels(cfg);
    const wechat = list.find((c) => c.channel === "wechat")!;
    const alipay = list.find((c) => c.channel === "alipay")!;
    expect(wechat.qrUrl).toBe("/uploads/wx.png");
    expect(wechat.accountName).toBe("美味小馆");
    // 模拟模式不展示收款码
    expect(alipay.qrUrl).toBe("");
    expect(wechat.online).toBe(true);
    // 公开结构里不包含任何商户凭据字段
    expect(Object.keys(wechat).sort()).toEqual(
      ["accountName", "channel", "color", "hint", "icon", "label", "mode", "note", "online", "qrUrl"].sort(),
    );
  });

  it("到店付款保持 manual 模式", () => {
    const cash = publicChannels(DEFAULT_PAYMENT_CONFIG).find((c) => c.channel === "cash")!;
    expect(cash.online).toBe(false);
    expect(cash.mode).toBe("manual");
  });
});

describe("渠道配置读取", () => {
  it("缺失配置时回落到默认值", () => {
    expect(channelConfig(null, "wechat").channel).toBe("wechat");
    expect(channelConfig(undefined, "googlepay").mode).toBe("gateway");
  });

  it("isPayable 要求启用且为线上渠道", () => {
    const cash = channelConfig(DEFAULT_PAYMENT_CONFIG, "cash");
    const wechat = channelConfig(DEFAULT_PAYMENT_CONFIG, "wechat");
    expect(isPayable(cash)).toBe(false);
    expect(isPayable(wechat)).toBe(true);
    expect(isPayable(withChannel("wechat", { enabled: false }).channels[1])).toBe(false);
  });

  it("不同模式对应的支付动作不同", () => {
    expect(paymentActionAllowed("simulated")).toEqual({ simulated: true, needsConfirm: false });
    expect(paymentActionAllowed("qrcode")).toEqual({ simulated: false, needsConfirm: true });
    expect(paymentActionAllowed("gateway")).toEqual({ simulated: false, needsConfirm: true });
  });
});

describe("模拟单号", () => {
  it("带前缀且每次不同", () => {
    const a = mockTransactionId("mock_wechat");
    const b = mockTransactionId("mock_wechat");
    expect(a.startsWith("mock_wechat_")).toBe(true);
    expect(a).not.toBe(b);
  });
});