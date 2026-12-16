"use client";

import { useEffect, useMemo, useState } from "react";
import { formatNowIn, isValidTimeZone } from "@/lib/businessHours";

/** 常见时区（按使用频率排序），其余可通过输入框手动填写 */
const COMMON = [
  ["Asia/Shanghai", "中国标准时间（北京）"],
  ["Asia/Hong_Kong", "香港"],
  ["Asia/Taipei", "台北"],
  ["Asia/Singapore", "新加坡"],
  ["Asia/Kuala_Lumpur", "吉隆坡"],
  ["Asia/Tokyo", "东京"],
  ["Asia/Seoul", "首尔"],
  ["Asia/Bangkok", "曼谷"],
  ["Asia/Jakarta", "雅加达"],
  ["Asia/Manila", "马尼拉"],
  ["Asia/Dubai", "迪拜"],
  ["Europe/London", "伦敦"],
  ["Europe/Paris", "巴黎"],
  ["America/New_York", "纽约"],
  ["America/Los_Angeles", "洛杉矶"],
  ["America/Sao_Paulo", "圣保罗"],
  ["Australia/Sydney", "悉尼"],
  ["UTC", "协调世界时 UTC"],
] as const;

/** 运行环境认识的全部时区（浏览器支持时用于补全；不支持则只给常见列表） */
function allTimeZones(): string[] {
  try {
    const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
    return fn ? fn("timeZone") : [];
  } catch {
    return [];
  }
}

/**
 * 门店时区选择。
 *
 * 留空 = 跟随服务器 / 本机时区（适合服务器本来就在当地的情况）。
 * 选具体时区 = 营业时间一律按该时区判定，换服务器、换机房都不用再改环境变量。
 */
export default function TimeZoneField({
  value,
  onChange,
}: {
  value: string;
  onChange: (tz: string) => void;
}) {
  const [browserTz, setBrowserTz] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    try {
      setBrowserTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "");
    } catch {
      setBrowserTz("");
    }
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const options = useMemo(() => {
    const all = allTimeZones();
    const seen = new Set<string>(COMMON.map(([tz]) => tz));
    const extra = all.filter((tz) => !seen.has(tz));
    return { extra };
  }, []);

  const effective = value || browserTz || "Asia/Shanghai";
  const effectiveLabel = COMMON.find(([tz]) => tz === effective)?.[1] ?? effective;
  const preview = formatNowIn(effective, new Date(now));
  const invalid = !!value && !isValidTimeZone(value);

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <select
          value={COMMON.some(([tz]) => tz === value) ? value : value ? "__custom" : ""}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "__custom") return;
            onChange(v);
          }}
          className="min-w-0 rounded-lg border border-stone-200 px-3 py-1.5 text-sm"
          aria-label="选择时区"
        >
          <option value="">跟随服务器时区</option>
          {COMMON.map(([tz, label]) => (
            <option key={tz} value={tz}>
              {label}（{tz}）
            </option>
          ))}
          <option value="__custom">其他时区（在右侧手动填写）</option>
        </select>

        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={64}
          placeholder="或填写 IANA 名称，如 Asia/Shanghai"
          list="tz-options"
          className={`min-w-0 rounded-lg border px-3 py-1.5 font-mono text-xs outline-none focus:border-orange-400 ${
            invalid ? "border-red-400" : "border-stone-200"
          }`}
          aria-label="时区（IANA 名称）"
        />
        <datalist id="tz-options">
          {options.extra.map((tz) => (
            <option key={tz} value={tz} />
          ))}
        </datalist>
      </div>

      {invalid ? (
        <p className="text-xs text-red-500">时区名称无法识别，请填 IANA 名称，如 Asia/Shanghai</p>
      ) : (
        <div className="space-y-1">
          <p className="text-xs text-stone-400">
            营业时间按 <span className="font-medium text-stone-600">{effectiveLabel}</span> 判定，现在那里是{" "}
            <span className="font-medium text-stone-600">{preview}</span>
            {!value && "（未指定时跟随服务器时区，换服务器可能变化，建议明确选择）"}
          </p>
          {browserTz && value !== browserTz && (
            <button
              type="button"
              onClick={() => onChange(browserTz)}
              className="text-xs text-orange-600 underline-offset-2 hover:underline"
            >
              改用本机时区（{browserTz}）
            </button>
          )}
        </div>
      )}
    </div>
  );
}