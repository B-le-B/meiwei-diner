"use client";

import { useEffect, useState } from "react";
import { CONTACT_META, contactHref, type ShopStatus } from "@/lib/businessHours";
import type { Shop } from "@/lib/shop";
import type { ShopContact } from "@/db/schema";
import { headerStyle } from "@/lib/theme";

/**
 * 顾客端店铺信息区：营业时间、位置导航、联系方式。
 *
 * 联系方式点开展示二维码（有上传时）或号码复本；电话 / WhatsApp / 邮箱还能直接拨号或跳转。
 * 点击遮罩不关闭（与项目其他对话框一致），仅 × 或 Esc 退出。
 */
export default function ShopInfoBar({ shop, status }: { shop: Shop; status: ShopStatus | null }) {
  const [active, setActive] = useState<ShopContact | null>(null);
  const theme = headerStyle(shop.theme);
  const hasAddress = !!shop.address.trim();
  const contacts = shop.contacts.filter((c) => c.value.trim() || c.qrUrl);

  if (!status && !hasAddress && contacts.length === 0) return null;

  // 有导航链接就用它，否则用地址做地图搜索
  const navHref = shop.mapUrl.trim()
    ? shop.mapUrl
    : hasAddress
      ? `https://uri.amap.com/search?keyword=${encodeURIComponent(shop.address)}`
      : "";

  return (
    <>
      <div className="mt-3 space-y-2 text-sm">
        {status && (
          <div className="flex items-start gap-2" style={{ color: theme.mutedColor }}>
            <span className="mt-0.5 shrink-0 text-xs">🕒</span>
            <span className="min-w-0">{status.schedule || status.detail}</span>
          </div>
        )}

        {hasAddress && (
          <div className="flex items-start gap-2" style={{ color: theme.mutedColor }}>
            <span className="mt-0.5 shrink-0 text-xs">📍</span>
            <span className="min-w-0 break-all">{shop.address}</span>
            {navHref && (
              <a
                href={navHref}
                target="_blank"
                rel="noreferrer"
                className="ml-auto shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
                style={{ backgroundColor: theme.chipBg, color: theme.color }}
              >
                导航 →
              </a>
            )}
          </div>
        )}

        {shop.phone.trim() && (
          <div className="flex items-center gap-2" style={{ color: theme.mutedColor }}>
            <span className="shrink-0 text-xs">📞</span>
            <a href={`tel:${shop.phone.replace(/[^\d+]/g, "")}`} className="underline-offset-2 active:underline">
              {shop.phone}
            </a>
            <a
              href={`tel:${shop.phone.replace(/[^\d+]/g, "")}`}
              className="ml-auto shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
                style={{ backgroundColor: theme.chipBg, color: theme.color }}
            >
              拨打
            </a>
          </div>
        )}

        {contacts.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {contacts.map((c, i) => {
              const meta = CONTACT_META[c.kind];
              return (
                <button
                  key={i}
                  onClick={() => setActive(c)}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium"
                  style={{ backgroundColor: theme.chipBg, color: theme.color }}
                >
                  <span>{meta.icon}</span>
                  {c.label || meta.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {active && <ContactDialog contact={active} onClose={() => setActive(null)} />}
    </>
  );
}

function ContactDialog({ contact, onClose }: { contact: ShopContact; onClose: () => void }) {
  const meta = CONTACT_META[contact.kind];
  const href = contactHref(contact);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/60 p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${contact.label || meta.label} 联系方式`}
      data-testid="contact-dialog"
    >
      <div className="w-full max-w-xs overflow-hidden rounded-3xl bg-white">
        <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <span>{meta.icon}</span>
            {contact.label || meta.label}
          </span>
          <button onClick={onClose} aria-label="关闭" className="-m-1 p-1 text-xl leading-none text-stone-400">
            ×
          </button>
        </div>

        <div className="p-5">
          {contact.qrUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={contact.qrUrl}
                alt={`${contact.label || meta.label}二维码`}
                className="mx-auto h-52 w-52 rounded-xl object-contain"
              />
              <p className="mt-3 text-center text-xs text-stone-400">长按或截图后扫码添加</p>
              {contact.value && (
                <p className="mt-2 break-all text-center font-mono text-sm text-stone-700">{contact.value}</p>
              )}
            </>
          ) : (
            <>
              <p className="text-center text-3xl">{meta.icon}</p>
              <p className="mt-3 break-all text-center font-mono text-lg font-semibold tracking-wide text-stone-800">
                {contact.value || "—"}
              </p>
              <p className="mt-2 text-center text-xs text-stone-400">
                {contact.kind === "wechat" || contact.kind === "line" ? "复制上方账号后在对应 App 中搜索添加" : "可复制上方号码"}
              </p>
            </>
          )}

          {href && (
            <a
              href={href}
              target={href.startsWith("http") ? "_blank" : undefined}
              rel="noreferrer"
              onClick={onClose}
              className="mt-4 block rounded-full bg-orange-600 py-2.5 text-center text-sm font-semibold text-white active:bg-orange-700"
            >
              {contact.kind === "phone" ? "直接拨打" : contact.kind === "whatsapp" ? "打开 WhatsApp" : contact.kind === "email" ? "发送邮件" : "打开链接"}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}