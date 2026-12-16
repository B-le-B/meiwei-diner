import { getDb } from "@/db";
import type { BusinessHours, ShopContact } from "@/db/schema";
import { assertSameOrigin, guard } from "@/lib/auth";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";
import { isValidTimeZone } from "@/lib/businessHours";
import { getShop, updateShop, type Shop } from "@/lib/shop";
import { sanitizeTheme } from "@/lib/theme";
import { DEFAULT_PAYMENT_CONFIG, DEFAULT_THEME } from "@/db/schema";
import { sanitizePaymentConfig } from "@/lib/payment";

export const dynamic = "force-dynamic";

/** 校验并规范化营业时间 */
function parseHours(raw: unknown): BusinessHours {
  if (!Array.isArray(raw)) throw new OrderError("营业时间格式不正确");
  if (raw.length > 7) throw new OrderError("营业时段过多");
  return raw.map((s) => {
    const seg = s as Record<string, unknown>;
    const open = String(seg.open ?? "").trim();
    const close = String(seg.close ?? "").trim();
    const re = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!re.test(open) || !re.test(close)) throw new OrderError("营业时间需为 HH:mm 格式");
    if (open === close) throw new OrderError("开门与关门时间不能相同");
    const days = Array.isArray(seg.days)
      ? [...new Set(seg.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
      : [];
    return { days: days as BusinessHours[number]["days"], open, close };
  });
}

/** 校验并规范化联系方式 */
function parseContacts(raw: unknown): ShopContact[] {
  if (!Array.isArray(raw)) throw new OrderError("联系方式格式不正确");
  if (raw.length > 8) throw new OrderError("联系方式最多 8 项");
  const KINDS = ["phone", "wechat", "whatsapp", "email", "line", "custom"];
  return raw.map((c) => {
    const item = c as Record<string, unknown>;
    const kind = String(item.kind ?? "custom");
    if (!KINDS.includes(kind)) throw new OrderError("联系方式类型不正确");
    const value = String(item.value ?? "").trim().slice(0, 100);
    const qrUrl = String(item.qrUrl ?? "").trim().slice(0, 500);
    if (qrUrl && !/^(https?:\/\/|\/)/.test(qrUrl)) throw new OrderError("二维码地址需以 http(s):// 或 / 开头");
    return {
      kind: kind as ShopContact["kind"],
      label: String(item.label ?? "").trim().slice(0, 20),
      value,
      qrUrl,
    };
  });
}

export async function GET() {
  const denied = await guard("admin");
  if (denied) return denied;
  const db = await getDb();
  return json(await getShop(db));
}

export async function PATCH(req: Request) {
  const denied = await guard("admin");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;

    const body = await readJson<Record<string, unknown>>(req, 64 * 1024);
    const patch: Partial<Shop> = {};

    const text = (key: keyof Shop, max: number, required = false) => {
      if (body[key] === undefined) return;
      const v = String(body[key]).trim().slice(0, max);
      if (required && !v) throw new OrderError(`${key === "name" ? "店铺名称" : key} 不能为空`);
      (patch as Record<string, unknown>)[key] = v;
    };

    text("name", 30, true);
    text("tagline", 60);
    text("address", 100);
    text("phone", 30);
    text("closedNote", 60);

    // 门店时区：空串表示跟随环境变量 / 本机时区；非空必须是运行时认识的 IANA 名称
    if (body.timeZone !== undefined) {
      const tz = String(body.timeZone).trim().slice(0, 64);
      if (tz && !isValidTimeZone(tz)) throw new OrderError("时区名称不正确，例如 Asia/Shanghai");
      patch.timeZone = tz;
    }

    if (body.logoUrl !== undefined) {
      const url = String(body.logoUrl).trim().slice(0, 500);
      if (url && !/^(https?:\/\/|\/)/.test(url)) throw new OrderError("Logo 地址需以 http(s):// 或 / 开头");
      patch.logoUrl = url;
    }
    if (body.mapUrl !== undefined) {
      const url = String(body.mapUrl).trim().slice(0, 500);
      if (url && !/^https?:\/\//.test(url)) throw new OrderError("导航链接需以 http:// 或 https:// 开头");
      patch.mapUrl = url;
    }
    if (body.manuallyClosed !== undefined) patch.manuallyClosed = Boolean(body.manuallyClosed);
    if (body.businessHours !== undefined) patch.businessHours = parseHours(body.businessHours);
    if (body.contacts !== undefined) patch.contacts = parseContacts(body.contacts);
    if (body.theme !== undefined) {
      try {
        patch.theme = sanitizeTheme(body.theme, DEFAULT_THEME);
      } catch (e) {
        throw new OrderError(e instanceof Error ? e.message : "主题配置不正确");
      }
    }
    if (body.paymentConfig !== undefined) {
      try {
        patch.paymentConfig = sanitizePaymentConfig(body.paymentConfig, DEFAULT_PAYMENT_CONFIG);
      } catch (e) {
        throw new OrderError(e instanceof Error ? e.message : "支付配置不正确");
      }
    }

    if (!Object.keys(patch).length) throw new OrderError("无更新内容");

    const db = await getDb();
    return json(await updateShop(db, patch));
  } catch (e) {
    return errorResponse(e);
  }
}