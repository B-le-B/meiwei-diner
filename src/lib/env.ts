/**
 * 集中读取环境变量并做基本校验。
 *
 * 数据库驱动二选一：
 * - DATABASE_URL      → 连接真实 PostgreSQL（线上 / docker compose）
 * - 无 DATABASE_URL   → 使用内嵌 PGlite（零安装 Demo，数据落盘到 DATABASE_DIR）
 */
import path from "node:path";

function bool(v: string | undefined): boolean {
  return v === "1" || v === "true" || v === "yes";
}

const DEV_SECRET = "dev-secret-change-me-please";

export const isProduction = process.env.NODE_ENV === "production";

export const env = {
  /** 真实 PostgreSQL 连接串；为空则走 PGlite */
  databaseUrl: process.env.DATABASE_URL?.trim() || "",
  /** PGlite 数据目录（相对项目根目录） */
  databaseDir: process.env.DATABASE_DIR?.trim() || "data/pg",
  /** Demo 模式：首次启动时自动灌入演示数据。默认仅在内嵌 PGlite 下开启 */
  demo: process.env.DEMO_SEED !== undefined ? bool(process.env.DEMO_SEED) : !isProduction && !process.env.DATABASE_URL?.trim(),
  /**
   * 门店所在时区（IANA 名称，如 Asia/Shanghai）。
   * 留空则用运行环境本机时区。服务器不在门店当地时务必显式设置，
   * 否则营业时间判定会按服务器时区算错。
   */
  shopTimeZone: process.env.SHOP_TIMEZONE?.trim() || "",
  /** 会话签名密钥 */
  sessionSecret: process.env.SESSION_SECRET?.trim() || "",
  /** 项目根目录 */
  root: process.cwd(),
  /**
   * 启动时自动执行迁移。
   * 内嵌 PGlite（Demo）默认开启；连接真实 PostgreSQL 时默认关闭，
   * 由部署流程（docker compose 的 migrate 服务 / CI）显式执行，避免多实例并发迁移。
   * 如需单实例自动迁移可设置 AUTO_MIGRATE=1。
   */
  autoMigrate:
    process.env.AUTO_MIGRATE !== undefined
      ? bool(process.env.AUTO_MIGRATE)
      : !process.env.DATABASE_URL?.trim(),
};

export function databaseDirPath(dir = env.databaseDir): string {
  return path.isAbsolute(dir) ? dir : path.join(/*turbopackIgnore: true*/ env.root, dir);
}

/**
 * 常见的占位 / 示例密钥，绝不能用于生产。
 * 这些串被写在文档和 .env.example 里，任何人都知道，
 * 一旦被复制成真实的 SESSION_SECRET，攻击者就能伪造管理员登录态。
 */
const PLACEHOLDER_SECRETS = [
  DEV_SECRET,
  "please-change-me-to-a-32-chars-random-string",
  "your-secret-here",
  "changeme",
];

function isPlaceholderSecret(v: string): boolean {
  const lower = v.toLowerCase();
  return PLACEHOLDER_SECRETS.some((p) => lower === p.toLowerCase()) || lower.includes("change-me") || lower.includes("changeme");
}

/** 会话密钥是否可用（生产环境要求足够长且不是占位串） */
export function isValidSessionSecret(v: string): boolean {
  return !!v && v.length >= 32 && !isPlaceholderSecret(v);
}

/** 获取会话密钥。生产环境必须显式配置，且不能是默认值或示例占位串。 */
export function getSessionSecret(): string {
  if (isProduction) {
    if (!isValidSessionSecret(env.sessionSecret)) {
      throw new Error(
        "生产环境必须设置 SESSION_SECRET，且不能是示例占位串（长度 ≥ 32 的随机字符串），可通过 `openssl rand -hex 32` 生成",
      );
    }
    return env.sessionSecret;
  }
  return env.sessionSecret || DEV_SECRET;
}

/** 校验所有关键配置，返回错误列表（供启动自检 / 测试使用） */
export function validateEnv(): string[] {
  const errors: string[] = [];
  if (isProduction && !isValidSessionSecret(env.sessionSecret)) {
    errors.push("SESSION_SECRET 缺失、过短（要求 ≥ 32 字符）或仍是示例占位串");
  }
  if (env.databaseUrl && !/^postgres(ql)?:\/\//.test(env.databaseUrl)) {
    errors.push("DATABASE_URL 必须以 postgres:// 或 postgresql:// 开头");
  }
  return errors;
}