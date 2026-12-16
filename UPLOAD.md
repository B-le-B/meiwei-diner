# 上传到 GitHub 前的说明

这个文件夹（`github-upload/`）是**可以直接上传到 GitHub 的完整项目**。
除特别说明外，这里的内容与主项目完全一致（已验证：`npm ci` → 构建 → 运行 → 123 项测试全部通过）。

---

## 一、必须上传的文件（已在文件夹内）

```
github-upload/
├── .github/workflows/ci.yml     # CI（GitHub Actions 自动跑 lint/类型检查/测试）
├── .env.example                 # 环境变量模板（不含任何真实密码）
├── .gitignore                   # 忽略规则（保证 data/、.env、node_modules 不会被上传）
├── Dockerfile                   # Docker 构建
├── docker-compose.yml           # 一键部署（应用 + PostgreSQL）
├── drizzle.config.ts            # 数据库迁移生成配置
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── package-lock.json            # 锁版本，部署时 npm ci 依赖它
├── postcss.config.mjs
├── tsconfig.json
├── vitest.config.ts
├── README.md                    # 项目说明
├── docs/部署与使用教程.md        # 部署与使用教程
├── public/sw.js                 # Service Worker
├── scripts/
│   ├── db.ts                    # 迁移 / 种子 / 重置密码
│   └── smoke.ts                 # 冒烟测试
├── drizzle/                     # 数据库迁移 SQL（6 个文件，必须上传）
│   ├── 0000_*.sql ... 0005_*.sql
│   └── meta/                    # 迁移快照与日志（必须上传）
├── src/                         # 全部源码（103 个文件）
└── tests/                       # 测试（10 个文件）
```

**关键点：**

- `drizzle/` **必须完整上传**（含 `meta/` 子目录）。少了迁移文件，VPS 上 `npm run db:migrate` 会失败。
- `package-lock.json` **必须上传**。`Dockerfile` 用的是 `npm ci`，它严格要求 lock 文件。
- `public/sw.js` 必须上传，否则 PWA 功能缺失。

---

## 二、刻意**没有**放进来的东西（不要上传）

| 没放进来 | 原因 |
| --- | --- |
| `node_modules/` | 依赖包，VPS 上用 `npm ci` 重新安装 |
| `.next/` | 构建产物，VPS 上 `npm run build` 重新生成 |
| `data/` | 本地数据库与上传的图片，属于运行时数据，不能进仓库 |
| `.env` | **含真实密码**，绝不入库（本项目当前也没有这个文件） |
| `密码.txt` | **含真实账号密码**，绝不能上传 |
| `.claude/` | 本地编辑器/工具配置，与项目无关 |
| `tsconfig.tsbuildinfo` | 类型检查缓存 |
| `docs/*.docx`、`docs/~$*.docx` | Word 版教程与 Word 临时文件；仓库里保留 Markdown 版即可 |
| `data/pg.corrupt-20261215/` | 损坏的本地数据库备份 |

> `.gitignore` 已经覆盖了这些规则。即使你从主项目直接 `git add .`，这些文件也会被自动排除——但 `密码.txt` 不在忽略列表里，**请务必确认它不进仓库**。

---

## 三、上传步骤

### 方式 A：直接用这个文件夹当仓库（推荐）

```powershell
cd github-upload

git init
git add .
git commit -m "初始提交：美味小馆扫码点餐系统"

# 在 GitHub 上新建仓库后，复制它给你的地址替换下面这行
git remote add origin https://github.com/你的用户名/meiwei-diner.git
git branch -M main
git push -u origin main
```

### 方式 B：先检查再上传（更稳妥）

```powershell
cd github-upload
git init
git add .
git status
```

**仔细看 `git status` 的输出**，确认列表里没有：`密码.txt`、`.env`、`data/`、`node_modules/`、`.next/`。
确认无误后再 commit 和 push。

---

## 四、上传后、在 VPS 上部署前

1. 在 VPS 上克隆仓库：
   ```bash
   git clone https://github.com/你的用户名/meiwei-diner.git /opt/meiwei
   cd /opt/meiwei
   ```

2. **创建 `.env`（这一步在 VPS 上做，不要提交到仓库）**：
   ```bash
   cp .env.example .env
   nano .env
   ```
   按 [docs/部署与使用教程.md](docs/部署与使用教程.md) 的「C. 独立服务器」章节填好 5 个关键变量：
   ```ini
   DATABASE_URL=postgresql://meiwei:数据库密码@127.0.0.1:5432/meiwei
   SESSION_SECRET=32位以上随机串
   SHOP_TIMEZONE=Asia/Shanghai
   DEMO_SEED=0
   NODE_ENV=production
   ```

   > `SHOP_TIMEZONE` 只是部署时的**初始默认值**。启动后进后台
   > 「店铺 → 营业时间 → 门店时区」选一下具体时区即可，以后换时区、换服务器都不用再改 `.env`。

3. 继续按教程走：建库 → `npm ci` → `npm run db:migrate` → `npm run db:seed` → `npm run build` → 启动。

---

## 五、仓库私有还是公开？

**建议设为私有仓库（Private）**。理由：

- 项目里没有密钥，但业务代码、后台结构属于商业信息
- 公开仓库容易被扫描工具爬取，将来若不小心提交了 `.env` 会立刻泄露
- 私有仓库对个人账号完全免费，VPS 拉取时用 SSH key 或 Personal Access Token 即可

如果确实要公开，请再确认一遍：`git log --all --full-history -- .env 密码.txt` 没有任何输出。

---

## 六、验证清单（上传前逐项确认）

- [ ] `github-upload/` 里没有 `node_modules`、`.next`、`data`
- [ ] 没有 `.env` 文件，只有 `.env.example`
- [ ] 没有 `密码.txt`
- [ ] `drizzle/` 包含 6 个 `.sql` 文件 + `meta/` 目录
- [ ] `package-lock.json` 存在
- [ ] `git status` 的输出里没有上述敏感文件
- [ ] GitHub 仓库已设为 Private