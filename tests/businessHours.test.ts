import { describe, expect, it } from "vitest";
import {
  contactHref,
  defaultShopTimeZone,
  formatNowIn,
  formatSchedule,
  isValidTimeZone,
  isWithinHours,
  localNow,
  parseHHmm,
  shopStatus,
} from "@/lib/businessHours";
import type { BusinessHours } from "@/db/schema";

const TZ = "Asia/Shanghai";
/** 构造门店本地时间（Asia/Shanghai = UTC+8） */
function at(localISO: string): Date {
  return new Date(`${localISO}+08:00`);
}

const everyday: BusinessHours = [{ days: [], open: "10:00", close: "21:00" }];
const weekday: BusinessHours = [{ days: [1, 2, 3, 4, 5], open: "09:00", close: "18:00" }];
const overnight: BusinessHours = [{ days: [], open: "18:00", close: "02:00" }];

describe("时间解析", () => {
  it("解析 HH:mm", () => {
    expect(parseHHmm("00:00")).toBe(0);
    expect(parseHHmm("10:30")).toBe(630);
    expect(parseHHmm("23:59")).toBe(1439);
    expect(parseHHmm("24:00")).toBeNull();
    expect(parseHHmm("10:60")).toBeNull();
    expect(parseHHmm("abc")).toBeNull();
  });

  it("按门店时区取星期与分钟", () => {
    // 2026-01-05 是周一
    const r = localNow(at("2026-01-05T12:34:00"), TZ);
    expect(r.day).toBe(1);
    expect(r.minutes).toBe(12 * 60 + 34);
  });

  it("跨时区换算正确（UTC 夜间对应上海次日）", () => {
    const utc = new Date("2026-01-04T17:00:00Z"); // 上海 01-05 01:00
    const r = localNow(utc, TZ);
    expect(r.day).toBe(1); // 周一
    expect(r.minutes).toBe(60);
  });
});

describe("营业时间判定", () => {
  it("每天 10:00-21:00", () => {
    expect(isWithinHours(everyday, at("2026-01-05T09:59:00"), TZ)).toBe(false);
    expect(isWithinHours(everyday, at("2026-01-05T10:00:00"), TZ)).toBe(true);
    expect(isWithinHours(everyday, at("2026-01-05T20:59:00"), TZ)).toBe(true);
    expect(isWithinHours(everyday, at("2026-01-05T21:00:00"), TZ)).toBe(false);
  });

  it("只在工作日营业", () => {
    // 2026-01-05 周一
    expect(isWithinHours(weekday, at("2026-01-05T12:00:00"), TZ)).toBe(true);
    // 2026-01-10 周六
    expect(isWithinHours(weekday, at("2026-01-10T12:00:00"), TZ)).toBe(false);
    // 2026-01-11 周日
    expect(isWithinHours(weekday, at("2026-01-11T12:00:00"), TZ)).toBe(false);
  });

  it("跨夜时段 18:00-02:00", () => {
    expect(isWithinHours(overnight, at("2026-01-05T17:59:00"), TZ)).toBe(false);
    expect(isWithinHours(overnight, at("2026-01-05T18:00:00"), TZ)).toBe(true);
    expect(isWithinHours(overnight, at("2026-01-05T23:30:00"), TZ)).toBe(true);
    expect(isWithinHours(overnight, at("2026-01-06T01:30:00"), TZ)).toBe(true);
    expect(isWithinHours(overnight, at("2026-01-06T02:00:00"), TZ)).toBe(false);
  });

  it("未配置营业时间视为全天营业", () => {
    expect(isWithinHours([], at("2026-01-05T03:00:00"), TZ)).toBe(true);
  });

  it("多时段任一命中即营业", () => {
    const lunch: BusinessHours = [
      { days: [], open: "11:00", close: "14:00" },
      { days: [], open: "17:00", close: "21:00" },
    ];
    expect(isWithinHours(lunch, at("2026-01-05T12:00:00"), TZ)).toBe(true);
    expect(isWithinHours(lunch, at("2026-01-05T15:00:00"), TZ)).toBe(false);
    expect(isWithinHours(lunch, at("2026-01-05T18:00:00"), TZ)).toBe(true);
  });
});

describe("营业状态", () => {
  it("营业时间内显示营业中", () => {
    const s = shopStatus({ businessHours: everyday }, at("2026-01-05T12:00:00"), TZ);
    expect(s.open).toBe(true);
    expect(s.label).toBe("营业中");
    expect(s.schedule).toContain("10:00–21:00");
  });

  it("营业时间外显示已打烊", () => {
    const s = shopStatus({ businessHours: everyday }, at("2026-01-05T22:00:00"), TZ);
    expect(s.open).toBe(false);
    expect(s.label).toBe("已打烊");
  });

  it("手动非营业优先于营业时间", () => {
    const s = shopStatus(
      { businessHours: everyday, manuallyClosed: true, closedNote: "今日团建" },
      at("2026-01-05T12:00:00"),
      TZ,
    );
    expect(s.open).toBe(false);
    expect(s.label).toBe("休息中");
    expect(s.detail).toBe("今日团建");
  });

  it("手动非营业但未填说明时给默认文案", () => {
    const s = shopStatus({ businessHours: everyday, manuallyClosed: true }, at("2026-01-05T12:00:00"), TZ);
    expect(s.detail).toContain("稍后再来");
  });
});

describe("门店时区", () => {
  it("优先使用 SHOP_TIMEZONE 环境变量", () => {
    const prev = process.env.SHOP_TIMEZONE;
    process.env.SHOP_TIMEZONE = "America/Sao_Paulo";
    try {
      expect(defaultShopTimeZone()).toBe("America/Sao_Paulo");
    } finally {
      if (prev === undefined) delete process.env.SHOP_TIMEZONE;
      else process.env.SHOP_TIMEZONE = prev;
    }
  });

  it("未配置时回落到本机时区而不是写死上海", () => {
    const prev = process.env.SHOP_TIMEZONE;
    delete process.env.SHOP_TIMEZONE;
    try {
      expect(defaultShopTimeZone()).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    } finally {
      if (prev !== undefined) process.env.SHOP_TIMEZONE = prev;
    }
  });

  it("默认时区下 17:00 属于 10:00-21:00 的营业时间", () => {
    // 以本机时区构造「今天 17:00」，验证不再被强行换算成北京时间
    const now = new Date();
    now.setHours(17, 0, 0, 0);
    const s = shopStatus({ businessHours: everyday }, now, defaultShopTimeZone());
    expect(s.open).toBe(true);
    expect(s.label).toBe("营业中");
  });

  it("后台设置的门店时区优先于环境变量", () => {
    const prev = process.env.SHOP_TIMEZONE;
    process.env.SHOP_TIMEZONE = "America/Sao_Paulo";
    try {
      expect(defaultShopTimeZone("Asia/Tokyo")).toBe("Asia/Tokyo");
      // 空串 / 非法值回落
      expect(defaultShopTimeZone("")).toBe("America/Sao_Paulo");
      expect(defaultShopTimeZone("Not/AZone")).toBe("America/Sao_Paulo");
    } finally {
      if (prev === undefined) delete process.env.SHOP_TIMEZONE;
      else process.env.SHOP_TIMEZONE = prev;
    }
  });

  it("shopStatus 不传显式时区时使用店铺自己的时区", () => {
    // 上海 12:00 = UTC 04:00；同一时刻在纽约是前一天 23:00
    const noonInShanghai = new Date("2026-01-05T04:00:00Z");
    const shanghai = shopStatus({ businessHours: everyday, timeZone: "Asia/Shanghai" }, noonInShanghai);
    const newYork = shopStatus({ businessHours: everyday, timeZone: "America/New_York" }, noonInShanghai);
    expect(shanghai.open).toBe(true); // 12:00 在 10:00-21:00 内
    expect(newYork.open).toBe(false); // 23:00 已打烊
  });

  it("时区影响「今日」的星期判断", () => {
    // 周一 23:00 UTC = 上海周二 07:00
    const t = new Date("2026-01-05T23:00:00Z");
    const inShanghai = localNow(t, "Asia/Shanghai");
    const inUtc = localNow(t, "UTC");
    expect(inUtc.day).toBe(1); // UTC 仍是周一
    expect(inShanghai.day).toBe(2); // 上海已是周二
  });
});

describe("时区校验", () => {
  it("识别合法的 IANA 时区", () => {
    expect(isValidTimeZone("Asia/Shanghai")).toBe(true);
    expect(isValidTimeZone("America/New_York")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
  });

  it("拒绝非法时区、超长输入与空值", () => {
    expect(isValidTimeZone("")).toBe(false);
    expect(isValidTimeZone("Not/AZone")).toBe(false);
    expect(isValidTimeZone("Asia/")).toBe(false);
    expect(isValidTimeZone("x".repeat(65))).toBe(false);
  });

  it("格式化指定时区的当前时间", () => {
    const t = new Date("2026-01-05T04:00:00Z"); // 上海 12:00
    expect(formatNowIn("Asia/Shanghai", t)).toContain("12:00");
    expect(formatNowIn("Not/AZone", t)).toBe("");
  });
});

describe("展示文案", () => {
  it("格式化为可读文本", () => {
    expect(formatSchedule([])).toBe("全天营业");
    expect(formatSchedule(everyday)).toBe("每天 10:00–21:00");
    expect(formatSchedule(weekday)).toBe("周一至周五 09:00–18:00");
    expect(formatSchedule([{ days: [3], open: "10:00", close: "20:00" }])).toBe("周三 10:00–20:00");
  });
});

describe("联系方式链接", () => {
  it("电话与 WhatsApp 生成可跳转链接", () => {
    expect(contactHref({ kind: "phone", label: "", value: "138-0013-8000", qrUrl: "" })).toBe("tel:13800138000");
    expect(contactHref({ kind: "whatsapp", label: "", value: "+86 138 0013 8000", qrUrl: "" })).toBe(
      "https://wa.me/8613800138000",
    );
    expect(contactHref({ kind: "email", label: "", value: "a@b.com", qrUrl: "" })).toBe("mailto:a@b.com");
  });

  it("微信只能扫码，不生成链接", () => {
    expect(contactHref({ kind: "wechat", label: "", value: "abc", qrUrl: "" })).toBeNull();
  });

  it("自定义项只在是 URL 时生成链接", () => {
    expect(contactHref({ kind: "custom", label: "", value: "https://x.com", qrUrl: "" })).toBe("https://x.com");
    expect(contactHref({ kind: "custom", label: "", value: "随便写", qrUrl: "" })).toBeNull();
  });

  it("空值不生成链接", () => {
    expect(contactHref({ kind: "phone", label: "", value: "  ", qrUrl: "" })).toBeNull();
  });
});