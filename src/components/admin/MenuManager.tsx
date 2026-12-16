"use client";

import { useCallback, useEffect, useState } from "react";
import { yuan } from "@/lib/constants";
import type { OptionGroup } from "@/lib/types";
import ImageUploadField from "./ImageUploadField";
import { ConfirmDialog, PromptDialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";

type Cat = { id: number; name: string; sort: number };
type Dish = {
  id: number;
  categoryId: number;
  name: string;
  description: string;
  emoji: string;
  imageUrl: string;
  price: number;
  stock: number | null;
  available: boolean;
  optionGroups: OptionGroup[];
};

type FormState = {
  id?: number;
  categoryId: number;
  name: string;
  description: string;
  emoji: string;
  imageUrl: string;
  price: string; // 元
  stock: string; // 空 = 不限
  available: boolean;
  groups: { name: string; required: boolean; multiple: boolean; choices: { name: string; price: string }[] }[];
};

const EMOJIS = ["🍗", "🥩", "🐟", "🦐", "🥦", "🍲", "🍜", "🍚", "🥟", "🍕", "🍔", "🥗", "🍰", "🍮", "🥤", "🍵", "🍺", "🍊"];

function toForm(d: Dish | null, categoryId: number): FormState {
  if (!d) {
    return { categoryId, name: "", description: "", emoji: "🍽️", imageUrl: "", price: "", stock: "", available: true, groups: [] };
  }
  return {
    id: d.id,
    categoryId: d.categoryId,
    name: d.name,
    description: d.description,
    emoji: d.emoji,
    imageUrl: d.imageUrl,
    price: String(d.price / 100),
    stock: d.stock === null ? "" : String(d.stock),
    available: d.available,
    groups: d.optionGroups.map((g) => ({
      name: g.name,
      required: g.required,
      multiple: g.multiple,
      choices: g.choices.map((c) => ({ name: c.name, price: String(c.price / 100) })),
    })),
  };
}

async function api(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "操作失败");
  return data;
}

type PendingDialog =
  | { kind: "addCat" }
  | { kind: "renameCat"; cat: Cat }
  | { kind: "delCat"; cat: Cat }
  | { kind: "delDish"; dish: Dish }
  | null;

export default function MenuManager() {
  const [cats, setCats] = useState<Cat[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [sel, setSel] = useState<number | "all">("all");
  const [form, setForm] = useState<FormState | null>(null);
  const [dialog, setDialog] = useState<PendingDialog>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/menu", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setCats(data.categories);
    setDishes(data.dishes);
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn();
      await load();
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "操作失败", "error");
      return false;
    }
  }

  const shown = dishes.filter((d) => sel === "all" || d.categoryId === sel);
  const selectedCat = typeof sel === "number" ? cats.find((c) => c.id === sel) : undefined;

  if (!loaded) return <div className="h-40 animate-pulse rounded-2xl bg-white" />;

  return (
    <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
      <aside className="h-fit rounded-2xl bg-white p-3">
        <div className="mb-2 flex items-center justify-between px-2">
          <span className="font-semibold">分类</span>
          <button onClick={() => setDialog({ kind: "addCat" })} className="text-sm text-orange-600">
            + 新增
          </button>
        </div>
        <div className="flex gap-1 overflow-x-auto lg:flex-col">
          <CatBtn active={sel === "all"} onClick={() => setSel("all")}>
            全部菜品 <span className="text-xs opacity-60">{dishes.length}</span>
          </CatBtn>
          {cats.map((c) => (
            <CatBtn key={c.id} active={sel === c.id} onClick={() => setSel(c.id)}>
              {c.name} <span className="text-xs opacity-60">{dishes.filter((d) => d.categoryId === c.id).length}</span>
            </CatBtn>
          ))}
        </div>
        {selectedCat && (
          <div className="mt-3 flex gap-2 border-t border-stone-100 px-2 pt-3 text-sm">
            <button onClick={() => setDialog({ kind: "renameCat", cat: selectedCat })} className="text-stone-500">
              重命名
            </button>
            <button onClick={() => setDialog({ kind: "delCat", cat: selectedCat })} className="text-red-500">
              删除分类
            </button>
          </div>
        )}
      </aside>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-lg font-bold">{selectedCat ? selectedCat.name : "全部菜品"}</h1>
          <button
            disabled={!cats.length}
            onClick={() => setForm(toForm(null, typeof sel === "number" ? sel : cats[0].id))}
            className="rounded-full bg-orange-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            + 新增菜品
          </button>
        </div>
        {!cats.length && <p className="rounded-2xl bg-white p-8 text-center text-stone-400">请先创建一个分类</p>}
        <div className="space-y-2">
          {shown.map((d) => (
            <div key={d.id} className="flex items-center gap-3 rounded-2xl bg-white p-3">
              {d.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={d.imageUrl} alt="" className="h-14 w-14 rounded-xl object-cover" />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-orange-50 text-3xl">{d.emoji}</div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-semibold">{d.name}</span>
                  {!d.available && <span className="rounded bg-stone-200 px-1.5 text-xs text-stone-500">已下架</span>}
                  {d.stock !== null && d.stock <= 0 && <span className="rounded bg-red-100 px-1.5 text-xs text-red-500">售罄</span>}
                </div>
                <div className="text-sm text-stone-500">
                  <span className="font-semibold text-orange-600">{yuan(d.price)}</span>
                  <span className="mx-2">·</span>
                  库存 {d.stock === null ? "不限" : d.stock}
                  {d.optionGroups.length > 0 && <span> · {d.optionGroups.length} 组规格</span>}
                  {sel === "all" && <span> · {cats.find((c) => c.id === d.categoryId)?.name}</span>}
                </div>
              </div>
              <button
                onClick={() => run(() => api(`/api/admin/dishes/${d.id}`, "PATCH", { available: !d.available }))}
                className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                  d.available ? "bg-green-100 text-green-700" : "bg-stone-200 text-stone-600"
                }`}
              >
                {d.available ? "在售" : "下架"}
              </button>
              <button onClick={() => setForm(toForm(d, d.categoryId))} className="text-sm text-blue-600">
                编辑
              </button>
              <button
                onClick={() => setDialog({ kind: "delDish", dish: d })}
                className="text-sm text-red-500"
              >
                删除
              </button>
            </div>
          ))}
          {cats.length > 0 && shown.length === 0 && <p className="rounded-2xl bg-white p-8 text-center text-stone-400">该分类下暂无菜品</p>}
        </div>
      </section>

      {form && (
        <DishForm
          form={form}
          cats={cats}
          onClose={() => setForm(null)}
          onSaved={async () => {
            setForm(null);
            await load();
          }}
        />
      )}

      <PromptDialog
        open={dialog?.kind === "addCat"}
        title="新增分类"
        label="分类名称"
        placeholder="如：特色小吃"
        confirmText="创建"
        onSubmit={(name) => {
          setDialog(null);
          void run(() => api("/api/admin/categories", "POST", { name }));
        }}
        onClose={() => setDialog(null)}
      />

      <PromptDialog
        open={dialog?.kind === "renameCat"}
        title="重命名分类"
        label="分类名称"
        defaultValue={dialog?.kind === "renameCat" ? dialog.cat.name : ""}
        confirmText="保存"
        onSubmit={(name) => {
          if (dialog?.kind !== "renameCat") return;
          if (name === dialog.cat.name) {
            setDialog(null);
            return;
          }
          const { cat } = dialog;
          setDialog(null);
          void run(() => api(`/api/admin/categories/${cat.id}`, "PATCH", { name }));
        }}
        onClose={() => setDialog(null)}
      />

      <ConfirmDialog
        open={dialog?.kind === "delCat"}
        title={dialog?.kind === "delCat" ? `删除分类「${dialog.cat.name}」？` : ""}
        description={
          dialog?.kind === "delCat"
            ? `该分类下 ${dishes.filter((d) => d.categoryId === dialog.cat.id).length} 道菜品会一并删除，此操作不可恢复。`
            : undefined
        }
        confirmText="删除"
        danger
        onConfirm={() => {
          if (dialog?.kind !== "delCat") return;
          const { cat } = dialog;
          if (sel === cat.id) setSel("all");
          setDialog(null);
          void run(() => api(`/api/admin/categories/${cat.id}`, "DELETE"));
        }}
        onClose={() => setDialog(null)}
      />

      <ConfirmDialog
        open={dialog?.kind === "delDish"}
        title={dialog?.kind === "delDish" ? `删除「${dialog.dish.name}」？` : ""}
        description="删除后不可恢复，历史订单中的菜品记录不受影响。"
        confirmText="删除"
        danger
        onConfirm={() => {
          if (dialog?.kind !== "delDish") return;
          const { dish } = dialog;
          setDialog(null);
          void run(() => api(`/api/admin/dishes/${dish.id}`, "DELETE"));
        }}
        onClose={() => setDialog(null)}
      />
    </div>
  );
}

function CatBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-xl px-3 py-2 text-left text-sm ${
        active ? "bg-orange-600 font-semibold text-white" : "text-stone-600 hover:bg-stone-100"
      }`}
    >
      {children}
    </button>
  );
}

function DishForm({
  form: initial,
  cats,
  onClose,
  onSaved,
}: {
  form: FormState;
  cats: Cat[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((p) => ({ ...p, [k]: v }));

  const updateGroup = (i: number, patch: Partial<FormState["groups"][number]>) =>
    set("groups", f.groups.map((g, idx) => (idx === i ? { ...g, ...patch } : g)));
  const updateChoice = (gi: number, ci: number, patch: Partial<{ name: string; price: string }>) =>
    set(
      "groups",
      f.groups.map((g, idx) =>
        idx === gi ? { ...g, choices: g.choices.map((c, j) => (j === ci ? { ...c, ...patch } : c)) } : g,
      ),
    );

  async function save() {
    setError("");
    const price = Math.round(parseFloat(f.price) * 100);
    if (!f.name.trim()) return setError("请输入菜品名称");
    if (!Number.isFinite(price) || price < 0) return setError("请输入正确的价格");
    setBusy(true);
    try {
      const payload = {
        categoryId: f.categoryId,
        name: f.name,
        description: f.description,
        emoji: f.emoji,
        imageUrl: f.imageUrl,
        price,
        stock: f.stock.trim() === "" ? null : Number(f.stock),
        available: f.available,
        optionGroups: f.groups.map((g) => ({
          name: g.name,
          required: g.required,
          multiple: g.multiple,
          choices: g.choices
            .filter((c) => c.name.trim())
            .map((c) => ({ name: c.name, price: Math.round((parseFloat(c.price) || 0) * 100) })),
        })),
      };
      await api(f.id ? `/api/admin/dishes/${f.id}` : "/api/admin/dishes", f.id ? "PATCH" : "POST", payload);
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败");
      setBusy(false);
    }
  }

  const input = "w-full rounded-lg border border-stone-200 px-3 py-2 outline-none focus:border-orange-400";
  const label = "mb-1 block text-sm font-medium text-stone-600";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-3xl bg-white sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-stone-100 px-6 py-4">
          <h3 className="text-lg font-bold">{f.id ? "编辑菜品" : "新增菜品"}</h3>
          <button onClick={onClose} className="text-2xl leading-none text-stone-400">
            ×
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label}>菜品名称 *</label>
              <input value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={50} className={input} />
            </div>
            <div>
              <label className={label}>所属分类</label>
              <select value={f.categoryId} onChange={(e) => set("categoryId", Number(e.target.value))} className={input}>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>价格(元) *</label>
              <input value={f.price} onChange={(e) => set("price", e.target.value)} inputMode="decimal" className={input} />
            </div>
            <div>
              <label className={label}>库存(留空 = 不限)</label>
              <input value={f.stock} onChange={(e) => set("stock", e.target.value)} inputMode="numeric" className={input} />
            </div>
          </div>
          <div>
            <label className={label}>描述</label>
            <input value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={200} className={input} />
          </div>
          <div>
            <label className={label}>图标(无图片时显示)</label>
            <div className="flex flex-wrap items-center gap-1.5">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => set("emoji", e)}
                  className={`h-9 w-9 rounded-lg text-xl ${f.emoji === e ? "bg-orange-100 ring-2 ring-orange-500" : "bg-stone-50"}`}
                >
                  {e}
                </button>
              ))}
              <input value={f.emoji} onChange={(e) => set("emoji", e.target.value)} maxLength={8} className="w-16 rounded-lg border border-stone-200 px-2 py-1.5 text-center" />
            </div>
          </div>
          <div>
            <label className={label}>菜品图片(选填)</label>
            <ImageUploadField value={f.imageUrl} fallbackEmoji={f.emoji} onChange={(url) => set("imageUrl", url)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.available} onChange={(e) => set("available", e.target.checked)} className="h-4 w-4" />
            上架销售
          </label>

          <div className="rounded-xl bg-stone-50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-semibold">规格 / 加料</span>
              <button
                type="button"
                onClick={() => set("groups", [...f.groups, { name: "", required: true, multiple: false, choices: [{ name: "", price: "0" }] }])}
                className="text-sm text-orange-600"
              >
                + 添加规格组
              </button>
            </div>
            {f.groups.length === 0 && <p className="text-sm text-stone-400">如：份量(小份/大份)、辣度、加料等，可不设置。</p>}
            <div className="space-y-3">
              {f.groups.map((g, gi) => (
                <div key={gi} className="rounded-lg border border-stone-200 bg-white p-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <input value={g.name} onChange={(e) => updateGroup(gi, { name: e.target.value })} placeholder="规格组名，如 辣度" className="min-w-0 flex-1 rounded-lg border border-stone-200 px-3 py-1.5" />
                    <label className="flex items-center gap-1 text-sm">
                      <input type="checkbox" checked={g.required} onChange={(e) => updateGroup(gi, { required: e.target.checked })} />
                      必选
                    </label>
                    <label className="flex items-center gap-1 text-sm">
                      <input type="checkbox" checked={g.multiple} onChange={(e) => updateGroup(gi, { multiple: e.target.checked })} />
                      可多选
                    </label>
                    <button type="button" onClick={() => set("groups", f.groups.filter((_, i) => i !== gi))} className="text-sm text-red-500">
                      删除
                    </button>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {g.choices.map((c, ci) => (
                      <div key={ci} className="flex items-center gap-2">
                        <input value={c.name} onChange={(e) => updateChoice(gi, ci, { name: e.target.value })} placeholder="选项名" className="min-w-0 flex-1 rounded-lg border border-stone-200 px-3 py-1.5" />
                        <span className="text-sm text-stone-400">加价 ¥</span>
                        <input value={c.price} onChange={(e) => updateChoice(gi, ci, { price: e.target.value })} inputMode="decimal" className="w-20 rounded-lg border border-stone-200 px-2 py-1.5" />
                        <button
                          type="button"
                          onClick={() => updateGroup(gi, { choices: g.choices.filter((_, i) => i !== ci) })}
                          className="px-1 text-stone-400"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button type="button" onClick={() => updateGroup(gi, { choices: [...g.choices, { name: "", price: "0" }] })} className="text-sm text-orange-600">
                      + 添加选项
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 border-t border-stone-100 px-6 py-4">
          {error && <span className="flex-1 text-sm text-red-500">{error}</span>}
          <span className="flex-1" />
          <button onClick={onClose} className="rounded-full border border-stone-300 px-6 py-2.5 text-sm">
            取消
          </button>
          <button disabled={busy} onClick={save} className="rounded-full bg-orange-600 px-8 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
            {busy ? "保存中…" : "保存"}
          </button>
        </div>
      </div>
    </div>
  );
}
