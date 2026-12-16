export const ORDER_TYPES: Record<string, string> = {
  dine_in: "堂食",
  pickup: "自取",
  takeout: "外卖",
};

export const STATUS_LABEL: Record<string, string> = {
  pending: "待接单",
  preparing: "制作中",
  ready: "可取餐/上菜",
  completed: "已完成",
  cancelled: "已取消",
};

export const STATUS_FLOW = ["pending", "preparing", "ready", "completed"];

export { CHANNEL_META as PAYMENT_CHANNELS } from "./paymentMeta";
export { channelLabel } from "./paymentMeta";

/** 支付渠道展示名（渠道清单在 lib/paymentMeta.ts，这里是便捷映射） */
export const PAYMENT_METHODS: Record<string, string> = {
  cash: "到店付款",
  wechat: "微信支付",
  alipay: "支付宝",
  card: "银行卡",
  applepay: "Apple Pay",
  googlepay: "Google Pay",
  // 兼容旧数据（迁移前创建的订单）
  online: "在线支付",
};

export const PAYMENT_STATUS: Record<string, string> = {
  unpaid: "未支付",
  paid: "已支付",
  refunded: "已退款",
};

export function yuan(cents: number): string {
  return "¥" + (cents / 100).toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
}

export function timeAgo(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return "刚刚";
  if (m < 60) return `${m} 分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小时前`;
  return new Date(iso).toLocaleDateString("zh-CN");
}
