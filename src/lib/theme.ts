import type { CSSProperties } from "react";
import type { HeaderTheme } from "@/db/schema";

/**
 * 页头主题相关的纯函数：颜色校验、对比度计算、样式生成。
 * 与 React 无关，方便单测；顾客端与后台预览共用同一份逻辑，保证所见即所得。
 */

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isHexColor(v: string): boolean {
  return HEX.test(v.trim());
}

/** 把 #abc / #aabbcc 统一成 #aabbcc；非法返回 null */
export function normalizeHex(v: string): string | null {
  const s = v.trim();
  if (!isHexColor(s)) return null;
  if (s.length === 4) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  }
  return s.toLowerCase();
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const n = normalizeHex(hex) ?? "#000000";
  return {
    r: parseInt(n.slice(1, 3), 16),
    g: parseInt(n.slice(3, 5), 16),
    b: parseInt(n.slice(5, 7), 16),
  };
}

/** 相对亮度（WCAG 2.x 公式） */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** 两色对比度（1–21） */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export type ContrastLevel = "excellent" | "good" | "poor";

/** 按 WCAG 阈值分级：≥4.5 优秀，≥3 及格（大号粗体字可接受），<3 偏弱 */
export function contrastLevel(ratio: number): ContrastLevel {
  if (ratio >= 4.5) return "excellent";
  if (ratio >= 3) return "good";
  return "poor";
}

/** 深色背景选白字，浅色背景选黑字 */
export function suggestedTextColor(bg: string): string {
  return relativeLuminance(bg) > 0.45 ? "#1c1917" : "#ffffff";
}

/** 把 #rrggbb 转成 rgba() */
export function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha))})`;
}

export type HeaderStyle = {
  /** 外层背景样式 */
  background: CSSProperties;
  /** 文字颜色 */
  color: string;
  /** 次要文字 / 图标颜色 */
  mutedColor: string;
  /** 按钮等半透明底片的背景 */
  chipBg: string;
};

/**
 * 把主题配置转换成可直接用于 style 属性的对象。
 * mode=image 时在背景图之上叠一层遮罩，强度由 overlay 控制，保证文字始终可读。
 */
export function headerStyle(theme: HeaderTheme): HeaderStyle {
  const text = normalizeHex(theme.textColor) ?? "#ffffff";
  const from = normalizeHex(theme.colorFrom) ?? "#f97316";
  const to = normalizeHex(theme.colorTo) ?? "#ef4444";
  const muted = Math.min(1, Math.max(0.3, theme.textMuted ?? 0.9));

  let background: CSSProperties;
  if (theme.mode === "image" && theme.imageUrl) {
    const overlay = Math.min(0.9, Math.max(0, theme.overlay ?? 0.45));
    background = {
      backgroundImage: `linear-gradient(${rgba("#000000", overlay)}, ${rgba("#000000", overlay)}), url("${theme.imageUrl}")`,
      backgroundSize: "cover",
      backgroundPosition: "center",
    };
  } else if (theme.mode === "solid") {
    background = { backgroundColor: from };
  } else {
    background = { backgroundImage: `linear-gradient(135deg, ${from}, ${to})` };
  }

  return {
    background,
    color: text,
    mutedColor: rgba(text, muted),
    // 半透明底片跟随文字色，深色字就配浅色片，反之亦然
    chipBg: rgba(text, 0.18),
  };
}

/** 校验并规范化主题输入；非法字段回落到默认值而不是报错，避免一处失误导致整页不可用 */
export function sanitizeTheme(raw: unknown, fallback: HeaderTheme): HeaderTheme {
  const t = (raw ?? {}) as Record<string, unknown>;
  const mode = t.mode === "solid" || t.mode === "image" || t.mode === "gradient" ? t.mode : fallback.mode;
  const colorFrom = normalizeHex(String(t.colorFrom ?? "")) ?? fallback.colorFrom;
  const colorTo = normalizeHex(String(t.colorTo ?? "")) ?? fallback.colorTo;
  const textColor = normalizeHex(String(t.textColor ?? "")) ?? fallback.textColor;
  const imageUrl = String(t.imageUrl ?? "").trim().slice(0, 500);
  if (imageUrl && !/^(https?:\/\/|\/)/.test(imageUrl)) {
    throw new Error("背景图地址需以 http(s):// 或 / 开头");
  }
  const clamp = (v: unknown, lo: number, hi: number, d: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  return {
    mode,
    colorFrom,
    colorTo,
    imageUrl: mode === "image" ? imageUrl : imageUrl,
    textColor,
    textMuted: clamp(t.textMuted, 0.3, 1, fallback.textMuted),
    overlay: clamp(t.overlay, 0, 0.9, fallback.overlay),
  };
}