import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import SwRegister from "@/components/SwRegister";
import { ToastProvider } from "@/components/ui/Toast";
import { getDb } from "@/db";
import { DEFAULT_SHOP, getShopSafe } from "@/lib/shop";
import "./globals.css";

// CSP nonce 需动态渲染才会注入脚本标签；静态预渲染页脚本会被 CSP 拦截导致无法水合
export const dynamic = "force-dynamic";

/** 页面标题跟随店铺设置；数据库不可用时回落到默认值 */
export async function generateMetadata(): Promise<Metadata> {
  let shop = DEFAULT_SHOP;
  try {
    const db = await getDb();
    shop = await getShopSafe(db);
  } catch {
    /* 用默认值 */
  }
  return {
    title: { default: `${shop.name} · 在线点餐`, template: `%s · ${shop.name}` },
    description: shop.tagline || "扫码点餐、到店自取、外卖下单",
    appleWebApp: { capable: true, title: shop.name, statusBarStyle: "default" },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  themeColor: "#ea580c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-orange-50/60 text-stone-900 antialiased">
        <ToastProvider>{children}</ToastProvider>
        <SwRegister />
      </body>
    </html>
  );
}