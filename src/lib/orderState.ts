/** 订单状态机的唯一真源：商家与顾客的合法迁移都在这里定义 */
export const ORDER_STATUSES = ["pending", "preparing", "ready", "completed", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type Actor = "staff" | "customer";

const TRANSITIONS: Record<Actor, Record<OrderStatus, OrderStatus[]>> = {
  // 商家：接单 → 制作 → 出餐 → 完成；接单前/制作中可取消
  staff: {
    pending: ["preparing", "cancelled"],
    preparing: ["ready", "cancelled"],
    ready: ["completed"],
    completed: [],
    cancelled: [],
  },
  // 顾客：仅可在接单前取消
  customer: {
    pending: ["cancelled"],
    preparing: [],
    ready: [],
    completed: [],
    cancelled: [],
  },
};

export function isOrderStatus(v: unknown): v is OrderStatus {
  return typeof v === "string" && (ORDER_STATUSES as readonly string[]).includes(v);
}

export function canTransition(from: string, to: string, actor: Actor): boolean {
  if (!isOrderStatus(from) || !isOrderStatus(to)) return false;
  return TRANSITIONS[actor][from].includes(to);
}

/** 非法迁移时给前端的中文说明 */
export function transitionError(from: string, to: string, actor: Actor): string {
  if (!isOrderStatus(from) || !isOrderStatus(to)) return "状态不正确";
  if (from === to) return "订单已是该状态";
  if (from === "completed") return "订单已完成，无法再变更";
  if (from === "cancelled") return "订单已取消，无法再变更";
  if (actor === "customer" && from !== "pending") return "商家已接单，无法取消，请联系店员";
  return "不允许的订单状态变更";
}

/** 终端状态 */
export function isTerminal(status: string): boolean {
  return status === "completed" || status === "cancelled";
}