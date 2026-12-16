"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Toast";

export default function AccountPanel({ username, role }: { username: string; role: "admin" | "staff" }) {
  const router = useRouter();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (next !== confirm) return setError("两次输入的新密码不一致");
    if (next.length < 8) return setError("密码至少 8 位");
    setBusy(true);
    const res = await fetch("/api/account/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: current, newPassword: next }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error || "修改失败");
    setCurrent("");
    setNext("");
    setConfirm("");
    toast("密码已更新", "success");
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/admin/login");
  }

  const input = "w-full rounded-xl border border-stone-200 px-4 py-2.5 outline-none focus:border-orange-400";

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-lg font-bold">我的账号</h1>
      <section className="mb-4 space-y-1 rounded-2xl bg-white p-4 text-sm">
        <div className="flex justify-between">
          <span className="text-stone-400">用户名</span>
          <span className="font-medium">{username}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-stone-400">角色</span>
          <span className="font-medium">{role === "admin" ? "管理员" : "店员"}</span>
        </div>
      </section>

      <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-4">
        <h2 className="font-semibold">修改密码</h2>
        <input
          type="password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          placeholder="当前密码"
          autoComplete="current-password"
          className={input}
        />
        <input
          type="password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          placeholder="新密码（至少 8 位）"
          autoComplete="new-password"
          className={input}
        />
        <input
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="再次输入新密码"
          autoComplete="new-password"
          className={input}
        />
        {error && <p className="text-sm text-red-500">{error}</p>}
        <button
          disabled={busy || !current || !next}
          className="w-full rounded-xl bg-orange-600 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy ? "保存中…" : "保存"}
        </button>
      </form>

      <button onClick={logout} className="mt-4 w-full rounded-xl bg-white py-3 text-sm text-stone-500">
        退出登录
      </button>
    </div>
  );
}