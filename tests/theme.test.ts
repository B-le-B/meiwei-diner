import { describe, expect, it } from "vitest";
import {
  contrastLevel,
  contrastRatio,
  headerStyle,
  normalizeHex,
  relativeLuminance,
  rgba,
  sanitizeTheme,
  suggestedTextColor,
} from "@/lib/theme";
import { DEFAULT_THEME, type HeaderTheme } from "@/db/schema";

const t = (patch: Partial<HeaderTheme>): HeaderTheme => ({ ...DEFAULT_THEME, ...patch });

describe("颜色解析", () => {
  it("规范化三位/六位十六进制", () => {
    expect(normalizeHex("#FFF")).toBe("#ffffff");
    expect(normalizeHex("#AbCdEf")).toBe("#abcdef");
    expect(normalizeHex("fff")).toBeNull();
    expect(normalizeHex("#gggggg")).toBeNull();
    expect(normalizeHex("red")).toBeNull();
  });

  it("转 rgba", () => {
    expect(rgba("#ff0000", 0.5)).toBe("rgba(255, 0, 0, 0.5)");
    expect(rgba("#ffffff", 2)).toBe("rgba(255, 255, 255, 1)");
  });
});

describe("对比度", () => {
  it("黑白对比度为 21", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
  });

  it("同色对比度为 1", () => {
    expect(contrastRatio("#f97316", "#f97316")).toBeCloseTo(1, 5);
  });

  it("与顺序无关", () => {
    expect(contrastRatio("#ffffff", "#1c1917")).toBeCloseTo(contrastRatio("#1c1917", "#ffffff"), 5);
  });

  it("分级阈值", () => {
    expect(contrastLevel(4.5)).toBe("excellent");
    expect(contrastLevel(4.4)).toBe("good");
    expect(contrastLevel(3)).toBe("good");
    expect(contrastLevel(2.9)).toBe("poor");
  });

  it("按亮度建议文字色", () => {
    expect(suggestedTextColor("#ffffff")).toBe("#1c1917");
    expect(suggestedTextColor("#1c1917")).toBe("#ffffff");
    expect(suggestedTextColor("#fef3c7")).toBe("#1c1917");
    expect(suggestedTextColor("#065f46")).toBe("#ffffff");
  });

  it("相对亮度单调", () => {
    expect(relativeLuminance("#000000")).toBeCloseTo(0, 3);
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 3);
    expect(relativeLuminance("#808080")).toBeGreaterThan(0);
    expect(relativeLuminance("#808080")).toBeLessThan(1);
  });
});

describe("样式生成", () => {
  it("纯色模式只用背景色", () => {
    const s = headerStyle(t({ mode: "solid", colorFrom: "#065f46" }));
    expect(s.background).toEqual({ backgroundColor: "#065f46" });
  });

  it("渐变模式生成 linear-gradient", () => {
    const s = headerStyle(t({ mode: "gradient", colorFrom: "#f97316", colorTo: "#ef4444" }));
    expect(String(s.background.backgroundImage)).toContain("linear-gradient");
    expect(String(s.background.backgroundImage)).toContain("#f97316");
    expect(String(s.background.backgroundImage)).toContain("#ef4444");
  });

  it("图片模式叠加遮罩", () => {
    const s = headerStyle(t({ mode: "image", imageUrl: "/uploads/x.png", overlay: 0.5 }));
    const bg = String(s.background.backgroundImage);
    expect(bg).toContain("rgba(0, 0, 0, 0.5)");
    expect(bg).toContain("/uploads/x.png");
    expect(s.background.backgroundSize).toBe("cover");
  });

  it("图片模式但没上传图片时回落到渐变", () => {
    const s = headerStyle(t({ mode: "image", imageUrl: "" }));
    expect(String(s.background.backgroundImage)).toContain("linear-gradient");
  });

  it("深色文字配浅色底片，浅色文字配深色底片", () => {
    const dark = headerStyle(t({ textColor: "#1c1917" }));
    const light = headerStyle(t({ textColor: "#ffffff" }));
    expect(dark.chipBg).toContain("28, 25, 23");
    expect(light.chipBg).toContain("255, 255, 255");
    expect(dark.color).not.toBe(light.color);
  });

  it("次要文字颜色跟随透明度", () => {
    const s = headerStyle(t({ textColor: "#ffffff", textMuted: 0.5 }));
    expect(s.mutedColor).toBe("rgba(255, 255, 255, 0.5)");
  });
});

describe("主题校验", () => {
  it("非法颜色回落到默认值", () => {
    const r = sanitizeTheme({ colorFrom: "not-a-color", textColor: "#zzz" }, DEFAULT_THEME);
    expect(r.colorFrom).toBe(DEFAULT_THEME.colorFrom);
    expect(r.textColor).toBe(DEFAULT_THEME.textColor);
  });

  it("合法颜色保留并规范化", () => {
    const r = sanitizeTheme({ colorFrom: "#ABC", textColor: "#000000" }, DEFAULT_THEME);
    expect(r.colorFrom).toBe("#aabbcc");
    expect(r.textColor).toBe("#000000");
  });

  it("非法模式回落到默认", () => {
    expect(sanitizeTheme({ mode: "rainbow" }, DEFAULT_THEME).mode).toBe(DEFAULT_THEME.mode);
  });

  it("数值字段被钳制在合理区间", () => {
    const r = sanitizeTheme({ textMuted: 5, overlay: -3 }, DEFAULT_THEME);
    expect(r.textMuted).toBe(1);
    expect(r.overlay).toBe(0);
  });

  it("背景图地址必须是合法 URL", () => {
    expect(() => sanitizeTheme({ imageUrl: "javascript:alert(1)" }, DEFAULT_THEME)).toThrow(/背景图地址/);
    expect(sanitizeTheme({ imageUrl: "/uploads/a.png" }, DEFAULT_THEME).imageUrl).toBe("/uploads/a.png");
  });

  it("空对象返回默认主题", () => {
    expect(sanitizeTheme({}, DEFAULT_THEME)).toEqual(DEFAULT_THEME);
    expect(sanitizeTheme(null, DEFAULT_THEME)).toEqual(DEFAULT_THEME);
  });
});