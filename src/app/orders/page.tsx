import Link from "next/link";
import MyOrders from "@/components/customer/MyOrders";

export default function OrdersPage() {
  return (
    <div className="mx-auto min-h-screen max-w-xl">
      <div className="flex items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),1rem)]">
        <Link href="/" className="rounded-full bg-white px-3 py-1.5 text-sm shadow-sm">
          ← 菜单
        </Link>
        <h1 className="text-lg font-bold">我的订单</h1>
      </div>
      <MyOrders />
    </div>
  );
}
