import { redirect } from "next/navigation";
import TablesManager from "@/components/admin/TablesManager";
import { getDb } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { getShopSafe } from "@/lib/shop";

export const dynamic = "force-dynamic";

export default async function TablesPage() {
  if ((await getSessionUser())?.role !== "admin") redirect("/admin/orders");
  const shop = await getShopSafe(await getDb());
  return <TablesManager shopName={shop.name} />;
}
