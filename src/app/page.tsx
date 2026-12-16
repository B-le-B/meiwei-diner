import MenuClient from "@/components/customer/MenuClient";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string | string[] }>;
}) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.table) ? sp.table[0] : sp.table;
  const table = (raw ?? "").trim().slice(0, 20);
  return <MenuClient initialTable={table} />;
}
