import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import AdminNav from "@/components/admin/AdminNav";
import { getDb } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { getShopSafe } from "@/lib/shop";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/admin/login");
  const shop = await getShopSafe(await getDb());
  return (
    <div className="min-h-screen bg-stone-100">
      <AdminNav role={user.role} username={user.username} shopName={shop.name} logoUrl={shop.logoUrl} />
      <div className="mx-auto max-w-7xl p-4">{children}</div>
    </div>
  );
}