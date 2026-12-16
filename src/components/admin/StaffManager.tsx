"use client";

import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog, PromptDialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";

type Staff = {
  id: number;
  username: string;
  role: "admin" | "staff";
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
};

type Dialog =
  | { kind: "create" }
  | { kind: "reset"; staff: Staff }
  | { kind: "toggle"; staff: Staff }
  | { kind: "role"; staff: Staff }
  | null;

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "操作失败");
  return data;
}

export default function StaffManager() {
  const [list, setList] = useState<Staff[] | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/staff", { cache: "no-store" });
    if (res.ok) setList(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn();
      await load();
      toast(ok, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "操作失败", "error");
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-bold">员工账号</h1>
        <button
          onClick={() => setDialog({ kind: "create" })}
          className="rounded-full bg-orange-600 px-5 py-2 text-sm font-semibold text-white"
        >
          + 新增员工
        </button>
      </div>
      <p className="mb-4 text-sm text-stone-500">
        店员只能访问订单与后厨；管理员可管理菜单、桌台、报表和账号。停用或改角色会在该员工下一次请求时立即生效。
      </p>

      {!list && <div className="h-40 animate-pulse rounded-2xl bg-white" />}

      <div className="space-y-2">
        {list?.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{s.username}</span>
                <span
                  className={`rounded px-1.5 text-xs ${
                    s.role === "admin" ? "bg-orange-100 text-orange-700" : "bg-stone-100 text-stone-500"
                  }`}
                >
                  {s.role === "admin" ? "管理员" : "店员"}
                </span>
                {!s.active && <span className="rounded bg-red-50 px-1.5 text-xs text-red-500">已停用</span>}
              </div>
              <div className="text-xs text-stone-400">
                创建于 {new Date(s.createdAt).toLocaleDateString("zh-CN")}
                {s.lastLoginAt && ` · 最近登录 ${new Date(s.lastLoginAt).toLocaleString("zh-CN")}`}
              </div>
            </div>
            <button onClick={() => setDialog({ kind: "reset", staff: s })} className="text-sm text-blue-600">
              重置密码
            </button>
            <button
              onClick={() => setDialog({ kind: "role", staff: s })}
              className="text-sm text-stone-500"
              disabled={s.role === "admin" && !s.active}
            >
              {s.role === "admin" ? "设为店员" : "设为管理员"}
            </button>
            <button
              onClick={() => setDialog({ kind: "toggle", staff: s })}
              className={`text-sm ${s.active ? "text-red-500" : "text-green-600"}`}
            >
              {s.active ? "停用" : "启用"}
            </button>
          </div>
        ))}
      </div>

      {dialog?.kind === "create" && (
        <CreateStaff
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            load();
          }}
        />
      )}

      <PromptDialog
        open={dialog?.kind === "reset"}
        title={dialog?.kind === "reset" ? `重置「${dialog.staff.username}」的密码` : ""}
        label="新密码（至少 8 位）"
        confirmText="重置"
        onSubmit={(password) => {
          if (dialog?.kind !== "reset") return;
          const { staff } = dialog;
          setDialog(null);
          void run(() => call(`/api/admin/staff/${staff.id}`, "PATCH", { password }), "密码已重置");
        }}
        onClose={() => setDialog(null)}
      />

      <ConfirmDialog
        open={dialog?.kind === "toggle"}
        title={
          dialog?.kind === "toggle"
            ? dialog.staff.active
              ? `停用「${dialog.staff.username}」？`
              : `启用「${dialog.staff.username}」？`
            : ""
        }
        description={dialog?.kind === "toggle" && dialog.staff.active ? "该员工将无法继续登录，已有会话立即失效。" : undefined}
        confirmText={dialog?.kind === "toggle" && dialog.staff.active ? "停用" : "启用"}
        danger={dialog?.kind === "toggle" && dialog.staff.active}
        onConfirm={() => {
          if (dialog?.kind !== "toggle") return;
          const { staff } = dialog;
          setDialog(null);
          void run(() => call(`/api/admin/staff/${staff.id}`, "PATCH", { active: !staff.active }), "已更新");
        }}
        onClose={() => setDialog(null)}
      />

      <ConfirmDialog
        open={dialog?.kind === "role"}
        title={dialog?.kind === "role" ? `将「${dialog.staff.username}」设为${dialog.staff.role === "admin" ? "店员" : "管理员"}？` : ""}
        description={dialog?.kind === "role" && dialog.staff.role === "admin" ? "管理员权限包括菜单、桌台、报表和账号管理。" : undefined}
        confirmText="确定"
        onConfirm={() => {
          if (dialog?.kind !== "role") return;
          const { staff } = dialog;
          setDialog(null);
          void run(
            () => call(`/api/admin/staff/${staff.id}`, "PATCH", { role: staff.role === "admin" ? "staff" : "admin" }),
            "角色已更新",
          );
        }}
        onClose={() => setDialog(null)}
      />
    </div>
  );
}

function CreateStaff({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"staff" | "admin">("staff");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await call("/api/admin/staff", "POST", { username, password, role });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "创建失败");
      setBusy(false);
    }
  }

  const input = "w-full rounded-xl border border-stone-200 px-4 py-2.5 outline-none focus:border-orange-400";

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm space-y-3 rounded-3xl bg-white p-5">
        <h3 className="text-lg font-bold">新增员工</h3>
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="用户名" maxLength={40} className={input} />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="初始密码（至少 8 位）"
          maxLength={128}
          className={input}
        />
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["staff", "店员"],
              ["admin", "管理员"],
            ] as const
          ).map(([k, v]) => (
            <button
              key={k}
              onClick={() => setRole(k)}
              className={`rounded-xl border py-2 text-sm ${
                role === k ? "border-orange-500 bg-orange-50 font-semibold text-orange-600" : "border-stone-200 text-stone-600"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
        {error && <p className="text-sm text-red-500">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="rounded-xl bg-stone-100 px-4 py-2.5 text-sm font-semibold text-stone-600">
            取消
          </button>
          <button
            disabled={busy || !username || !password}
            onClick={submit}
            className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "创建中…" : "创建"}
          </button>
        </div>
      </div>
    </div>
  );
}