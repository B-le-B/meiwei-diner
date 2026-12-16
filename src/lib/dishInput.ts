import type { OptionGroup } from "@/db/schema";

export type DishPatch = {
  categoryId?: number;
  name?: string;
  description?: string;
  emoji?: string;
  imageUrl?: string;
  price?: number;
  stock?: number | null;
  available?: boolean;
  optionGroups?: OptionGroup[];
};

/** 校验并规范化菜品输入。partial=true 时仅校验出现的字段 */
export function parseDish(
  body: Record<string, unknown>,
  partial: boolean,
): { data?: DishPatch; error?: string } {
  const data: DishPatch = {};

  if (!partial || body.name !== undefined) {
    const name = String(body.name ?? "").trim().slice(0, 50);
    if (!name) return { error: "请输入菜品名称" };
    data.name = name;
  }
  if (!partial || body.categoryId !== undefined) {
    const c = Number(body.categoryId);
    if (!Number.isInteger(c)) return { error: "请选择分类" };
    data.categoryId = c;
  }
  if (!partial || body.price !== undefined) {
    const p = Number(body.price);
    if (!Number.isInteger(p) || p < 0 || p > 10_000_000) return { error: "价格不正确" };
    data.price = p;
  }
  if (body.description !== undefined) data.description = String(body.description).trim().slice(0, 200);
  if (body.emoji !== undefined) data.emoji = String(body.emoji).trim().slice(0, 8) || "🍽️";
  if (body.imageUrl !== undefined) {
    const u = String(body.imageUrl).trim().slice(0, 500);
    if (u && !/^(https?:\/\/|\/)/.test(u)) return { error: "图片地址需以 http(s):// 或 / 开头" };
    data.imageUrl = u;
  }
  if (body.stock !== undefined) {
    if (body.stock === null || body.stock === "") data.stock = null;
    else {
      const s = Number(body.stock);
      if (!Number.isInteger(s) || s < 0) return { error: "库存必须是非负整数" };
      data.stock = s;
    }
  }
  if (body.available !== undefined) data.available = Boolean(body.available);

  if (body.optionGroups !== undefined) {
    if (!Array.isArray(body.optionGroups)) return { error: "规格格式不正确" };
    const groups: OptionGroup[] = [];
    for (const g of body.optionGroups as Record<string, unknown>[]) {
      const name = String(g.name ?? "").trim().slice(0, 20);
      if (!name) return { error: "规格组名称不能为空" };
      const choicesRaw = Array.isArray(g.choices) ? (g.choices as Record<string, unknown>[]) : [];
      const choices = choicesRaw
        .map((c) => ({ name: String(c.name ?? "").trim().slice(0, 20), price: Math.round(Number(c.price) || 0) }))
        .filter((c) => c.name);
      if (!choices.length) return { error: `规格「${name}」至少需要一个选项` };
      if (new Set(choices.map((c) => c.name)).size !== choices.length) return { error: `规格「${name}」选项名称重复` };
      groups.push({ name, required: Boolean(g.required), multiple: Boolean(g.multiple), choices });
    }
    if (new Set(groups.map((g) => g.name)).size !== groups.length) return { error: "规格组名称重复" };
    data.optionGroups = groups;
  }
  return { data };
}
