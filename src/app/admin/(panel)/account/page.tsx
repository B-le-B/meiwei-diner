import { redirect } from "next/navigation";
import AccountPanel from "@/components/admin/AccountPanel";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await getSessionUser();
  if (!user) redirect("/admin/login");
  return <AccountPanel username={user.username} role={user.role} />;
}