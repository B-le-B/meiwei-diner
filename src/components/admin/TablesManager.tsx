"use client";

import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";

type Table = { id: number; code: string };

export default function TablesManager({ shopName = "美味小馆" }: { shopName?: string }) {
  const [tables, setTables] = useState<Table[] | null>(null);
  const [code, setCode] = useState("");
  const [originalOrigin, setOriginalOrigin] = useState("");
  /** 二维码里写入的地址，可由管理员手动覆盖（换域名 / 反向代理场景） */
  const [customOrigin, setCustomOrigin] = useState("");
  const [editingOrigin, setEditingOrigin] = useState(false);
  const [originDraft, setOriginDraft] = useState("");
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<Table | null>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/tables", { cache: "no-store" });
    if (res.ok) setTables(await res.json());
  }, []);

  useEffect(() => {
    const o = window.location.origin;
    setOriginalOrigin(o);
    const saved = localStorage.getItem("diner_qr_origin") || "";
    setCustomOrigin(saved);
    setOriginDraft(saved || o);
    load();
  }, [load]);

  const origin = customOrigin || originalOrigin;
  /** localhost 生成的二维码手机扫不到，单独提示 */
  const isLoopback = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(origin);

  function saveOrigin(value: string) {
    const v = value.trim().replace(/\/+$/, "");
    if (v && !/^https?:\/\/[^\s]+$/.test(v)) {
      toast("请输入完整地址，如 http://192.168.1.5:3000", "error");
      return;
    }
    if (v) localStorage.setItem("diner_qr_origin", v);
    else localStorage.removeItem("diner_qr_origin");
    setCustomOrigin(v);
    setOriginDraft(v || originalOrigin);
    setEditingOrigin(false);
    toast(v ? "已更新二维码地址" : "已恢复为当前访问地址", "success");
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/tables", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return setError(data.error || "添加失败");
    setCode("");
    toast(`已添加桌台 ${data.code}`, "success");
    load();
  }

  async function remove(t: Table) {
    setRemoving(null);
    const res = await fetch(`/api/admin/tables/${t.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast(data.error || "删除失败", "error");
      return;
    }
    toast(`已删除桌台 ${t.code}`, "success");
    load();
  }

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center gap-3">
        <form onSubmit={add} className="flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="新桌号，如 C1"
            maxLength={20}
            className="rounded-full border border-stone-200 bg-white px-4 py-2 outline-none focus:border-orange-400"
          />
          <button
            disabled={!code.trim()}
            className="rounded-full bg-orange-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            添加桌台
          </button>
        </form>
        <button onClick={() => window.print()} className="rounded-full bg-white px-5 py-2 text-sm text-stone-700">
          🖨️ 打印全部二维码
        </button>
        {error && <span className="text-sm text-red-500">{error}</span>}
      </div>
      <div className="no-print mb-4 space-y-2 rounded-2xl bg-white p-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-stone-500">二维码地址</span>
          {editingOrigin ? (
            <>
              <input
                autoFocus
                value={originDraft}
                onChange={(e) => setOriginDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    saveOrigin(originDraft);
                  }
                  if (e.key === "Escape") {
                    setOriginDraft(origin);
                    setEditingOrigin(false);
                  }
                }}
                placeholder="http://192.168.1.5:3000"
                className="min-w-0 flex-1 rounded-lg border border-stone-200 px-3 py-1.5 font-mono text-xs outline-none focus:border-orange-400"
              />
              <button onClick={() => saveOrigin(originDraft)} className="rounded-full bg-orange-600 px-4 py-1.5 text-xs font-semibold text-white">
                保存
              </button>
              <button
                onClick={() => {
                  setOriginDraft(originalOrigin);
                  setEditingOrigin(false);
                }}
                className="rounded-full bg-stone-100 px-4 py-1.5 text-xs text-stone-600"
              >
                取消
              </button>
            </>
          ) : (
            <>
              <code className="max-w-full truncate rounded-lg bg-stone-100 px-2 py-1 font-mono text-xs text-stone-700">{origin || "…"}</code>
              <button onClick={() => setEditingOrigin(true)} className="text-orange-600 underline-offset-2 hover:underline">
                修改
              </button>
              {customOrigin && (
                <button onClick={() => saveOrigin("")} className="text-stone-400 hover:underline">
                  恢复默认
                </button>
              )}
            </>
          )}
        </div>

        {isLoopback ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-red-600">
            ⚠ 当前地址是 <code className="font-mono">localhost</code>，手机无法访问，扫出来的二维码打不开。
            请用局域网 IP 打开本页（如 <code className="font-mono">http://你的电脑IP:3000/admin/tables</code>）再打印，
            或点上方「修改」直接填写对外地址。
          </p>
        ) : (
          <p className="text-xs text-stone-500">
            顾客扫码后会打开该地址并自动绑定桌号。请确保手机与本设备在同一网络，或改成对外可访问的域名。
          </p>
        )}
      </div>

      {!tables && <div className="h-40 animate-pulse rounded-2xl bg-white" />}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 print:grid-cols-3">
        {tables?.map((t) => {
          const url = `${origin}/?table=${encodeURIComponent(t.code)}`;
          return (
            <div key={t.id} className="break-inside-avoid rounded-2xl bg-white p-4 text-center">
              <div className="text-xl font-bold text-orange-600">{t.code} 桌</div>
              <div className="my-3 flex justify-center">{origin && <QRCodeSVG value={url} size={140} marginSize={1} />}</div>
              <p className="text-xs text-stone-400">扫码点餐 · {shopName}</p>
              <button onClick={() => setRemoving(t)} className="no-print mt-2 text-xs text-red-500">
                删除
              </button>
            </div>
          );
        })}
      </div>
      {tables && tables.length === 0 && (
        <p className="rounded-2xl bg-white p-10 text-center text-stone-400">还没有桌台</p>
      )}

      <ConfirmDialog
        open={!!removing}
        title={removing ? `删除桌台 ${removing.code}？` : ""}
        description="已打印的二维码将失效，历史订单不受影响。"
        confirmText="删除"
        danger
        onConfirm={() => removing && remove(removing)}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}