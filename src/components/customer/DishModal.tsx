"use client";

import { useState } from "react";
import { yuan } from "@/lib/constants";
import type { CartLine, MenuDish } from "@/lib/types";
import DishThumb from "./DishThumb";
import ImageViewer from "./ImageViewer";

export default function DishModal({
  dish,
  onClose,
  onAdd,
}: {
  dish: MenuDish;
  onClose: () => void;
  onAdd: (line: Omit<CartLine, "key">) => void;
}) {
  const [selections, setSelections] = useState<Record<string, string[]>>(() => {
    const init: Record<string, string[]> = {};
    for (const g of dish.optionGroups) {
      if (g.required && !g.multiple) init[g.name] = [g.choices[0].name];
    }
    return init;
  });
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [viewerOpen, setViewerOpen] = useState(false);

  const extra = dish.optionGroups.reduce((sum, g) => {
    const sel = selections[g.name] ?? [];
    return sum + g.choices.filter((c) => sel.includes(c.name)).reduce((s, c) => s + c.price, 0);
  }, 0);
  const unit = dish.price + extra;

  function toggle(group: string, choice: string, multiple: boolean) {
    setError("");
    setSelections((prev) => {
      const cur = prev[group] ?? [];
      if (!multiple) return { ...prev, [group]: [choice] };
      return {
        ...prev,
        [group]: cur.includes(choice) ? cur.filter((c) => c !== choice) : [...cur, choice],
      };
    });
  }

  function submit() {
    for (const g of dish.optionGroups) {
      if (g.required && !(selections[g.name]?.length > 0)) {
        setError(`请选择${g.name}`);
        return;
      }
    }
    const parts = dish.optionGroups
      .filter((g) => selections[g.name]?.length)
      .map((g) => `${g.name}:${selections[g.name].join("/")}`);
    onAdd({
      dishId: dish.id,
      name: dish.name,
      emoji: dish.emoji,
      unit,
      qty,
      selections,
      optionsText: parts.join("；"),
      note: note.trim(),
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center">
      <div className="sheet-anim flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white sm:rounded-3xl">
        <div className="flex items-start gap-4 border-b border-stone-100 p-5">
          <button
            onClick={() => setViewerOpen(true)}
            className="relative shrink-0"
            aria-label={`查看${dish.name}大图`}
          >
            <DishThumb dish={dish} className="h-20 w-20" />
            <span className="pointer-events-none absolute bottom-1 right-1 rounded-full bg-black/45 px-1.5 py-0.5 text-[10px] text-white">
              🔍
            </span>
          </button>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold">{dish.name}</h3>
            {dish.description && <p className="mt-1 text-sm text-stone-500">{dish.description}</p>}
            <p className="mt-1 font-semibold text-orange-600">{yuan(dish.price)}</p>
          </div>
          <button onClick={onClose} aria-label="关闭" className="-m-2 p-2 text-2xl leading-none text-stone-400">
            ×
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {dish.optionGroups.length === 0 && (
            <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-500">
              这道菜无需选择规格，可直接加入购物车。
            </p>
          )}
          {dish.optionGroups.map((g) => (
            <div key={g.name}>
              <div className="mb-2 flex items-center gap-2">
                <span className="font-semibold">{g.name}</span>
                <span className="text-xs text-stone-400">
                  {g.multiple ? "可多选" : "单选"}
                  {g.required ? " · 必选" : ""}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {g.choices.map((c) => {
                  const on = selections[g.name]?.includes(c.name);
                  return (
                    <button
                      key={c.name}
                      onClick={() => toggle(g.name, c.name, g.multiple)}
                      className={`rounded-full border px-4 py-2 text-sm transition ${
                        on
                          ? "border-orange-500 bg-orange-50 font-semibold text-orange-600"
                          : "border-stone-200 text-stone-700"
                      }`}
                    >
                      {c.name}
                      {c.price > 0 && <span className="ml-1 text-xs">+{yuan(c.price)}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div>
            <div className="mb-2 font-semibold">口味备注</div>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={50}
              placeholder="如：少盐、不要香菜"
              className="w-full rounded-xl border border-stone-200 px-4 py-2.5 outline-none focus:border-orange-400"
            />
          </div>
        </div>

        <div className="safe-bottom border-t border-stone-100 bg-white p-4">
          {error && <p className="mb-2 text-sm text-red-500">{error}</p>}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="h-9 w-9 rounded-full border border-stone-300 text-xl leading-none"
              >
                −
              </button>
              <span className="w-6 text-center font-semibold">{qty}</span>
              <button
                onClick={() => setQty((q) => Math.min(99, q + 1))}
                className="h-9 w-9 rounded-full bg-orange-600 text-xl leading-none text-white"
              >
                +
              </button>
            </div>
            <button
              onClick={submit}
              className="flex-1 rounded-full bg-orange-600 py-3 font-semibold text-white active:bg-orange-700"
            >
              加入购物车 · {yuan(unit * qty)}
            </button>
          </div>
        </div>
      </div>

      {viewerOpen && (
        <ImageViewer
          dish={{ name: dish.name, emoji: dish.emoji, imageUrl: dish.imageUrl, description: dish.description }}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </div>
  );
}
