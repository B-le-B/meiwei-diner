import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { shopSettings } from "@/db/schema";
import {
  DEFAULT_HOURS,
  DEFAULT_PAYMENT_CONFIG,
  DEFAULT_THEME,
  type BusinessHours,
  type HeaderTheme,
  type PaymentConfig,
  type ShopContact,
} from "@/db/schema";

export type Shop = {
  name: string;
  tagline: string;
  logoUrl: string;
  /** 门店时区（IANA）；空串表示跟随环境变量 / 本机时区 */
  timeZone: string;
  businessHours: BusinessHours;
  manuallyClosed: boolean;
  closedNote: string;
  address: string;
  mapUrl: string;
  phone: string;
  contacts: ShopContact[];
  theme: HeaderTheme;
  paymentConfig: PaymentConfig;
};

/** 建表前 / 读失败时的兜底，保证页面永远有内容可渲染 */
export const DEFAULT_SHOP: Shop = {
  name: "美味小馆",
  tagline: "新鲜现做 · 扫码即点 · 到店自取 / 外卖",
  logoUrl: "",
  timeZone: "",
  businessHours: DEFAULT_HOURS,
  manuallyClosed: false,
  closedNote: "",
  address: "",
  mapUrl: "",
  phone: "",
  contacts: [],
  theme: DEFAULT_THEME,
  paymentConfig: DEFAULT_PAYMENT_CONFIG,
};

const SETTINGS_ID = 1;

/** 数据库行 → 领域对象（单一转换点，新增字段只改这里） */
function toShop(row: typeof shopSettings.$inferSelect): Shop {
  return {
    name: row.name,
    tagline: row.tagline,
    logoUrl: row.logoUrl,
    timeZone: row.timeZone ?? "",
    businessHours: Array.isArray(row.businessHours) && row.businessHours.length ? row.businessHours : DEFAULT_HOURS,
    manuallyClosed: row.manuallyClosed,
    closedNote: row.closedNote,
    address: row.address,
    mapUrl: row.mapUrl,
    phone: row.phone,
    contacts: Array.isArray(row.contacts) ? row.contacts : [],
    theme: row.theme ?? DEFAULT_THEME,
    paymentConfig: row.paymentConfig ?? DEFAULT_PAYMENT_CONFIG,
  };
}

/** 读取店铺设置（单行表；不存在时返回默认值） */
export async function getShop(db: Db): Promise<Shop> {
  const [row] = await db.select().from(shopSettings).where(eq(shopSettings.id, SETTINGS_ID));
  return row ? toShop(row) : DEFAULT_SHOP;
}

/** 不抛错的版本，供 layout / metadata 这类不该因配置出错而失败的场景使用 */
export async function getShopSafe(db: Db): Promise<Shop> {
  try {
    return await getShop(db);
  } catch {
    return DEFAULT_SHOP;
  }
}

/** 更新店铺设置（不存在则插入） */
export async function updateShop(db: Db, patch: Partial<Shop>): Promise<Shop> {
  const [row] = await db
    .insert(shopSettings)
    .values({ id: SETTINGS_ID, ...patch })
    .onConflictDoUpdate({
      target: shopSettings.id,
      set: { ...patch, updatedAt: new Date() },
    })
    .returning();
  return toShop(row);
}