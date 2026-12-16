"use client";

import { useCallback, useEffect, useState } from "react";
import ImageUploadField from "./ImageUploadField";
import PaymentEditor from "./PaymentEditor";
import ThemeEditor from "./ThemeEditor";
import TimeZoneField from "./TimeZoneField";
import { useToast } from "@/components/ui/Toast";
import { shopStatus, CONTACT_META } from "@/lib/businessHours";
import type { Shop } from "@/lib/shop";
import type { BusinessHoursSegment, ContactKind, ShopContact } from "@/db/schema";

const DAYS = ["日", "一", "二", "三", "四", "五", "六"];
const KINDS: ContactKind[] = ["phone", "wechat", "whatsapp", "email", "line", "custom"];

/** 表单里的联系方式（比存储结构多一个用于上传的临时字段） */
type ContactDraft = ShopContact;

export default function ShopSettings() {
  const [shop, setShop] = useState<Shop | null>(null);
  const [form, setForm] = useState<Shop | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/settings", { cache: "no-store" });
    if (!res.ok) return;
    const data: Shop = await res.json();
    setShop(data);
    setForm(data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const dirty = !!shop && !!form && JSON.stringify(shop) !== JSON.stringify(form);

  function set<K extends keyof Shop>(key: K, value: Shop[K]) {
    setForm((f) => (f ? { ...f, [key]: value } : f));
  }

  async function save() {
    if (!form) return;
    setError("");
    if (!form.name.trim()) return setError("店铺名称不能为空");
    setBusy(true);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        tagline: form.tagline,
        logoUrl: form.logoUrl,
        timeZone: form.timeZone,
        businessHours: form.businessHours,
        closedNote: form.closedNote,
        address: form.address,
        mapUrl: form.mapUrl,
        phone: form.phone,
        contacts: form.contacts,
        theme: form.theme,
        paymentConfig: form.paymentConfig,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "保存失败");
      return;
    }
    setShop(data);
    setForm(data);
    toast("店铺信息已更新", "success");
  }

  if (!form || !shop) return <div className="h-40 animate-pulse rounded-2xl bg-white" />;

  const input = "w-full rounded-xl border border-stone-200 bg-white px-4 py-2.5 outline-none focus:border-orange-400";
  const label = "mb-1 block text-sm font-medium text-stone-600";
  const section = "space-y-4 rounded-2xl bg-white p-5";
  const preview = shopStatus(form);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-lg font-bold">店铺设置</h1>
      <p className="text-sm text-stone-500">
        这些信息会显示在顾客点餐页的店铺信息区，修改后立即生效。营业中 / 非营业用顶部导航栏的开关快速切换。
      </p>

      {/* ---------- 基本信息 ---------- */}
      <section className={section}>
        <h2 className="text-sm font-semibold text-stone-600">基本信息</h2>
        <div>
          <label className={label}>店铺 logo</label>
          <ImageUploadField
            value={form.logoUrl}
            fallbackEmoji="🍜"
            previewClassName="h-20 w-20"
            onChange={(url) => set("logoUrl", url)}
          />
        </div>
        <div>
          <label className={label}>店铺名称 *</label>
          <input
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            maxLength={30}
            className={input}
            placeholder="如：美味小馆"
          />
        </div>
        <div>
          <label className={label}>店铺介绍</label>
          <input
            value={form.tagline}
            onChange={(e) => set("tagline", e.target.value)}
            maxLength={60}
            className={input}
            placeholder="如：新鲜现做 · 扫码即点 · 到店自取 / 外卖"
          />
        </div>
      </section>

      {/* ---------- 营业时间 ---------- */}
      <section className={section}>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-stone-600">营业时间</h2>
          <button
            onClick={() =>
              set("businessHours", [...form.businessHours, { days: [1, 2, 3, 4, 5], open: "09:00", close: "18:00" }])
            }
            disabled={form.businessHours.length >= 7}
            className="text-sm text-orange-600 disabled:opacity-40"
          >
            + 添加时段
          </button>
        </div>

        <div>
          <label className={label}>门店时区</label>
          <TimeZoneField value={form.timeZone} onChange={(tz) => set("timeZone", tz)} />
        </div>

        {form.businessHours.length === 0 && (
          <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-500">
            未设置营业时间，顾客端将始终显示为营业中。
          </p>
        )}

        <div className="space-y-3">
          {form.businessHours.map((seg, i) => (
            <div key={i} className="rounded-xl border border-stone-200 p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-stone-500">适用</span>
                {DAYS.map((d, idx) => {
                  const on = seg.days.length === 0 || seg.days.includes(idx as 0);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        const cur = seg.days.length === 0 ? [0, 1, 2, 3, 4, 5, 6] : seg.days;
                        const next = cur.includes(idx as 0) ? cur.filter((x) => x !== idx) : [...cur, idx as 0];
                        const list: BusinessHoursSegment["days"] =
                          next.length === 0 || next.length === 7 ? [] : (next.sort() as BusinessHoursSegment["days"]);
                        set(
                          "businessHours",
                          form.businessHours.map((s, j) => (j === i ? { ...s, days: list } : s)),
                        );
                      }}
                      className={`h-7 w-7 rounded-full text-xs font-medium ${
                        on ? "bg-orange-600 text-white" : "bg-stone-100 text-stone-500"
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
                <span className="ml-1 text-xs text-stone-400">{seg.days.length === 0 ? "每天" : ""}</span>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <input
                  type="time"
                  value={seg.open}
                  onChange={(e) =>
                    set(
                      "businessHours",
                      form.businessHours.map((s, j) => (j === i ? { ...s, open: e.target.value } : s)),
                    )
                  }
                  className="rounded-lg border border-stone-200 px-2 py-1.5 text-sm"
                />
                <span className="text-stone-400">至</span>
                <input
                  type="time"
                  value={seg.close}
                  onChange={(e) =>
                    set(
                      "businessHours",
                      form.businessHours.map((s, j) => (j === i ? { ...s, close: e.target.value } : s)),
                    )
                  }
                  className="rounded-lg border border-stone-200 px-2 py-1.5 text-sm"
                />
                <button
                  onClick={() => set("businessHours", form.businessHours.filter((_, j) => j !== i))}
                  className="ml-auto text-sm text-red-500"
                >
                  删除
                </button>
              </div>
              {seg.open > seg.close && (
                <p className="mt-1 text-xs text-stone-400">跨夜营业：{seg.open} 至次日 {seg.close}</p>
              )}
            </div>
          ))}
        </div>

        <div>
          <label className={label}>非营业时的提示</label>
          <input
            value={form.closedNote}
            onChange={(e) => set("closedNote", e.target.value)}
            maxLength={60}
            className={input}
            placeholder="如：今日休息，明天 10:00 见"
          />
          <p className="mt-1 text-xs text-stone-400">后台点「设为非营业」时展示给顾客。</p>
        </div>
      </section>

      {/* ---------- 页头外观 ---------- */}
      <section className={section}>
        <h2 className="text-sm font-semibold text-stone-600">页头外观</h2>
        <p className="text-xs text-stone-400">
          顾客端顶部店铺信息区的背景与文字颜色。提供对比度提示，确保不同背景下文字都清晰可读。
        </p>
        <ThemeEditor
          theme={form.theme}
          onChange={(t) => set("theme", t)}
          shopName={form.name}
          tagline={form.tagline}
          logoUrl={form.logoUrl}
        />
      </section>

      {/* ---------- 支付方式 ---------- */}
      <section className={section}>
        <h2 className="text-sm font-semibold text-stone-600">支付方式</h2>
        <PaymentEditor value={form.paymentConfig} onChange={(c) => set("paymentConfig", c)} />
      </section>

      {/* ---------- 位置 ---------- */}
      <section className={section}>
        <h2 className="text-sm font-semibold text-stone-600">位置</h2>
        <div>
          <label className={label}>门店地址</label>
          <input
            value={form.address}
            onChange={(e) => set("address", e.target.value)}
            maxLength={100}
            className={input}
            placeholder="如：广州市天河区体育西路 123 号"
          />
        </div>
        <div>
          <label className={label}>导航链接</label>
          <input
            value={form.mapUrl}
            onChange={(e) => set("mapUrl", e.target.value)}
            maxLength={500}
            className={input}
            placeholder="https://uri.amap.com/marker?position=…"
          />
          <p className="mt-1 text-xs text-stone-400">
            留空时用上方地址生成地图搜索链接；高德/百度/Google Maps 的分享链接都可直接粘贴。
          </p>
        </div>
      </section>

      {/* ---------- 联系方式 ---------- */}
      <section className={section}>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-stone-600">联系方式</h2>
          <button
            onClick={() => set("contacts", [...form.contacts, { kind: "phone", label: "", value: "", qrUrl: "" }])}
            disabled={form.contacts.length >= 8}
            className="text-sm text-orange-600 disabled:opacity-40"
          >
            + 添加
          </button>
        </div>
        <p className="text-xs text-stone-400">
          顾客点开图标会弹出二维码；未上传二维码时，电话可直接拨打、WhatsApp 可直接发起会话。
        </p>

        <div className="space-y-4">
          {form.contacts.map((c, i) => {
            const meta = CONTACT_META[c.kind];
            const update = (patch: Partial<ContactDraft>) =>
              set("contacts", form.contacts.map((x, j) => (j === i ? { ...x, ...patch } : x)));
            return (
              <div key={i} className="space-y-3 rounded-xl border border-stone-200 p-3">
                <div className="flex items-center gap-2">
                  <select
                    value={c.kind}
                    onChange={(e) => update({ kind: e.target.value as ContactKind })}
                    className="rounded-lg border border-stone-200 px-2 py-1.5 text-sm"
                  >
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        {CONTACT_META[k].icon} {CONTACT_META[k].label}
                      </option>
                    ))}
                  </select>
                  <input
                    value={c.label}
                    onChange={(e) => update({ label: e.target.value })}
                    maxLength={20}
                    placeholder={`展示名（默认「${meta.label}」）`}
                    className="min-w-0 flex-1 rounded-lg border border-stone-200 px-3 py-1.5 text-sm"
                  />
                  <button
                    onClick={() => set("contacts", form.contacts.filter((_, j) => j !== i))}
                    className="text-sm text-red-500"
                  >
                    删除
                  </button>
                </div>
                <input
                  value={c.value}
                  onChange={(e) => update({ value: e.target.value })}
                  maxLength={100}
                  placeholder={meta.placeholder}
                  className="w-full rounded-lg border border-stone-200 px-3 py-1.5 text-sm"
                />
                <div>
                  <label className="mb-1 block text-xs text-stone-500">二维码（选填）</label>
                  <ImageUploadField
                    value={c.qrUrl}
                    fallbackEmoji={meta.icon}
                    previewClassName="h-16 w-16"
                    onChange={(url) => update({ qrUrl: url })}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------- 预览 ---------- */}
      <section className="rounded-2xl bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-stone-600">顾客端效果预览</h2>
        <div className="space-y-3 rounded-2xl bg-stone-50 p-4">
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                preview.open ? "bg-green-100 text-green-700" : "bg-stone-200 text-stone-600"
              }`}
            >
              {preview.open ? "营业中" : preview.label}
            </span>
            <span className="text-xs text-stone-500">{preview.detail}</span>
          </div>
          <div>
            <div className="text-sm font-semibold">{form.name || "店铺名称"}</div>
            <div className="text-xs text-stone-500">{form.tagline || "店铺介绍"}</div>
          </div>
          {form.address && <div className="text-xs text-stone-500">📍 {form.address}</div>}
          <div className="flex flex-wrap gap-2">
            {form.contacts.map((c, i) => (
              <span key={i} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs shadow-sm">
                {CONTACT_META[c.kind].icon} {c.label || CONTACT_META[c.kind].label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {/* 底部固定保存条 */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-stone-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <button
            disabled={busy || !dirty}
            onClick={save}
            className="rounded-full bg-orange-600 px-8 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "保存中…" : "保存"}
          </button>
          {dirty ? (
            <button onClick={() => setForm(shop)} className="text-sm text-stone-500">
              撤销修改
            </button>
          ) : (
            <span className="text-sm text-stone-400">已保存</span>
          )}
        </div>
      </div>
    </div>
  );
}