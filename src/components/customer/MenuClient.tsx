"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { yuan } from "@/lib/constants";
import { DEFAULT_SHOP } from "@/lib/shop";
import { headerStyle } from "@/lib/theme";
import type { CartLine, MenuDish, MenuResponse } from "@/lib/types";
import CartSheet from "./CartSheet";
import DishModal from "./DishModal";
import DishThumb from "./DishThumb";
import ImageViewer from "./ImageViewer";
import FloatingOrders from "./FloatingOrders";
import ShopInfoBar from "./ShopInfoBar";

const CART_KEY = "diner_cart";

function keyOf(dishId: number, selections: Record<string, string[]>, note: string) {
  const sel = Object.keys(selections)
    .sort()
    .map((k) => [k, [...selections[k]].sort()]);
  return `${dishId}|${JSON.stringify(sel)}|${note}`;
}

export default function MenuClient({ initialTable }: { initialTable: string }) {
  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [error, setError] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [modal, setModal] = useState<MenuDish | null>(null);
  const [viewer, setViewer] = useState<MenuDish | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/menu", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data: MenuResponse = await res.json();
      setMenu(data);
      setActive((a) => a ?? data.categories[0]?.id ?? null);
    } catch {
      setError("菜单加载失败，请检查网络后重试");
    }
  }, []);

  useEffect(() => {
    load();
    try {
      const saved = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
      if (Array.isArray(saved)) setCart(saved);
    } catch {}
    setHydrated(true);
  }, [load]);

  // 菜单更新后清理已下架/售罄的购物车条目
  useEffect(() => {
    if (!menu) return;
    const ids = new Set(menu.categories.flatMap((c) => c.dishes.filter((d) => !d.soldOut).map((d) => d.id)));
    setCart((prev) => (prev.every((l) => ids.has(l.dishId)) ? prev : prev.filter((l) => ids.has(l.dishId))));
  }, [menu]);

  useEffect(() => {
    if (hydrated) localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart, hydrated]);

  // 滚动时高亮当前分类
  useEffect(() => {
    if (!menu) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(Number(visible[0].target.id.replace("cat-", "")));
      },
      { rootMargin: "-130px 0px -65% 0px" },
    );
    menu.categories.forEach((c) => {
      const el = document.getElementById(`cat-${c.id}`);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [menu]);

  function showToast(msg: string) {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 1500);
  }

  function addLine(line: Omit<CartLine, "key">) {
    const key = keyOf(line.dishId, line.selections, line.note);
    setCart((prev) => {
      const hit = prev.find((l) => l.key === key);
      if (hit) return prev.map((l) => (l.key === key ? { ...l, qty: Math.min(99, l.qty + line.qty) } : l));
      return [...prev, { ...line, key }];
    });
    showToast(`已加入「${line.name}」`);
  }

  function changeQty(key: string, delta: number) {
    setCart((prev) =>
      prev.flatMap((l) => {
        if (l.key !== key) return [l];
        const qty = l.qty + delta;
        return qty <= 0 ? [] : [{ ...l, qty: Math.min(99, qty) }];
      }),
    );
  }

  const count = cart.reduce((s, l) => s + l.qty, 0);
  const total = cart.reduce((s, l) => s + l.unit * l.qty, 0);
  const qtyOfDish = useMemo(() => {
    const m = new Map<number, number>();
    cart.forEach((l) => m.set(l.dishId, (m.get(l.dishId) ?? 0) + l.qty));
    return m;
  }, [cart]);

  useEffect(() => {
    if (cartOpen && cart.length === 0) setCartOpen(false);
  }, [cart.length, cartOpen]);

  function quickAdd(d: MenuDish) {
    if (d.optionGroups.length) setModal(d);
    else addLine({ dishId: d.id, name: d.name, emoji: d.emoji, unit: d.price, qty: 1, selections: {}, optionsText: "", note: "" });
  }

  function jump(id: number) {
    setActive(id);
    document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const shop = menu?.shop ?? DEFAULT_SHOP;
  // 营业状态由服务端按门店时区算好；菜单未加载时不显示，避免闪烁
  const status = menu?.status ?? null;
  // 页头配色由后台配置；未加载时用默认主题，避免首屏闪色
  const theme = headerStyle(shop.theme);

  return (
    <div className="mx-auto min-h-screen max-w-3xl pb-28">
      <header
        className="px-5 pb-6 pt-[max(env(safe-area-inset-top),1.25rem)]"
        style={{ ...theme.background, color: theme.color }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            {shop.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={shop.logoUrl}
                alt=""
                className="mt-0.5 h-11 w-11 shrink-0 rounded-xl object-cover"
                style={{ boxShadow: `0 0 0 2px ${theme.mutedColor}` }}
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-bold">{shop.name}</h1>
                {status && (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                      status.open ? "text-green-700" : ""
                    }`}
                    style={status.open ? undefined : { backgroundColor: "rgba(0,0,0,0.35)", color: theme.color }}
                  >
                    {status.open ? "● 营业中" : status.label}
                  </span>
                )}
              </div>
              {shop.tagline && (
                <p className="mt-1 text-sm" style={{ color: theme.mutedColor }}>
                  {shop.tagline}
                </p>
              )}
            </div>
          </div>
          {/* 页头右侧留白，给悬浮订单球避开（球 44px + 右外边距 16px） */}
          <div className="w-14 shrink-0" aria-hidden />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {initialTable && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm"
              style={{ backgroundColor: theme.chipBg }}
            >
              <span>📍</span>
              <span>当前桌号 {initialTable}</span>
            </span>
          )}
          {!status?.open && status && (
            <span className="text-xs" style={{ color: theme.mutedColor }}>
              {status.detail}
            </span>
          )}
        </div>

        <ShopInfoBar shop={shop} status={status} />
      </header>

      {error && (
        <div className="m-4 rounded-2xl bg-white p-6 text-center">
          <p className="text-stone-600">{error}</p>
          <button onClick={load} className="mt-3 rounded-full bg-orange-600 px-6 py-2 text-white">
            重试
          </button>
        </div>
      )}

      {!menu && !error && (
        <div className="space-y-3 p-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      )}

      {menu && menu.categories.length === 0 && (
        <p className="p-10 text-center text-stone-400">暂无菜品，请联系店员</p>
      )}

      {menu && menu.categories.length > 0 && (
        <>
          <nav className="no-scrollbar sticky top-0 z-30 flex gap-2 overflow-x-auto border-b border-orange-100 bg-orange-50/95 px-4 py-3 backdrop-blur">
            {menu.categories.map((c) => (
              <button
                key={c.id}
                onClick={() => jump(c.id)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  active === c.id ? "bg-orange-600 text-white" : "bg-white text-stone-600"
                }`}
              >
                {c.name}
              </button>
            ))}
          </nav>

          <main className="space-y-6 px-4 pt-4">
            {menu.categories.map((c) => (
              <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-16">
                <h2 className="mb-3 text-lg font-bold">{c.name}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {c.dishes.map((d) => {
                    const q = qtyOfDish.get(d.id) ?? 0;
                    const simpleKey = keyOf(d.id, {}, "");
                    return (
                      <article
                        key={d.id}
                        onClick={() => !d.soldOut && setModal(d)}
                        className={`flex gap-3 rounded-2xl bg-white p-3 shadow-sm transition ${
                          d.soldOut ? "opacity-60" : "cursor-pointer active:scale-[0.995] active:bg-stone-50"
                        }`}
                      >
                        <button
                          onClick={(e) => {
                            e.stopPropagation(); // 点图片看大图，不进入详情弹窗
                            setViewer(d);
                          }}
                          className="relative shrink-0"
                          aria-label={`查看${d.name}大图`}
                        >
                          <DishThumb dish={d} />
                          <span className="pointer-events-none absolute bottom-1 right-1 rounded-full bg-black/45 px-1.5 py-0.5 text-[10px] text-white">
                            🔍
                          </span>
                        </button>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <h3 className="truncate font-semibold">{d.name}</h3>
                          <p className="mt-0.5 line-clamp-2 flex-1 text-xs text-stone-500">{d.description}</p>
                          {d.stock !== null && d.stock > 0 && d.stock <= 5 && (
                            <p className="text-xs text-red-500">仅剩 {d.stock} 份</p>
                          )}
                          <div className="mt-1 flex items-center justify-between">
                            <span className="font-bold text-orange-600">
                              {yuan(d.price)}
                              {d.optionGroups.length > 0 && <span className="text-xs font-normal text-stone-400"> 起</span>}
                            </span>
                            {d.soldOut ? (
                              <span className="rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-500">已售罄</span>
                            ) : d.optionGroups.length === 0 && q > 0 ? (
                              // 卡片其余区域仍可点开详情；加减按钮自行处理，不冒泡
                              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                <button onClick={() => changeQty(simpleKey, -1)} className="h-7 w-7 rounded-full border border-stone-300 leading-none">
                                  −
                                </button>
                                <span className="w-5 text-center text-sm font-semibold">{q}</span>
                                <button onClick={() => quickAdd(d)} className="h-7 w-7 rounded-full bg-orange-600 leading-none text-white">
                                  +
                                </button>
                              </div>
                            ) : d.optionGroups.length > 0 ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setModal(d);
                                }}
                                className="relative rounded-full bg-orange-600 px-3.5 py-1 text-sm font-medium text-white"
                              >
                                选规格
                                {q > 0 && (
                                  <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-xs">
                                    {q}
                                  </span>
                                )}
                              </button>
                            ) : (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  quickAdd(d);
                                }}
                                className="h-7 w-7 rounded-full bg-orange-600 text-lg leading-none text-white"
                                aria-label="加入购物车"
                              >
                                +
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </main>
        </>
      )}

      {count > 0 && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-40 px-4 pb-4">
          <button
            onClick={() => setCartOpen(true)}
            className="pulse-ring mx-auto flex w-full max-w-3xl items-center justify-between rounded-full bg-stone-900 py-3 pl-5 pr-3 text-white shadow-xl"
          >
            <span className="flex items-center gap-3">
              <span className="relative text-2xl">
                🛒
                <span className="absolute -right-2 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-600 px-1 text-xs font-bold">
                  {count}
                </span>
              </span>
              <span className="text-lg font-bold">{yuan(total)}</span>
            </span>
            <span className="rounded-full bg-orange-600 px-5 py-2 font-semibold">去结算</span>
          </button>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex justify-center">
          <div className="rounded-full bg-stone-900/90 px-4 py-2 text-sm text-white">{toast}</div>
        </div>
      )}

      {modal && (
        <DishModal
          dish={modal}
          onClose={() => setModal(null)}
          onAdd={(line) => {
            addLine(line);
            setModal(null);
          }}
        />
      )}

      {cartOpen && menu && (
        <CartSheet
          cart={cart}
          tables={menu.tables}
          initialTable={menu.tables.includes(initialTable) ? initialTable : ""}
          channels={menu.payments ?? []}
          onQty={changeQty}
          onClear={() => {
            setCart([]);
            setCartOpen(false);
          }}
          onClose={() => setCartOpen(false)}
        />
      )}

      {viewer && (
        <ImageViewer
          dish={viewer}
          onClose={() => setViewer(null)}
          onOpenDetail={() => setModal(viewer)}
        />
      )}

      <FloatingOrders />
    </div>
  );
}
