"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { ShopStatus } from "@/lib/businessHours";

const ITEMS = [
  { href: "/admin/orders", label: "订单", icon: "🧾", admin: false },
  { href: "/admin/kitchen", label: "后厨", icon: "👨‍🍳", admin: false },
  { href: "/admin/menu", label: "菜单", icon: "📋", admin: true },
  { href: "/admin/tables", label: "桌台", icon: "🪑", admin: true },
  { href: "/admin/reports", label: "报表", icon: "📊", admin: true },
  { href: "/admin/staff", label: "账号", icon: "👥", admin: true },
  { href: "/admin/settings", label: "店铺", icon: "🏪", admin: true },
];

export default function AdminNav({
  role,
  username,
  shopName = "美味小馆",
  logoUrl = "",
}: {
  role: "admin" | "staff";
  username?: string;
  shopName?: string;
  logoUrl?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const items = ITEMS.filter((i) => role === "admin" || !i.admin);

  // 营业开关：手动非营业优先于营业时间，两种状态都要能一键切换
  const [status, setStatus] = useState<ShopStatus | null>(null);
  const [switching, setSwitching] = useState(false);

  const loadStatus = useCallback(async () => {
    const res = await fetch("/api/admin/shop-status", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setStatus(data.status);
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  async function toggleOpen() {
    if (!status) return;
    setSwitching(true);
    const res = await fetch("/api/admin/shop-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manuallyClosed: status.open }),
    });
    const data = await res.json().catch(() => ({}));
    setSwitching(false);
    if (res.ok) setStatus(data.status);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <header className="no-print sticky top-0 z-40 border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2">
        <Link href="/admin/orders" className="mr-2 hidden items-center gap-2 font-bold sm:flex">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="h-8 w-8 rounded-lg object-cover" />
          ) : (
            <span className="text-2xl">🍜</span>
          )}
          <span>{shopName}后台</span>
        </Link>
        <nav className="no-scrollbar flex flex-1 gap-1 overflow-x-auto">
          {items.map((i) => {
            const on = pathname.startsWith(i.href);
            return (
              <Link
                key={i.href}
                href={i.href}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition ${
                  on ? "bg-orange-600 text-white" : "text-stone-600 hover:bg-stone-100"
                }`}
              >
                <span>{i.icon}</span>
                {i.label}
              </Link>
            );
          })}
        </nav>

        {status && (
          <button
            onClick={toggleOpen}
            disabled={switching}
            title={status.open ? "点击设为非营业（顾客端显示休息中）" : "点击恢复营业"}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
              status.open
                ? "bg-green-100 text-green-700 hover:bg-green-200"
                : "bg-stone-800 text-white hover:bg-stone-700"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${status.open ? "bg-green-500" : "bg-stone-400"}`} />
            {switching ? "切换中…" : status.open ? "营业中" : "非营业"}
          </button>
        )}

        <Link
          href="/admin/account"
          title="修改密码"
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-500 hover:bg-stone-200"
        >
          {username && <span className="max-w-24 truncate">{username}</span>}
          <span>{role === "admin" ? "管理员" : "店员"}</span>
        </Link>
        <button onClick={logout} className="shrink-0 rounded-full px-3 py-2 text-sm text-stone-500 hover:bg-stone-100">
          退出
        </button>
      </div>
    </header>
  );
}