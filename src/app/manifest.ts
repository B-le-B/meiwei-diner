import type { MetadataRoute } from "next";
import { getDb } from "@/db";
import { getShopSafe } from "@/lib/shop";

export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // PWA 名称跟随后台设置的店铺名（取不到时用默认值，不影响安装）
  const db = await getDb().catch(() => null);
  const shop = db ? await getShopSafe(db) : { name: "美味小馆", tagline: "", logoUrl: "" };

  return {
    name: `${shop.name} · 在线点餐`,
    short_name: shop.name.slice(0, 12),
    description: shop.tagline || "扫码点餐、到店自取、外卖下单",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fff7ed",
    theme_color: "#ea580c",
    lang: "zh-CN",
    icons: shop.logoUrl
      ? [
          // 有自定义 logo 时优先用它；192/512 用同一张图，浏览器会自行缩放
          { src: shop.logoUrl, sizes: "192x192", type: "image/png", purpose: "any" },
          { src: shop.logoUrl, sizes: "512x512", type: "image/png", purpose: "any" },
        ]
      : [
          { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
        ],
  };
}