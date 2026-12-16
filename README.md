# 美味小馆 · 扫码点餐系统

单店餐饮点餐系统：顾客扫码点餐 / 到店自取 / 外卖下单，商家后台接单、后厨看板、菜单与桌台管理、经营报表。

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · PostgreSQL + Drizzle ORM

---

## 快速开始（零安装）

本机不需要安装 PostgreSQL —— 未配置 `DATABASE_URL` 时应用使用内嵌的
[PGlite](https://pglite.dev/)（WASM 版真实 PostgreSQL），数据落盘到 `data/pg`，
SQL 方言、schema、迁移文件与线上完全一致。

```powershell
npm install
npm run dev
```

首次启动会自动建表并写入演示数据，**初始账号密码会打印在控制台**：

```
[demo] 初始账号 admin 密码：xxxxxxxx（登录后请立即修改）
[demo] 初始账号 staff 密码：xxxxxxxx（登录后请立即修改）
```

- 顾客端：<http://localhost:3000/> （带桌号：`/?table=A1`）
- 商家后台：<http://localhost:3000/admin>
- 健康检查：<http://localhost:3000/api/health>

> 忘记密码？重置即可（不会清空数据）：
>
> ```powershell
> npm run db:accounts                          # 查看有哪些账号
> npm run db:reset-password -- admin           # 随机生成新密码并打印
> npm run db:reset-password -- admin 我的新密码  # 或指定新密码（至少 8 位）
> ```
>
> 也可以直接删除 `data/` 目录重启，让应用重新初始化（**会清空全部数据**）。

---

## 接入真实 PostgreSQL

只需设置 `DATABASE_URL`，代码路径自动切换为 `node-postgres`：

```powershell
copy .env.example .env
# 编辑 .env，填写 DATABASE_URL 和 SESSION_SECRET
npm run db:migrate
npm run db:seed
npm run dev
```

| 变量 | 说明 | 必需 |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL 连接串；不设置则使用 PGlite | 生产必需 |
| `DATABASE_DIR` | PGlite 数据目录，默认 `data/pg` | 否 |
| `SHOP_TIMEZONE` | 门店时区的**部署默认值**（IANA，如 `Asia/Shanghai`）。后台「店铺设置 → 营业时间 → 门店时区」可随时改，优先级高于此变量；两者都没设时用服务器本机时区 | 否 |
| `SESSION_SECRET` | 会话签名密钥，**生产环境至少 32 字符** | 生产必需 |
| `DEMO_SEED` | `1` 首次启动写入演示数据；生产应设为 `0` | 否 |
| `SEED_ADMIN_PASSWORD` / `SEED_STAFF_PASSWORD` | `db:seed` 建账号时的初始密码；不填则随机生成并打印 | 否 |
| `SEED_DEMO` | `0` 时 `db:seed` 只建账号不写演示菜品 | 否 |
| `AUTO_MIGRATE` | 启动时自动迁移；PGlite 下默认 `1`，连接真实 PostgreSQL 时默认 `0` | 否 |
| `UPLOAD_DIR` | 菜品图片本地存储目录，默认 `data/uploads`，通过 `/uploads/<文件名>` 访问 | 否 |

生成密钥：`openssl rand -hex 32`

---

## 常用命令

```powershell
npm run dev          # 开发
npm run build        # 生产构建
npm run start        # 生产运行
npm test             # 单元 + 集成测试（PGlite，无需外部数据库）
npm run lint
npm run typecheck
npm run db:generate  # schema 改动后生成迁移文件
npm run db:migrate   # 执行迁移
npm run db:seed      # 建账号 / 写入演示数据（幂等）
npm run db:accounts  # 列出员工账号与状态
npm run db:reset-password -- <用户名> [新密码]   # 重置密码（不填则随机生成）
npm run db:studio    # Drizzle Studio（需要 DATABASE_URL）
npm run smoke        # 端到端冒烟测试（应用需已运行）
```

冒烟测试会对运行中的应用走完整业务链路（下单 → SSE → 接单/出餐/完成 → 支付幂等 → 取消归还库存 → 报表 → 小票），会真实写入数据：

```powershell
# 只跑顾客端
npm run smoke
# 连后台流程一起跑（密码见首次启动控制台）
$env:SMOKE_PASSWORD="初始密码"; npm run smoke
```

---

## 架构说明

```
src/
├─ app/
│  ├─ page.tsx                    顾客菜单（?table=A1 扫码带桌号）
│  ├─ orders/                     我的订单（本机记录）
│  ├─ order/[id]/                 订单详情 + 实时进度 + 在线支付
│  ├─ admin/                      商家后台
│  │  ├─ login/                   登录
│  │  ├─ (panel)/orders|kitchen|menu|tables|reports|staff|account
│  │  └─ orders/[id]/ticket/      58mm 小票打印（不套导航）
│  └─ api/                        路由处理器
├─ components/{customer,admin,ui}
├─ db/                            schema / 双驱动连接 / 迁移
└─ lib/                           auth / 状态机 / 限流 / 事件总线 / 工具
drizzle/                          SQL 迁移文件（与线上共用）
scripts/db.ts                     migrate / seed 脚本
tests/                            Vitest 单元与集成测试
```

### 数据库双驱动

`src/db/index.ts` 的 `getDb()`：

- `DATABASE_URL` 有值 → `node-postgres` + `drizzle-orm/node-postgres`
- 无值 → `@electric-sql/pglite` + `drizzle-orm/pglite`

两者共用 `src/db/schema.ts` 与 `drizzle/*.sql`。新增表：改 schema → `npm run db:generate` → 提交迁移文件。

### 鉴权

- 员工账号存在 `staff_accounts` 表，密码用 `node:crypto` scrypt 加盐哈希。
- 会话 Cookie：`HMAC-SHA256(staffId.exp)`，生产环境使用 `__Host-` 前缀 + `Secure`。
- 每次请求回查账号，**停用 / 改角色立即生效**。
- 登录限流：单 IP 每分钟 10 次 / 每小时 30 次，单用户名每分钟 5 次。
- 写接口做同源校验（`assertSameOrigin`）+ JSON-only + `SameSite=Lax`。

### 订单状态机

唯一真源在 `src/lib/orderState.ts`：

```
商家：pending → preparing | cancelled
      preparing → ready | cancelled
      ready → completed
顾客：pending → cancelled
completed / cancelled 为终态
```

所有状态变更在带 `SELECT … FOR UPDATE` 的事务里执行，取消时归还库存；已收款订单必须先退款才能取消。

### 支付

- 渠道：`cash` 到店付款 / `wechat` 微信 / `alipay` 支付宝 / `card` 银行卡 / `applepay` / `googlepay`，在后台「店铺 → 支付方式」逐个开关。
- 每个渠道可选接入方式：`manual` 到店收款 / `simulated` 模拟支付 / `qrcode` 商家收款码 / `gateway` 第三方网关。
- 收款与退款都写入 `payments` 流水表（`kind = payment | refund`），`/api/orders/[id]/pay` 幂等。
- 完成订单视为已收款（餐饮习惯），自动补一笔 `cashier` 流水；已收款订单须先退款才能取消。
- 接入真实网关时，在 `POST /api/orders/[id]/pay` 调用网关下单并返回 `redirectUrl`，回调里调 `recordPayment` 即可。

### 实时推送

- `src/lib/bus.ts` 进程内事件总线；`/api/admin/orders/stream` 与 `/api/orders/[id]/stream` 用 SSE 推送。
- 前端 `useEventStream` 连接失败会指数退避重连，连续失败 3 次降级为轮询；界面右上角显示"实时更新 / 轮询模式"。
- **多实例部署时**把 `src/lib/bus.ts` 换成 Redis pub/sub（接口只有 `publish` / `subscribe`），SSE 路由无需改动。

---

## 部署

### Docker Compose（推荐）

```powershell
# 创建 .env 并设置 SESSION_SECRET / POSTGRES_PASSWORD
docker compose up -d --build
```

`migrate` 服务会在应用启动前执行迁移与 `db:seed`（只建账号，除非 `SEED_DEMO=1`）。
初始密码见 `migrate` 服务日志：`docker compose logs migrate`。

### 其他平台

- 应用是标准 Next.js standalone 产物（`output: "standalone"`），可直接部署。
- **必须外置 PostgreSQL**：PGlite 只适合本地 Demo，不能用于多实例 / 无状态部署。
- 反向代理需透传 `X-Forwarded-For`（限流用），并确保 SSE 不被缓冲（已返回 `X-Accel-Buffering: no`）。

### 上线前检查清单

- [ ] `SESSION_SECRET` 已设置为 32 字符以上随机值
- [ ] `DEMO_SEED=0`，演示数据未写入生产
- [ ] 初始账号密码已修改（后台「账号」页）
- [ ] 数据库已配置定时备份
- [ ] `data/uploads`（或用 `UPLOAD_DIR` 指定的目录）已挂载持久卷并纳入备份
- [ ] 站点启用 HTTPS

---

## 测试

```powershell
npm test
```

- `tests/unit.test.ts`：状态机、菜品校验、密码哈希、限流、金额格式化
- `tests/orders.integration.test.ts`：PGlite 上真实建表 + 种子，覆盖下单扣库存、库存不足回滚、取消归还、规格加价、支付幂等、事件发布
- `tests/auth.test.ts`：令牌签名/篡改、账号登录、停用、员工管理权限

CI（`.github/workflows/ci.yml`）会跑 lint / typecheck / test，并用真实 PostgreSQL 验证迁移与种子。

---

## 已知边界（后续迭代方向）

- 支付渠道齐全，但**未对接真实网关**：模拟支付 / 收款码可用，第三方网关只预留了 `redirectUrl` 入口（需商户号与回调验签）。
- 实时总线为单进程实现，多实例需换 Redis。
- 菜品图片存在本地磁盘（`UPLOAD_DIR`），多实例 / 容器化部署需挂共享卷或改用对象存储；没有图片裁剪与压缩。
- 无短信/取餐通知、无多门店多租户。
- 顾客订单记录存在浏览器 localStorage；清缓存或换设备后需凭订单页链接访问。
- 限流为进程内计数，多实例部署时按实例计算。

## 文档

- [部署与使用教程](docs/部署与使用教程.md)：三种部署方式、顾客端与后台操作说明、备份升级与常见问题。