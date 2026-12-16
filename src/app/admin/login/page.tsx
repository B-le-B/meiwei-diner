"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "登录失败");
      setBusy(false);
      return;
    }
    router.replace("/admin/orders");
    router.refresh();
  }

  const input = "w-full rounded-xl border border-stone-200 px-4 py-3 outline-none focus:border-orange-400";

  return (
    <main className="grid min-h-screen place-items-center bg-stone-900 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-8 shadow-2xl">
        <div className="text-center">
          <div className="text-5xl">🍜</div>
          <h1 className="mt-2 text-xl font-bold">商家后台</h1>
          <p className="text-sm text-stone-400">美味小馆 · 点餐管理系统</p>
        </div>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="用户名"
          autoComplete="username"
          autoFocus
          maxLength={40}
          className={input}
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="密码"
          autoComplete="current-password"
          maxLength={128}
          className={input}
        />
        {error && <p className="text-sm text-red-500">{error}</p>}
        <button
          disabled={busy || !username || !password}
          className="w-full rounded-xl bg-orange-600 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy ? "登录中…" : "登录"}
        </button>
        <p className="text-center text-xs text-stone-400">
          首次使用请运行 <code className="rounded bg-stone-100 px-1">npm run db:seed</code> 创建账号
        </p>
        <Link href="/" className="block text-center text-sm text-orange-600">
          ← 返回顾客点餐页
        </Link>
      </form>
    </main>
  );
}