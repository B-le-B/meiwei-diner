import Link from "next/link";
import OrderTracker from "@/components/customer/OrderTracker";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="mx-auto min-h-screen max-w-xl">
      <div className="flex items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),1rem)]">
        <Link href="/" className="rounded-full bg-white px-3 py-1.5 text-sm shadow-sm">
          ← 菜单
        </Link>
        <Link href="/orders" className="ml-auto text-sm text-orange-600">
          我的订单
        </Link>
      </div>
      <OrderTracker id={id} />
    </div>
  );
}
