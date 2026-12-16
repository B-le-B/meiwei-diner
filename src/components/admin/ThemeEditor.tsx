"use client";

import ImageUploadField from "./ImageUploadField";
import { contrastLevel, contrastRatio, headerStyle, suggestedTextColor } from "@/lib/theme";
import type { HeaderTheme } from "@/db/schema";

const PRESETS: { name: string; theme: HeaderTheme }[] = [
  { name: "橙色（默认）", theme: { mode: "gradient", colorFrom: "#f97316", colorTo: "#ef4444", imageUrl: "", textColor: "#ffffff", textMuted: 0.9, overlay: 0.45 } },
  { name: "墨绿", theme: { mode: "gradient", colorFrom: "#065f46", colorTo: "#0d9488", imageUrl: "", textColor: "#ffffff", textMuted: 0.85, overlay: 0.45 } },
  { name: "深蓝", theme: { mode: "gradient", colorFrom: "#1e3a8a", colorTo: "#3b82f6", imageUrl: "", textColor: "#ffffff", textMuted: 0.85, overlay: 0.45 } },
  { name: "纯黑", theme: { mode: "solid", colorFrom: "#1c1917", colorTo: "#1c1917", imageUrl: "", textColor: "#ffffff", textMuted: 0.8, overlay: 0.45 } },
  { name: "奶油（深字）", theme: { mode: "solid", colorFrom: "#fef3c7", colorTo: "#fef3c7", imageUrl: "", textColor: "#1c1917", textMuted: 0.8, overlay: 0.45 } },
  { name: "浅灰（深字）", theme: { mode: "solid", colorFrom: "#f5f5f4", colorTo: "#f5f5f4", imageUrl: "", textColor: "#1c1917", textMuted: 0.8, overlay: 0.45 } },
];

/**
 * 页头主题编辑器：背景（纯色 / 渐变 / 图片）+ 文字颜色。
 * 内置对比度检测，并在文字与背景不搭时给出建议，避免顾客端看不清。
 */
export default function ThemeEditor({
  theme,
  onChange,
  shopName,
  tagline,
  logoUrl,
}: {
  theme: HeaderTheme;
  onChange: (t: HeaderTheme) => void;
  shopName: string;
  tagline: string;
  logoUrl: string;
}) {
  const set = (patch: Partial<HeaderTheme>) => onChange({ ...theme, ...patch });
  const style = headerStyle(theme);

  // 对比度取文字色与背景主色的比值（图片模式下没有确定底色，改用遮罩后的近似值）
  const bgForContrast =
    theme.mode === "gradient" ? theme.colorFrom : theme.mode === "image" ? "#000000" : theme.colorFrom;
  const ratio = contrastRatio(theme.textColor, bgForContrast);
  const level = contrastLevel(ratio);
  const levelMeta = {
    excellent: { text: "清晰", cls: "bg-green-100 text-green-700" },
    good: { text: "尚可", cls: "bg-amber-100 text-amber-700" },
    poor: { text: "偏弱", cls: "bg-red-100 text-red-700" },
  }[level];
  const suggestion = suggestedTextColor(bgForContrast);

  const label = "mb-1 block text-sm font-medium text-stone-600";

  return (
    <div className="space-y-4">
      {/* 预设 */}
      <div>
        <label className={label}>快速配色</label>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => {
            const s = headerStyle(p.theme);
            return (
              <button
                key={p.name}
                onClick={() => onChange({ ...p.theme, imageUrl: theme.imageUrl })}
                className="flex items-center gap-1.5 rounded-full border border-stone-200 py-1 pl-1 pr-3 text-xs hover:border-stone-300"
              >
                <span className="h-5 w-5 rounded-full ring-1 ring-black/10" style={s.background} />
                {p.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* 背景类型 */}
      <div>
        <label className={label}>背景类型</label>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["solid", "纯色"],
              ["gradient", "渐变"],
              ["image", "图片"],
            ] as const
          ).map(([mode, text]) => (
            <button
              key={mode}
              onClick={() => set({ mode })}
              className={`rounded-xl border py-2 text-sm ${
                theme.mode === mode
                  ? "border-orange-500 bg-orange-50 font-semibold text-orange-600"
                  : "border-stone-200 text-stone-600"
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      </div>

      {/* 颜色 */}
      {theme.mode !== "image" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={label}>{theme.mode === "gradient" ? "渐变起始色" : "背景色"}</label>
            <ColorField value={theme.colorFrom} onChange={(v) => set({ colorFrom: v })} />
          </div>
          {theme.mode === "gradient" && (
            <div>
              <label className={label}>渐变结束色</label>
              <ColorField value={theme.colorTo} onChange={(v) => set({ colorTo: v })} />
            </div>
          )}
        </div>
      )}

      {/* 背景图 */}
      {theme.mode === "image" && (
        <div className="space-y-3">
          <div>
            <label className={label}>背景图</label>
            <ImageUploadField
              value={theme.imageUrl}
              fallbackEmoji="🖼️"
              previewClassName="h-20 w-20"
              onChange={(url) => set({ imageUrl: url })}
            />
          </div>
          <div>
            <label className={label}>遮罩强度 {Math.round(theme.overlay * 100)}%</label>
            <input
              type="range"
              min={0}
              max={0.9}
              step={0.05}
              value={theme.overlay}
              onChange={(e) => set({ overlay: Number(e.target.value) })}
              className="w-full accent-orange-600"
            />
            <p className="mt-1 text-xs text-stone-400">图片花哨时调高遮罩，保证文字看得清。</p>
          </div>
        </div>
      )}

      {/* 文字颜色 */}
      <div>
        <div className="mb-1 flex items-center gap-2">
          <label className="text-sm font-medium text-stone-600">文字颜色</label>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${levelMeta.cls}`}>
            对比度 {ratio.toFixed(1)} · {levelMeta.text}
          </span>
        </div>
        <ColorField value={theme.textColor} onChange={(v) => set({ textColor: v })} />
        {level === "poor" && (
          <p className="mt-1 flex items-center gap-2 text-xs text-red-600">
            文字与背景对比不足，建议改用
            <button
              onClick={() => set({ textColor: suggestion })}
              className="rounded-full bg-stone-900 px-2 py-0.5 text-white"
            >
              {suggestion === "#ffffff" ? "白色" : "深色"}文字
            </button>
          </p>
        )}
      </div>

      {/* 次要文字透明度 */}
      <div>
        <label className={label}>次要文字（介绍、营业时间）的清晰度 {Math.round(theme.textMuted * 100)}%</label>
        <input
          type="range"
          min={0.3}
          max={1}
          step={0.05}
          value={theme.textMuted}
          onChange={(e) => set({ textMuted: Number(e.target.value) })}
          className="w-full accent-orange-600"
        />
      </div>

      {/* 预览 */}
      <div>
        <label className={label}>预览</label>
        <div className="overflow-hidden rounded-2xl" style={{ ...style.background, color: style.color }}>
          <div className="p-4">
            <div className="flex items-start gap-2">
              {logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-lg font-bold">{shopName || "店铺名称"}</span>
                  <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: style.chipBg }}>
                    ● 营业中
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs" style={{ color: style.mutedColor }}>
                  {tagline || "店铺介绍"}
                </p>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs" style={{ color: style.mutedColor }}>
              <span>🕒 每天 10:00–21:00</span>
            </div>
            <div className="mt-2 flex gap-2">
              <span className="rounded-full px-2.5 py-1 text-[11px]" style={{ backgroundColor: style.chipBg }}>
                导航 →
              </span>
              <span className="rounded-full px-2.5 py-1 text-[11px]" style={{ backgroundColor: style.chipBg }}>
                拨打
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 颜色选择：取色器 + 手输十六进制 */
function ColorField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-stone-200 bg-white p-0.5"
        aria-label="选择颜色"
      />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={7}
        className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2.5 font-mono text-sm uppercase outline-none focus:border-orange-400"
        aria-label="颜色值"
      />
    </div>
  );
}