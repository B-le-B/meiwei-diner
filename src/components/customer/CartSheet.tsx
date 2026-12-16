"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ORDER_TYPES, yuan } from "@/lib/constants";
import type { PublicChannel } from "@/lib/payment";
import type { CartLine, OrderDTO } from "@/lib/types";
import PaymentPicker, { channelHint } from "./PaymentPicker";

const PROFILE_KEY = "diner_profile";

export function saveOrderId(id: string) {
  try {
    const raw = JSON.parse(localStorage.getItem("diner_orders") || "[]") as string[];
    localStorage.setItem("diner_orders", JSON.stringify([id, ...raw.filter((x) => x !== id)].slice(0, 50)));
  } catch {
    localStorage.setItem("diner_orders", JSON.stringify([id]));
  }
}

export default function CartSheet({
  cart,
  tables,
  initialTable,
  channels,
  onQty,
  onClear,
  onClose,
}: {
  cart: CartLine[];
  tables: string[];
  initialTable: string;
  /** 商家启用的支付方式，由菜单接口下发 */
  channels: PublicChannel[];
  onQty: (key: string, delta: number) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [type, setType] = useState(initialTable ? "dine_in" : "pickup");
  const [tableCode, setTableCode] = useState(initialTable);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  // 默认选第一个可用的线上渠道，没有则落到到店付款
  const [payment, setPayment] = useState<string>(
    () => channels.find((c) => c.online)?.channel ?? channels[0]?.channel ?? "cash",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // 配置变更后保证当前选项仍然有效
  useEffect(() => {
    if (channels.length && !channels.some((c) => c.channel === payment)) {
      setPayment(channels.find((c) => c.online)?.channel ?? channels[0].channel);
    }
  }, [channels, payment]);

  const selected = useMemo(() => channels.find((c) => c.channel === payment), [channels, payment]);
  const online = selected?.online ?? false;

  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
      if (p.name) setName(p.name);
      if (p.phone) setPhone(p.phone);
      if (p.address) setAddress(p.address);
    } catch {}
  }, []);

  const total = cart.reduce((s, l) => s + l.unit * l.qty, 0);

  async function submit() {
    setError("");
    if (type === "dine_in" && !tableCode) return setError("请选择桌号");
    if (type !== "dine_in" && !/^[0-9+\- ]{6,20}$/.test(phone.trim())) return setError("请填写正确的手机号");
    if (type === "takeout" && address.trim().length < 4) return setError("请填写配送地址");
    setBusy(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          tableCode,
          customerName: name,
          phone,
          address,
          note,
          paymentMethod: payment,
          items: cart.map((l) => ({
            dishId: l.dishId,
            quantity: l.qty,
            selections: l.selections,
            note: l.note,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "下单失败");
      const order = data as OrderDTO;
      localStorage.setItem(PROFILE_KEY, JSON.stringify({ name, phone, address }));
      saveOrderId(order.id);
      onClear();
      // 线上支付直接进订单页的收银台；到店付款同样进订单页，只是显示待付款
      router.push(`/order/${order.id}${online ? "?pay=1" : ""}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "下单失败");
      setBusy(false);
    }
  }

  const input =
    "w-full rounded-xl border border-stone-200 bg-white px-4 py-2.5 outline-none focus:border-orange-400";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center">
      <div className="sheet-anim flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-stone-50 sm:rounded-3xl">
        <div className="flex items-center justify-between bg-white px-5 py-4">
          <h3 className="text-lg font-bold">确认订单</h3>
          <button onClick={onClose} aria-label="关闭" className="-m-2 p-2 text-2xl leading-none text-stone-400">
            ×
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <section className="rounded-2xl bg-white p-4">
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(ORDER_TYPES).map(([k, v]) => (
                <button
                  key={k}
                  onClick={() => setType(k)}
                  className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                    type === k ? "bg-orange-600 text-white" : "bg-stone-100 text-stone-600"
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="mt-3 space-y-3">
              {type === "dine_in" && (
                <select value={tableCode} onChange={(e) => setTableCode(e.target.value)} className={input}>
                  <option value="">请选择桌号</option>
                  {tables.map((t) => (
                    <option key={t} value={t}>
                      {t} 桌
                    </option>
                  ))}
                </select>
              )}
              {type !== "dine_in" && (
                <>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="称呼(选填)" maxLength={30} className={input} />
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="手机号(必填)"
                    inputMode="tel"
                    maxLength={20}
                    className={input}
                  />
                </>
              )}
              {type === "takeout" && (
                <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="配送地址(必填)" maxLength={200} className={input} />
              )}
            </div>
          </section>

          <section className="rounded-2xl bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold">已点菜品</span>
              <button onClick={onClear} className="text-xs text-stone-400">
                清空
              </button>
            </div>
            <ul className="divide-y divide-stone-100">
              {cart.map((l) => (
                <li key={l.key} className="flex items-center gap-3 py-3">
                  <span className="text-3xl">{l.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{l.name}</div>
                    {(l.optionsText || l.note) && (
                      <div className="truncate text-xs text-stone-400">
                        {l.optionsText}
                        {l.note ? `${l.optionsText ? "；" : ""}备注:${l.note}` : ""}
                      </div>
                    )}
                    <div className="text-sm font-semibold text-orange-600">{yuan(l.unit)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => onQty(l.key, -1)} className="h-7 w-7 rounded-full border border-stone-300 leading-none">
                      −
                    </button>
                    <span className="w-5 text-center text-sm font-semibold">{l.qty}</span>
                    <button onClick={() => onQty(l.key, 1)} className="h-7 w-7 rounded-full bg-orange-600 leading-none text-white">
                      +
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-3 rounded-2xl bg-white p-4">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="整单备注(选填)" maxLength={100} className={input} />
            <div>
              <div className="mb-2 font-semibold">支付方式</div>
              <PaymentPicker channels={channels} value={payment} onChange={setPayment} />
              <p className="mt-2 text-xs text-stone-400">{channelHint(selected)}</p>
            </div>
          </section>
        </div>

        <div className="safe-bottom border-t border-stone-200 bg-white p-4">
          {error && <p className="mb-2 text-sm text-red-500">{error}</p>}
          <button
            disabled={busy}
            onClick={submit}
            className="flex w-full items-center justify-between rounded-full bg-orange-600 px-6 py-3.5 font-semibold text-white disabled:opacity-60 active:bg-orange-700"
          >
            <span>{busy ? "提交中…" : online ? "去支付" : "提交订单"}</span>
            <span>{yuan(total)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
