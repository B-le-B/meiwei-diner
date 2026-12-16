/**
 * 订单紧迫度：订单看板与后厨看板共用同一套阈值，避免两处判定不一致。
 *
 * 计时基准是下单时间 createdAt（不是接单时间），因为顾客等的是"我点的菜多久没上"。
 * 阈值按中式快餐门店的常见节奏设定，可按需调整这里一处即可。
 */
export type UrgencyLevel = "normal" | "warn" | "late" | "critical";

export type Urgency = {
  level: UrgencyLevel;
  /** 已经过去的整分钟数 */
  minutes: number;
  /** 展示用的时长文本，如 "18 分钟" / "1 小时 5 分" */
  label: string;
  /** 一句话说明，用于 title 或角标 */
  hint: string;
};

export const URGENCY_THRESHOLDS = {
  /** 提醒：等待偏久 */
  warn: 10,
  /** 超时：需要优先处理 */
  late: 20,
  /** 严重：已影响顾客体验 */
  critical: 30,
} as const;

export function elapsedMinutes(createdAt: string | Date, now = Date.now()): number {
  const t = typeof createdAt === "string" ? new Date(createdAt).getTime() : createdAt.getTime();
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.floor((now - t) / 60000));
}

export function formatElapsed(minutes: number): string {
  if (minutes < 60) return `${minutes} 分钟`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

/**
 * 计算紧迫度。
 * 已完成 / 已取消的订单不再触发告警，避免历史订单一直标红。
 */
export function orderUrgency(order: { status: string; createdAt: string }, now = Date.now()): Urgency {
  const minutes = elapsedMinutes(order.createdAt, now);
  const finished = order.status === "completed" || order.status === "cancelled";

  let level: UrgencyLevel = "normal";
  if (!finished) {
    if (minutes >= URGENCY_THRESHOLDS.critical) level = "critical";
    else if (minutes >= URGENCY_THRESHOLDS.late) level = "late";
    else if (minutes >= URGENCY_THRESHOLDS.warn) level = "warn";
  }

  const hint =
    level === "critical"
      ? `已等待 ${formatElapsed(minutes)}，务必优先处理`
      : level === "late"
        ? `已等待 ${formatElapsed(minutes)}，已超时`
        : level === "warn"
          ? `已等待 ${formatElapsed(minutes)}`
          : `已等待 ${formatElapsed(minutes)}`;

  return { level, minutes, label: formatElapsed(minutes), hint };
}

/** 是否需要在界面上突出显示（订单看板用它决定是否加角标 / 描边） */
export function isUrgent(u: Urgency): boolean {
  return u.level === "warn" || u.level === "late" || u.level === "critical";
}

/** 各等级在设计上的配色，避免两个组件各写一套 */
export const URGENCY_STYLE: Record<
  UrgencyLevel,
  {
    /** 浅色背景（订单看板，白底卡片） */
    lightText: string;
    lightBg: string;
    lightRing: string;
    /** 深色背景（后厨看板） */
    darkText: string;
    darkCard: string;
    label: string;
  }
> = {
  normal: {
    lightText: "text-stone-500",
    lightBg: "bg-stone-100",
    lightRing: "",
    darkText: "text-stone-300",
    darkCard: "bg-stone-800",
    label: "正常",
  },
  warn: {
    lightText: "text-amber-700",
    lightBg: "bg-amber-100",
    lightRing: "ring-1 ring-amber-300",
    darkText: "text-amber-300",
    darkCard: "bg-amber-900/40 ring-2 ring-amber-500",
    label: "偏久",
  },
  late: {
    lightText: "text-orange-800",
    lightBg: "bg-orange-100",
    lightRing: "ring-1 ring-orange-400",
    darkText: "text-orange-300",
    darkCard: "bg-orange-900/50 ring-2 ring-orange-500",
    label: "超时",
  },
  critical: {
    lightText: "text-red-700",
    lightBg: "bg-red-100",
    lightRing: "ring-2 ring-red-500",
    darkText: "text-red-300",
    darkCard: "bg-red-900/60 ring-2 ring-red-500",
    label: "严重超时",
  },
};