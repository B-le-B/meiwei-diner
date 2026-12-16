import { describe, expect, it } from "vitest";
import { elapsedMinutes, formatElapsed, isUrgent, orderUrgency, URGENCY_THRESHOLDS } from "@/lib/urgency";

const NOW = new Date("2026-01-01T12:00:00Z").getTime();
/** 构造 N 分钟前的下单时间 */
const ago = (mins: number, status = "preparing") => ({
  status,
  createdAt: new Date(NOW - mins * 60_000).toISOString(),
});

describe("等待时长", () => {
  it("按整分钟向下取整，未来时间按 0 计", () => {
    expect(elapsedMinutes(ago(3).createdAt, NOW)).toBe(3);
    expect(elapsedMinutes(new Date(NOW - 59_000).toISOString(), NOW)).toBe(0);
    expect(elapsedMinutes(new Date(NOW + 60_000).toISOString(), NOW)).toBe(0);
    expect(elapsedMinutes("not-a-date", NOW)).toBe(0);
  });

  it("超过一小时显示小时与分钟", () => {
    expect(formatElapsed(0)).toBe("0 分钟");
    expect(formatElapsed(59)).toBe("59 分钟");
    expect(formatElapsed(60)).toBe("1 小时");
    expect(formatElapsed(75)).toBe("1 小时 15 分");
  });
});

describe("紧急度分级", () => {
  it("阈值边界正确", () => {
    const t = URGENCY_THRESHOLDS;
    expect(orderUrgency(ago(t.warn - 1), NOW).level).toBe("normal");
    expect(orderUrgency(ago(t.warn), NOW).level).toBe("warn");
    expect(orderUrgency(ago(t.late - 1), NOW).level).toBe("warn");
    expect(orderUrgency(ago(t.late), NOW).level).toBe("late");
    expect(orderUrgency(ago(t.critical - 1), NOW).level).toBe("late");
    expect(orderUrgency(ago(t.critical), NOW).level).toBe("critical");
    expect(orderUrgency(ago(999), NOW).level).toBe("critical");
  });

  it("已完成 / 已取消的订单不再告警", () => {
    expect(orderUrgency(ago(120, "completed"), NOW).level).toBe("normal");
    expect(orderUrgency(ago(120, "cancelled"), NOW).level).toBe("normal");
    // 但时长本身仍然计算
    expect(orderUrgency(ago(120, "completed"), NOW).minutes).toBe(120);
  });

  it("进行中的各状态都会触发告警", () => {
    for (const status of ["pending", "preparing", "ready"]) {
      expect(orderUrgency(ago(45, status), NOW).level).toBe("critical");
    }
  });

  it("isUrgent 与等级一致", () => {
    expect(isUrgent(orderUrgency(ago(0), NOW))).toBe(false);
    expect(isUrgent(orderUrgency(ago(URGENCY_THRESHOLDS.warn), NOW))).toBe(true);
    expect(isUrgent(orderUrgency(ago(URGENCY_THRESHOLDS.critical), NOW))).toBe(true);
  });

  it("提示文案包含时长", () => {
    expect(orderUrgency(ago(35), NOW).hint).toContain("35 分钟");
    expect(orderUrgency(ago(35), NOW).hint).toContain("优先处理");
    expect(orderUrgency(ago(22), NOW).hint).toContain("超时");
  });
});