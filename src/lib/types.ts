export type { OptionChoice, OptionGroup } from "@/db/schema";

import type { OptionGroup } from "@/db/schema";

export type MenuDish = {
  id: number;
  categoryId: number;
  name: string;
  description: string;
  emoji: string;
  imageUrl: string;
  price: number;
  stock: number | null;
  available: boolean;
  soldOut: boolean;
  optionGroups: OptionGroup[];
  sort: number;
};

export type MenuCategory = {
  id: number;
  name: string;
  sort: number;
  dishes: MenuDish[];
};

export type Shop = import("./shop").Shop;

export type ShopStatus = import("./businessHours").ShopStatus;

export type MenuResponse = {
  categories: MenuCategory[];
  tables: string[];
  shop: Shop;
  /** 营业状态（由营业时间与后台手动开关共同决定） */
  status: ShopStatus;
  /** 收银台可选的支付方式（已启用，字段均为顾客可见信息） */
  payments: import("./payment").PublicChannel[];
};

export type OrderItemDTO = {
  id: number;
  name: string;
  price: number;
  quantity: number;
  options: string;
  note: string;
};

export type OrderDTO = {
  id: string;
  no: number;
  type: string;
  tableCode: string | null;
  customerName: string;
  phone: string;
  address: string;
  note: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  total: number;
  cancelReason: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDTO[];
};

export type CartLine = {
  key: string;
  dishId: number;
  name: string;
  emoji: string;
  unit: number;
  qty: number;
  selections: Record<string, string[]>;
  optionsText: string;
  note: string;
};
