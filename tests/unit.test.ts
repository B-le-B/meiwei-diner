import { describe, expect, it } from "vitest";
import { canTransition, isOrderStatus, transitionError } from "@/lib/orderState";
import { parseDish } from "@/lib/dishInput";
import { hashPassword, randomPassword, validatePasswordStrength, verifyPassword } from "@/lib/password";
import { rateLimit, resetRateLimits } from "@/lib/rateLimit";
import { yuan } from "@/lib/constants";

describe("订单状态机", () => {
  it("商家从 pending 可以接单或拒单", () => {
    expect(canTransition("pending", "preparing", "staff")).toBe(true);
    expect(canTransition("pending", "cancelled", "staff")).toBe(true);
  });

  it("商家不能跳过制作直接完成", () => {
    expect(canTransition("pending", "completed", "staff")).toBe(false);
    expect(canTransition("preparing", "completed", "staff")).toBe(false);
  });

  it("终态不可再变更", () => {
    expect(canTransition("completed", "pending", "staff")).toBe(false);
    expect(canTransition("cancelled", "preparing", "staff")).toBe(false);
  });

  it("顾客只能在接单前取消", () => {
    expect(canTransition("pending", "cancelled", "customer")).toBe(true);
    expect(canTransition("preparing", "cancelled", "customer")).toBe(false);
    expect(canTransition("pending", "preparing", "customer")).toBe(false);
  });

  it("任意状态可以完成正常链路", () => {
    const flow = ["pending", "preparing", "ready", "completed"];
    for (let i = 0; i < flow.length - 1; i++) {
      expect(canTransition(flow[i], flow[i + 1], "staff")).toBe(true);
    }
  });

  it("非法状态返回友好文案", () => {
    expect(isOrderStatus("weird")).toBe(false);
    expect(transitionError("preparing", "cancelled", "customer")).toContain("无法取消");
    expect(transitionError("completed", "pending", "staff")).toContain("已完成");
  });
});

describe("菜品输入校验", () => {
  const base = { name: "测试菜", categoryId: 1, price: 1000 };

  it("合法输入", () => {
    const { data, error } = parseDish(base, false);
    expect(error).toBeUndefined();
    expect(data?.price).toBe(1000);
  });

  it("价格必须为非负整数", () => {
    expect(parseDish({ ...base, price: -1 }, false).error).toBe("价格不正确");
    expect(parseDish({ ...base, price: 1.5 }, false).error).toBe("价格不正确");
    expect(parseDish({ ...base, price: "abc" }, false).error).toBe("价格不正确");
  });

  it("库存为空表示不限", () => {
    expect(parseDish({ ...base, stock: "" }, false).data?.stock).toBeNull();
    expect(parseDish({ ...base, stock: 5 }, false).data?.stock).toBe(5);
    expect(parseDish({ ...base, stock: -3 }, false).error).toContain("库存");
  });

  it("图片地址必须安全", () => {
    expect(parseDish({ ...base, imageUrl: "javascript:alert(1)" }, false).error).toContain("图片地址");
    expect(parseDish({ ...base, imageUrl: "https://example.com/a.png" }, false).error).toBeUndefined();
    expect(parseDish({ ...base, imageUrl: "/local.png" }, false).error).toBeUndefined();
  });

  it("规格组校验", () => {
    const ok = parseDish(
      { ...base, optionGroups: [{ name: "辣度", required: true, multiple: false, choices: [{ name: "微辣", price: 0 }] }] },
      false,
    );
    expect(ok.error).toBeUndefined();
    expect(ok.data?.optionGroups).toHaveLength(1);

    expect(parseDish({ ...base, optionGroups: [{ name: "辣度", choices: [] }] }, false).error).toContain("至少需要一个选项");
    expect(
      parseDish(
        { ...base, optionGroups: [{ name: "辣度", choices: [{ name: "辣", price: 0 }, { name: "辣", price: 0 }] }] },
        false,
      ).error,
    ).toContain("重复");
    expect(parseDish({ ...base, optionGroups: "x" }, false).error).toBe("规格格式不正确");
  });

  it("partial 模式只校验出现的字段", () => {
    const { data, error } = parseDish({ available: false }, true);
    expect(error).toBeUndefined();
    expect(data).toEqual({ available: false });
  });
});

describe("密码", () => {
  it("哈希后可以校验，且每次盐不同", async () => {
    const a = await hashPassword("correct horse battery");
    const b = await hashPassword("correct horse battery");
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery", a)).toBe(true);
    expect(await verifyPassword("wrong password", a)).toBe(false);
  });

  it("非法哈希格式返回 false 而不是抛错", async () => {
    expect(await verifyPassword("x", "plaintext")).toBe(false);
    expect(await verifyPassword("x", "scrypt$bad")).toBe(false);
  });

  it("随机密码长度与字符集", () => {
    const pw = randomPassword(16);
    expect(pw).toHaveLength(16);
    expect(pw).toMatch(/^[A-Za-z0-9]+$/);
  });

  it("强度校验", () => {
    expect(validatePasswordStrength("1234567")).toBe("密码至少 8 位");
    expect(validatePasswordStrength("12345678")).toBeNull();
  });
});

describe("限流", () => {
  it("窗口内超过限制后被拦截，窗口过后恢复", () => {
    resetRateLimits();
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit("k", { limit: 3, windowMs: 1000 }, t0).ok).toBe(true);
    const blocked = rateLimit("k", { limit: 3, windowMs: 1000 }, t0 + 10);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThan(0);
    expect(rateLimit("k", { limit: 3, windowMs: 1000 }, t0 + 1001).ok).toBe(true);
  });

  it("不同 key 互不影响", () => {
    resetRateLimits();
    expect(rateLimit("a", { limit: 1, windowMs: 1000 }, 0).ok).toBe(true);
    expect(rateLimit("a", { limit: 1, windowMs: 1000 }, 1).ok).toBe(false);
    expect(rateLimit("b", { limit: 1, windowMs: 1000 }, 1).ok).toBe(true);
  });
});

describe("金额格式化", () => {
  it("分转元", () => {
    expect(yuan(3800)).toBe("¥38");
    expect(yuan(3850)).toBe("¥38.5");
    expect(yuan(1)).toBe("¥0.01");
    expect(yuan(0)).toBe("¥0");
  });
});