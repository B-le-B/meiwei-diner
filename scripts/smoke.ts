/**
 * 端到端冒烟测试：对运行中的应用走 HTTP 全流程。
 *
 *   npm run dev            # 另一个终端
 *   SMOKE_USER=admin SMOKE_PASSWORD=... npm run smoke
 *
 * 覆盖：登录 → 菜单 → 下单 → SSE 事件 → 后台接单/出餐/完成 → 在线支付幂等 → 取消归还库存。
 * 会真实写入数据，建议只在 Demo 环境运行。
 */
import "dotenv/config";

const BASE = process.env.SMOKE_BASE || "http://localhost:3000";
const USERNAME = process.env.SMOKE_USER || "admin";
const PASSWORD = process.env.SMOKE_PASSWORD || "";

let failures = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "✔" : "✘"} ${name}${ok ? "" : `  ← ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
}

type Jar = { cookie: string };

function req(path: string, init: RequestInit = {}, jar?: Jar) {
  const headers = new Headers(init.headers);
  if (jar?.cookie) headers.set("Cookie", jar.cookie);
  headers.set("Origin", BASE);
  return fetch(`${BASE}${path}`, { ...init, headers });
}

async function json<T>(res: Response): Promise<T> {
  return (await res.json().catch(() => ({}))) as T;
}

async function main() {
  // ---------- 顾客端 ----------
  const menuRes = await req("/api/menu");
  const menu = await json<{
    categories: { id: number; dishes: { id: number; name: string; stock: number | null; price: number; optionGroups: unknown[] }[] }[];
    tables: string[];
  }>(menuRes);
  check("菜单可加载", menuRes.ok && menu.categories.length > 0, menu);
  if (!menu.categories.length) throw new Error("菜单为空，请先运行 npm run db:seed");

  const plain = menu.categories.flatMap((c) => c.dishes).find((d) => d.stock !== null && d.optionGroups.length === 0);
  const withOptions = menu.categories.flatMap((c) => c.dishes).find((d) => d.optionGroups.length > 0);
  if (!plain) throw new Error("演示数据里没有带库存的无规格菜品");
  const stockBefore = plain.stock!;

  const order = await req("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "pickup",
      phone: "13800138000",
      customerName: "冒烟测试",
      paymentMethod: "online",
      note: "少放辣",
      items: [{ dishId: plain.id, quantity: 2 }],
    }),
  });
  const orderBody = await json<{ id: string; no: number; total: number; paymentStatus: string; error?: string }>(order);
  check("堂食/自取下单成功", order.status === 201 && orderBody.paymentStatus === "unpaid", orderBody);

  const menuAfter = await json<typeof menu>(await req("/api/menu"));
  const stockAfter = menuAfter.categories.flatMap((c) => c.dishes).find((d) => d.id === plain.id)?.stock;
  check("下单扣减库存", stockAfter === stockBefore - 2, { stockBefore, stockAfter });

  // SSE：订阅后触发状态变更，应收到事件
  const sse = await req(`/api/orders/${orderBody.id}/stream`);
  check("顾客端 SSE 可连接", sse.ok && (sse.headers.get("content-type") || "").includes("text/event-stream"));
  const sseReader = sse.body?.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = "";
  const ssePromise = (async () => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline && sseReader) {
      const { value, done } = await sseReader.read();
      if (done) break;
      sseBuffer += decoder.decode(value);
      if (sseBuffer.includes("order:paid")) return true;
    }
    return false;
  })();

  // 规格校验：缺少必选规格应被拒绝
  if (withOptions) {
    const bad = await req("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "pickup", phone: "13800138000", items: [{ dishId: withOptions.id, quantity: 1 }] }),
    });
    check("缺少必选规格被拒绝", bad.status === 400, await json(bad));
  }

  // 在线支付 + 幂等
  const pay1 = await req(`/api/orders/${orderBody.id}/pay`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method: "online" }),
  });
  const payBody = await json<{ paymentStatus: string }>(pay1);
  check("在线支付成功", pay1.ok && payBody.paymentStatus === "paid", payBody);
  const pay2 = await req(`/api/orders/${orderBody.id}/pay`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method: "online" }),
  });
  check("重复支付幂等", pay2.ok && (await json<{ paymentStatus: string }>(pay2)).paymentStatus === "paid");

  check("顾客端收到支付 SSE 事件", await ssePromise, { sseBuffer: sseBuffer.slice(0, 200) });
  sseReader?.cancel();

  // ---------- 后台 ----------
  if (!PASSWORD) {
    console.log("ℹ 未提供 SMOKE_PASSWORD，跳过后台流程（先运行 db:seed / 查看控制台初始密码）");
    process.exit(failures ? 1 : 0);
  }

  const jar: Jar = { cookie: "" };
  const login = await req(
    "/api/auth/login",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: USERNAME, password: PASSWORD }) },
    jar,
  );
  jar.cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  check("后台登录成功", login.ok && !!jar.cookie, await json(login));

  const list = await json<{ orders: { id: string; status: string }[] }>(await req("/api/admin/orders?scope=active", {}, jar));
  check("后台能看到进行中订单", list.orders?.some((o) => o.id === orderBody.id), list);

  const patch = (body: unknown) =>
    req(
      `/api/admin/orders/${orderBody.id}`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
      jar,
    );

  const illegal = await patch({ status: "completed" });
  check("非法状态跳转被拒绝（pending → completed）", illegal.status === 409, await json(illegal));
  check("接单成功", (await patch({ status: "preparing" })).ok);
  check("出餐成功", (await json<{ status: string }>(await patch({ status: "ready" }))).status === "ready");
  const done = await json<{ status: string; paymentStatus: string }>(await patch({ status: "completed" }));
  check("完成订单", done.status === "completed" && done.paymentStatus === "paid", done);

  const after = await json<{ orders: { id: string; status: string }[] }>(
    await req("/api/admin/orders?scope=active", {}, jar),
  );
  check("完成后不再出现在进行中", !after.orders?.some((o) => o.id === orderBody.id));

  // 顾客取消 → 归还库存
  const cancelTarget = await req("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "pickup", phone: "13800138000", items: [{ dishId: plain.id, quantity: 1 }] }),
  });
  const ct = await json<{ id: string }>(cancelTarget);
  const cancelled = await req(`/api/orders/${ct.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "cancel" }),
  });
  check("顾客取消待接单订单", cancelled.ok, await json(cancelled));
  const finalMenu = await json<typeof menu>(await req("/api/menu"));
  const finalStock = finalMenu.categories.flatMap((c) => c.dishes).find((d) => d.id === plain.id)?.stock;
  check("取消归还库存", finalStock === stockAfter, { stockAfter, finalStock });

  // 报表
  const report = await json<{ today: { orders: number }; payments: { count: number } }>(
    await req("/api/admin/reports", {}, jar),
  );
  check("报表可加载且含支付流水", report.today?.orders >= 1 && report.payments?.count >= 1, report);

  // 小票页
  const ticket = await req(`/admin/orders/${orderBody.id}/ticket`, {}, jar);
  const ticketHtml = await ticket.text();
  check("小票页可渲染", ticket.ok && /美味小馆/.test(ticketHtml) && ticketHtml.includes("合计"));

  console.log(failures ? `\n${failures} 项失败` : "\n全部通过");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});