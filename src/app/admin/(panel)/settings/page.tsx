import { redirect } from "next/navigation";
import ShopSettings from "@/components/admin/ShopSettings";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  if ((await getSessionUser())?.role !== "admin") redirect("/admin/orders");
  return <ShopSettings />;
}