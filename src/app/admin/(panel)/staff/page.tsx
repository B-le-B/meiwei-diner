import { redirect } from "next/navigation";
import StaffManager from "@/components/admin/StaffManager";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  if ((await getSessionUser())?.role !== "admin") redirect("/admin/orders");
  return <StaffManager />;
}