import { redirect } from "next/navigation";
import ReportsView from "@/components/admin/ReportsView";
import { getSessionUser } from "@/lib/auth";

export default async function ReportsPage() {
  if ((await getSessionUser())?.role !== "admin") redirect("/admin/orders");
  return <ReportsView />;
}
