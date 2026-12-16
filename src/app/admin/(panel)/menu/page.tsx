import { redirect } from "next/navigation";
import MenuManager from "@/components/admin/MenuManager";
import { getSessionUser } from "@/lib/auth";

export default async function MenuPage() {
  if ((await getSessionUser())?.role !== "admin") redirect("/admin/orders");
  return <MenuManager />;
}
