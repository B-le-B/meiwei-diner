import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * 每个测试文件使用独立的 PGlite 目录。
 * 必须在导入 @/db 之前调用（env 在模块加载时读取 DATABASE_DIR）。
 */
export function makeTempDatabase(prefix: string) {
  const dir = mkdtempSync(path.join(os.tmpdir(), `meiwei-${prefix}-`));
  process.env.DATABASE_DIR = dir;
  process.env.DATABASE_URL = "";
  process.env.DEMO_SEED = "0";
  process.env.AUTO_MIGRATE = "1";
  return {
    dir,
    cleanup() {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        /* Windows 上偶发文件占用，忽略 */
      }
    },
  };
}