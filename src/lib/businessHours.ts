import type { BusinessHours, BusinessHoursSegment, ShopContact } from "@/db/schema";

/**
 * 营业状态判定。
 *
 * 规则（优先级从高到低）：
 * 1. 后台手动设为「非营业」→ 非营业（临时休息 / 打烊）
 * 2. 未配置营业时间 → 视为全天营业
 * 3. 当前时间落在任一时段内 → 营业中，否则已打烊
 *
 * 所有时间以门店本地时区计算，避免服务器时区与门店所在地不同导致误判。
 * 时区取 SHOP_TIMEZONE 环境变量；未设置时用运行机器的本机时区。
 */
export type ShopStatus = {
  open: boolean;
  /** 展示用状态文案 */
  label: string;
  /** 补充说明，如「今日 10:00–21:00」「已打烊 · 明日 10:00 开门」 */
  detail: string;
  /** 营业时段的展示文本，如「每天 10:00–21:00」 */
  schedule: string;
};

const DAY_LABEL = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/** 把 "HH:mm" 解析成分钟数；非法返回 null */
export function parseHHmm(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/**
 * 门店时区。
 *
 * 优先级：后台「店铺设置」里选的时区 > 环境变量 SHOP_TIMEZONE > 运行环境本机时区。
 * 日常调整在后台改即可，不必登录服务器改环境变量。
 * 环境变量只在后台还没设置时作为部署默认值（例如容器内固定是 UTC）。
 */
export function defaultShopTimeZone(shopTimeZone?: string | null): string {
  const fromShop = (shopTimeZone ?? "").trim();
  if (fromShop && isValidTimeZone(fromShop)) return fromShop;

  const fromEnv = typeof process === "undefined" ? "" : (process.env?.SHOP_TIMEZONE ?? "").trim();
  if (fromEnv) return fromEnv;

  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Shanghai";
  } catch {
    return "Asia/Shanghai";
  }
}

/** 校验是否是运行时认识的 IANA 时区名 */
export function isValidTimeZone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** 把任意时区名格式化成可读的当前时间，用于后台预览 */
export function formatNowIn(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      timeZone,
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      weekday: "short",
    }).format(now);
  } catch {
    return "";
  }
}

/** 取门店本地时间的「现在是周几的第几分钟」 */
export function localNow(now: Date, timeZone = defaultShopTimeZone()): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const day = weekdayMap[get("weekday")] ?? now.getDay();
  // Intl 在 24 点边界可能给出 "24"
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  return { day, minutes: hour * 60 + minute };
}

/** 该时段是否适用于某天（days 为空表示每天） */
export function segmentAppliesTo(seg: BusinessHoursSegment, day: number): boolean {
  return seg.days.length === 0 || seg.days.includes(day as 0);
}

/** 判断某一时刻是否落在时段内（支持跨夜） */
export function isWithinSegment(seg: BusinessHoursSegment, minutes: number): boolean {
  const open = parseHHmm(seg.open);
  const close = parseHHmm(seg.close);
  if (open === null || close === null) return false;
  if (open === close) return false; // 零长度时段视为未配置
  if (open < close) return minutes >= open && minutes < close;
  // 跨夜：如 18:00–02:00
  return minutes >= open || minutes < close;
}

/** 当前是否处于营业时间（不考虑手动开关） */
export function isWithinHours(hours: BusinessHours, now: Date, timeZone = defaultShopTimeZone()): boolean {
  if (!hours || hours.length === 0) return true;
  const { day, minutes } = localNow(now, timeZone);
  const prevDay = (day + 6) % 7;

  for (const seg of hours) {
    if (parseHHmm(seg.open) === null || parseHHmm(seg.close) === null) continue;
    const open = parseHHmm(seg.open)!;
    const close = parseHHmm(seg.close)!;
    if (segmentAppliesTo(seg, day) && isWithinSegment(seg, minutes)) return true;
    // 跨夜时段：今天的开门延续到明天凌晨，需要检查「昨天这个时段」是否覆盖现在
    if (open > close && segmentAppliesTo(seg, prevDay) && minutes < close) return true;
  }
  return false;
}

/** 营业时间的可读文本，如「每天 10:00–21:00」「周一至周五 09:00–18:00」 */
export function formatSchedule(hours: BusinessHours): string {
  if (!hours || hours.length === 0) return "全天营业";
  return hours
    .filter((s) => parseHHmm(s.open) !== null && parseHHmm(s.close) !== null)
    .map((s) => {
      const days =
        s.days.length === 0
          ? "每天"
          : s.days.length === 7
            ? "每天"
            : s.days.length === 1
              ? DAY_LABEL[s.days[0]]
              : `${DAY_LABEL[Math.min(...s.days)]}至${DAY_LABEL[Math.max(...s.days)]}`;
      return `${days} ${s.open}–${s.close}`;
    })
    .join("，");
}

/**
 * 计算店铺当前状态。
 * 时区默认取店铺自己的设置（shop.timeZone），未设置时回落到环境变量 / 本机时区。
 */
export function shopStatus(
  shop: {
    businessHours?: BusinessHours;
    manuallyClosed?: boolean;
    closedNote?: string;
    timeZone?: string;
  },
  now = new Date(),
  timeZone = defaultShopTimeZone(shop.timeZone),
): ShopStatus {
  const hours = shop.businessHours ?? [];
  const schedule = formatSchedule(hours);

  if (shop.manuallyClosed) {
    return {
      open: false,
      label: "休息中",
      detail: shop.closedNote?.trim() || "门店暂时休息，稍后再来",
      schedule,
    };
  }

  const { day } = localNow(now, timeZone);
  const todaySegs = hours.filter((s) => segmentAppliesTo(s, day) && parseHHmm(s.open) !== null);
  const todayText = todaySegs.length
    ? `今日 ${todaySegs.map((s) => `${s.open}–${s.close}`).join("，")}`
    : "今日不营业";

  if (isWithinHours(hours, now, timeZone)) {
    return { open: true, label: "营业中", detail: todayText, schedule };
  }
  return { open: false, label: "已打烊", detail: todayText, schedule };
}

/** 联系方式类型对应的图标与默认标签 */
export const CONTACT_META: Record<ShopContact["kind"], { icon: string; label: string; placeholder: string }> = {
  phone: { icon: "📞", label: "电话", placeholder: "13800138000" },
  wechat: { icon: "💬", label: "微信", placeholder: "微信号或手机号" },
  whatsapp: { icon: "🟢", label: "WhatsApp", placeholder: "+86 138 0013 8000" },
  email: { icon: "✉️", label: "邮箱", placeholder: "hello@example.com" },
  line: { icon: "🟩", label: "LINE", placeholder: "LINE ID" },
  custom: { icon: "🔗", label: "其他", placeholder: "账号或链接" },
};

/** 联系方式点击后的跳转地址（无二维码时使用） */
export function contactHref(c: ShopContact): string | null {
  const v = c.value.trim();
  if (!v) return null;
  switch (c.kind) {
    case "phone":
      return `tel:${v.replace(/[^\d+]/g, "")}`;
    case "whatsapp":
      return `https://wa.me/${v.replace(/[^\d]/g, "")}`;
    case "email":
      return `mailto:${v}`;
    case "custom":
      return /^https?:\/\//.test(v) ? v : null;
    default:
      return null; // 微信 / LINE 只能扫码
  }
}