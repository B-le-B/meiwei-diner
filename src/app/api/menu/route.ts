import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, diningTables, dishes } from "@/db/schema";
import { json } from "@/lib/http";
import { publicChannels } from "@/lib/payment";
import { getShopSafe } from "@/lib/shop";
import { shopStatus } from "@/lib/businessHours";
import type { MenuResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await getDb();
  const [cats, ds, tbs, shop] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sort), asc(categories.id)),
    db.select().from(dishes).where(eq(dishes.available, true)).orderBy(asc(dishes.sort), asc(dishes.id)),
    db.select().from(diningTables).orderBy(asc(diningTables.code)),
    getShopSafe(db),
  ]);
  const body: MenuResponse = {
    categories: cats
      .map((c) => ({
        id: c.id,
        name: c.name,
        sort: c.sort,
        dishes: ds
          .filter((d) => d.categoryId === c.id)
          .map((d) => ({
            id: d.id,
            categoryId: d.categoryId,
            name: d.name,
            description: d.description,
            emoji: d.emoji,
            imageUrl: d.imageUrl,
            price: d.price,
            stock: d.stock,
            available: d.available,
            soldOut: d.stock !== null && d.stock <= 0,
            optionGroups: d.optionGroups,
            sort: d.sort,
          })),
      }))
      .filter((c) => c.dishes.length > 0),
    tables: tbs.map((t) => t.code),
    shop,
    status: shopStatus(shop),
    payments: publicChannels(shop.paymentConfig),
  };
  return json(body);
}