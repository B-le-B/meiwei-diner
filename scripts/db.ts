/**
 * 数据库维护脚本：
 *
 *   npm run db:migrate                 执行迁移
 *   npm run db:seed                    建表 + 初始账号 + 演示数据（幂等）
 *   npm run db:accounts                列出员工账号
 *   npm run db:reset-password <用户> [新密码]
 *                                      重置密码；不填新密码则随机生成并打印
 *
 * 未配置 DATABASE_URL 时操作内嵌 PGlite（data/pg），配置后操作真实 PostgreSQL。
 * 脚本显式控制种子，关闭应用层的 DEMO_SEED 自动初始化，避免重复输出。
 */
import "dotenv/config";

// 必须在加载 src/lib/env 之前设置（模块加载时读取）
process.env.DEMO_SEED = "0";

async function main() {
  const command = process.argv[2];
  const [{ seed }, { closeDb, getDb }, { runMigrations }, { env, databaseDirPath }] = await Promise.all([
    import("../src/lib/seed"),
    import("../src/db"),
    import("../src/db/migrate"),
    import("../src/lib/env"),
  ]);

  const db = await getDb();
  const target = env.databaseUrl
    ? `PostgreSQL (${env.databaseUrl.replace(/:\/\/[^@]+@/, "://***@")})`
    : `PGlite (${databaseDirPath()})`;

  if (command === "migrate") {
    await runMigrations(db);
    console.log(`✔ 迁移完成 → ${target}`);
  } else if (command === "seed") {
    await runMigrations(db);
    const result = await seed(db, {
      demoData: process.env.SEED_DEMO !== "0",
      adminPassword: process.env.SEED_ADMIN_PASSWORD,
      staffPassword: process.env.SEED_STAFF_PASSWORD,
    });
    console.log(`✔ 种子完成 → ${target}`);
    console.log(result.created.length ? `  写入：${result.created.join("、")}` : "  数据已存在，未做改动");
    if (result.generatedPasswords.length) {
      console.log("  初始账号（请登录后修改密码）：");
      for (const { username, password } of result.generatedPasswords) console.log(`    ${username} / ${password}`);
    }
  } else if (command === "accounts") {
    const [{ staffAccounts }, { asc }] = await Promise.all([import("../src/db/schema"), import("drizzle-orm")]);
    const rows = await db.select().from(staffAccounts).orderBy(asc(staffAccounts.id));
    console.log(`账号列表 → ${target}`);
    if (!rows.length) console.log("  （无账号，请先运行 npm run db:seed）");
    for (const r of rows) {
      const last = r.lastLoginAt ? r.lastLoginAt.toLocaleString("zh-CN") : "从未登录";
      console.log(`  ${r.username.padEnd(16)} ${r.role === "admin" ? "管理员" : "店员  "} ${r.active ? "启用" : "停用"}  最近登录：${last}`);
    }
  } else if (command === "reset-password") {
    const [{ staffAccounts }, { eq }, { hashPassword, randomPassword, validatePasswordStrength }] = await Promise.all([
      import("../src/db/schema"),
      import("drizzle-orm"),
      import("../src/lib/password"),
    ]);
    const username = process.argv[3];
    if (!username) {
      console.error("用法：tsx scripts/db.ts reset-password <用户名> [新密码]");
      process.exitCode = 1;
      await closeDb();
      return;
    }
    const password = process.argv[4] || randomPassword(14);
    const weak = validatePasswordStrength(password);
    if (weak) {
      console.error(`✘ ${weak}`);
      process.exitCode = 1;
      await closeDb();
      return;
    }
    const [row] = await db.select().from(staffAccounts).where(eq(staffAccounts.username, username));
    if (!row) {
      console.error(`✘ 账号「${username}」不存在，可用 npm run db:accounts 查看`);
      process.exitCode = 1;
      await closeDb();
      return;
    }
    await db.update(staffAccounts).set({ passwordHash: await hashPassword(password) }).where(eq(staffAccounts.id, row.id));
    console.log(`✔ 已重置「${username}」的密码（${row.active ? "启用中" : "账号当前为停用状态"}）`);
    if (!process.argv[4]) console.log(`  新密码：${password}`);
  } else {
    console.error("用法：tsx scripts/db.ts <migrate|seed|accounts|reset-password>");
    process.exitCode = 1;
  }
  await closeDb();
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});