import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { categories, diningTables, dishes, staffAccounts } from "@/db/schema";
import type { OptionGroup } from "@/db/schema";
import { hashPassword, randomPassword } from "./password";

export type SeedOptions = {
  /** 是否写入演示菜单 / 桌台（默认真） */
  demoData?: boolean;
  /** 初始账号密码；不提供时随机生成并返回 */
  adminPassword?: string;
  staffPassword?: string;
};

export type SeedResult = {
  created: string[];
  generatedPasswords: { username: string; password: string }[];
};

/**
 * 幂等种子：已存在的记录不会被覆盖或重复插入。
 * 由 scripts/db.ts、自动初始化（DEMO_SEED=1）和测试调用。
 */
export async function seed(db: Db, options: SeedOptions = {}): Promise<SeedResult> {
  const { demoData = true, adminPassword, staffPassword } = options;
  const created: string[] = [];
  const generatedPasswords: SeedResult["generatedPasswords"] = [];

  const [accountCount] = await db.select({ n: sql<number>`count(*)::int` }).from(staffAccounts);
  if ((accountCount?.n ?? 0) === 0) {
    const adminPw = adminPassword || randomPassword();
    const staffPw = staffPassword || randomPassword();
    const hashes = await Promise.all([hashPassword(adminPw), hashPassword(staffPw)]);
    await db.insert(staffAccounts).values([
      { username: "admin", passwordHash: hashes[0], role: "admin" },
      { username: "staff", passwordHash: hashes[1], role: "staff" },
    ]);
    created.push("员工账号 admin / staff");
    generatedPasswords.push({ username: "admin", password: adminPw }, { username: "staff", password: staffPw });
  }

  if (!demoData) return { created, generatedPasswords };

  const [catCount] = await db.select({ n: sql<number>`count(*)::int` }).from(categories);
  const [tableCount] = await db.select({ n: sql<number>`count(*)::int` }).from(diningTables);

  if ((catCount?.n ?? 0) === 0) {
    const cats = await db
      .insert(categories)
      .values([
        { name: "招牌热菜", sort: 1 },
        { name: "爽口凉菜", sort: 2 },
        { name: "主食面点", sort: 3 },
        { name: "饮品", sort: 4 },
        { name: "甜点", sort: 5 },
      ])
      .returning();
    const id = (name: string) => cats.find((x) => x.name === name)!.id;

    const spice: OptionGroup = {
      name: "辣度",
      required: true,
      multiple: false,
      choices: [
        { name: "不辣", price: 0 },
        { name: "微辣", price: 0 },
        { name: "中辣", price: 0 },
        { name: "特辣", price: 0 },
      ],
    };
    const size: OptionGroup = {
      name: "份量",
      required: true,
      multiple: false,
      choices: [
        { name: "小份", price: 0 },
        { name: "大份", price: 800 },
      ],
    };

    await db.insert(dishes).values([
      { categoryId: id("招牌热菜"), name: "宫保鸡丁", description: "花生酥脆，鸡丁嫩滑，酸甜微辣", emoji: "🍗", price: 3800, optionGroups: [spice, size], sort: 1 },
      { categoryId: id("招牌热菜"), name: "麻婆豆腐", description: "川味经典，麻辣鲜香，下饭神器", emoji: "🌶️", price: 2800, optionGroups: [spice], sort: 2 },
      { categoryId: id("招牌热菜"), name: "红烧肉", description: "肥而不腻，入口即化", emoji: "🥩", price: 5800, stock: 20, sort: 3 },
      { categoryId: id("招牌热菜"), name: "清蒸鲈鱼", description: "鲜活鲈鱼，清蒸保留原味", emoji: "🐟", price: 6800, stock: 10, sort: 4 },
      { categoryId: id("招牌热菜"), name: "蒜蓉西兰花", description: "清脆爽口，蒜香浓郁", emoji: "🥦", price: 2200, sort: 5 },
      { categoryId: id("爽口凉菜"), name: "拍黄瓜", description: "清爽解腻，蒜香开胃", emoji: "🥒", price: 1200, sort: 1 },
      { categoryId: id("爽口凉菜"), name: "口水鸡", description: "麻辣红油，嫩滑鸡肉", emoji: "🍲", price: 3200, optionGroups: [spice], sort: 2 },
      { categoryId: id("主食面点"), name: "扬州炒饭", description: "粒粒分明，配料丰富", emoji: "🍚", price: 2200, optionGroups: [{ name: "加料", required: false, multiple: true, choices: [{ name: "加蛋", price: 300 }, { name: "加火腿", price: 500 }, { name: "加虾仁", price: 800 }] }], sort: 1 },
      { categoryId: id("主食面点"), name: "红烧牛肉面", description: "慢炖牛肉，汤头浓郁", emoji: "🍜", price: 3000, optionGroups: [spice, { name: "面条", required: true, multiple: false, choices: [{ name: "细面", price: 0 }, { name: "宽面", price: 0 }] }], sort: 2 },
      { categoryId: id("主食面点"), name: "小笼包(8只)", description: "皮薄汁多，鲜香四溢", emoji: "🥟", price: 2600, sort: 3 },
      { categoryId: id("饮品"), name: "鲜榨橙汁", description: "现榨现卖，无添加", emoji: "🍊", price: 1800, stock: 30, sort: 1 },
      { categoryId: id("饮品"), name: "柠檬红茶", description: "清爽解渴", emoji: "🍋", price: 1500, optionGroups: [{ name: "冰量", required: true, multiple: false, choices: [{ name: "正常冰", price: 0 }, { name: "少冰", price: 0 }, { name: "去冰", price: 0 }, { name: "热饮", price: 0 }] }, { name: "甜度", required: true, multiple: false, choices: [{ name: "全糖", price: 0 }, { name: "半糖", price: 0 }, { name: "无糖", price: 0 }] }], sort: 2 },
      { categoryId: id("饮品"), name: "可乐", description: "冰镇汽水", emoji: "🥤", price: 800, sort: 3 },
      { categoryId: id("甜点"), name: "杨枝甘露", description: "芒果西柚椰奶，清甜细腻", emoji: "🥭", price: 2400, stock: 15, sort: 1 },
      { categoryId: id("甜点"), name: "红豆双皮奶", description: "奶香浓郁，软糯香甜", emoji: "🍮", price: 1800, sort: 2 },
    ]);
    created.push("5 个分类 / 15 道菜品");
  }

  if ((tableCount?.n ?? 0) === 0) {
    await db.insert(diningTables).values(["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"].map((code) => ({ code })));
    created.push("8 个桌台");
  }

  return { created, generatedPasswords };
}

/** 确保指定用户名存在（测试 / 初始化用） */
export async function ensureAccount(db: Db, username: string, password: string, role: "admin" | "staff") {
  const [existing] = await db.select({ id: staffAccounts.id }).from(staffAccounts).where(eq(staffAccounts.username, username));
  if (existing) return existing.id;
  const [row] = await db
    .insert(staffAccounts)
    .values({ username, passwordHash: await hashPassword(password), role })
    .returning({ id: staffAccounts.id });
  return row.id;
}

/** 判断是否需要自动初始化 */
export async function isEmpty(db: Db): Promise<boolean> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(staffAccounts)
    .where(and(eq(staffAccounts.active, true)));
  return (row?.n ?? 0) === 0;
}