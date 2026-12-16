import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/** 价格一律以“分”为单位存储 */
export type OptionChoice = { name: string; price: number };
export type OptionGroup = {
  name: string;
  required: boolean;
  multiple: boolean;
  choices: OptionChoice[];
};

/** 一周中的某天：0=周日 … 6=周六 */
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type BusinessHoursSegment = {
  /** 星期几列表，空 = 每天 */
  days: DayOfWeek[];
  /** HH:mm */
  open: string;
  /** HH:mm */
  close: string;
};

export type BusinessHours = BusinessHoursSegment[];

/** 联系方式类型：决定图标与点击行为 */
export type ContactKind = "phone" | "wechat" | "whatsapp" | "email" | "line" | "custom";

export type ShopContact = {
  kind: ContactKind;
  /** 展示名，如「订餐电话」「微信客服」 */
  label: string;
  /** 号码 / 账号 / 邮箱 */
  value: string;
  /** 二维码图片地址（扫一扫，不上传时点开显示号码） */
  qrUrl: string;
};

export const DEFAULT_HOURS: BusinessHours = [
  { days: [], open: "10:00", close: "21:00" },
];

/** 顾客端页头主题：纯色 / 渐变 / 背景图，外加文字颜色 */
export type HeaderTheme = {
  /** 背景类型 */
  mode: "solid" | "gradient" | "image";
  /** 纯色或渐变起始色（#rrggbb） */
  colorFrom: string;
  /** 渐变结束色（mode=gradient 时使用） */
  colorTo: string;
  /** 背景图地址（mode=image 时使用） */
  imageUrl: string;
  /** 文字颜色（#rrggbb） */
  textColor: string;
  /** 次要文字 / 图标颜色的不透明度（0.3–1） */
  textMuted: number;
  /** 背景图上加一层半透明遮罩的强度（0–0.9），用于保证文字可读 */
  overlay: number;
};

export const DEFAULT_THEME: HeaderTheme = {
  mode: "gradient",
  colorFrom: "#f97316",
  colorTo: "#ef4444",
  imageUrl: "",
  textColor: "#ffffff",
  textMuted: 0.9,
  overlay: 0.45,
};

/** 支付渠道 */
export type PaymentChannel = "cash" | "wechat" | "alipay" | "card" | "applepay" | "googlepay";

/**
 * 渠道接入方式：
 * - manual      到店付款，由店员确认收款
 * - simulated   演示环境模拟支付，点击即成功（不产生真实扣款）
 * - qrcode      展示商家自己的收款码，顾客扫码支付后由店员确认
 * - gateway     跳转第三方支付网关（支付宝/微信/Stripe 等，需配置商户凭据）
 */
export type PaymentMode = "manual" | "simulated" | "qrcode" | "gateway";

export type PaymentChannelConfig = {
  channel: PaymentChannel;
  enabled: boolean;
  mode: PaymentMode;
  /** 收款码图片地址（mode=qrcode 时展示给顾客） */
  qrUrl: string;
  /** 收款户名 / 账号说明，如「美味小馆（微信）」 */
  accountName: string;
  /** 给顾客看的补充说明 */
  note: string;
};

export type PaymentConfig = {
  channels: PaymentChannelConfig[];
};

export const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  channels: [
    { channel: "cash", enabled: true, mode: "manual", qrUrl: "", accountName: "", note: "" },
    { channel: "wechat", enabled: true, mode: "simulated", qrUrl: "", accountName: "", note: "" },
    { channel: "alipay", enabled: true, mode: "simulated", qrUrl: "", accountName: "", note: "" },
    { channel: "card", enabled: false, mode: "simulated", qrUrl: "", accountName: "", note: "" },
    { channel: "applepay", enabled: false, mode: "gateway", qrUrl: "", accountName: "", note: "" },
    { channel: "googlepay", enabled: false, mode: "gateway", qrUrl: "", accountName: "", note: "" },
  ],
};

/**
 * 店铺设置：单行表（id 恒为 1）。
 * 用单行表而不是键值表，字段类型明确、改起来简单。
 */
export const shopSettings = pgTable("shop_settings", {
  id: integer("id").primaryKey().default(1),
  name: text("name").notNull().default("美味小馆"),
  /** 一句话介绍，展示在顾客端页头 */
  tagline: text("tagline").notNull().default("新鲜现做 · 扫码即点 · 到店自取 / 外卖"),
  /** 店铺 logo 地址（/uploads/... 或外链）；为空时使用默认图标 */
  logoUrl: text("logo_url").notNull().default(""),

  // ---------- 营业信息 ----------
  /**
   * 门店所在时区（IANA 名称，如 Asia/Shanghai）。
   * 空串表示跟随服务器 / 浏览器本机时区（以及 SHOP_TIMEZONE 环境变量）。
   * 后台可直接改，不必再去服务器改环境变量。
   */
  timeZone: text("time_zone").notNull().default(""),

  /**
   * 营业时间：按周分段。每段是 HH:mm–HH:mm，crossMidnight 表示跨夜（如 18:00–02:00）。
   * 空数组表示不限制（视为全天营业）。
   */
  businessHours: jsonb("business_hours").$type<BusinessHours>().notNull().default(DEFAULT_HOURS),

  /** 手动开关：true 强制非营业（如临时休息），优先级高于营业时间 */
  manuallyClosed: boolean("manually_closed").notNull().default(false),
  /** 手动非营业时展示给顾客的说明 */
  closedNote: text("closed_note").notNull().default(""),

  // ---------- 位置 ----------
  /** 门店地址文本 */
  address: text("address").notNull().default(""),
  /** 导航链接（高德 / 百度 / Google Maps）；为空时用地址生成搜索链接 */
  mapUrl: text("map_url").notNull().default(""),
  /** 经纬度（可选，用于精确导航） */
  latitude: text("latitude").notNull().default(""),
  longitude: text("longitude").notNull().default(""),

  // ---------- 联系方式 ----------
  /** 联系电话 */
  phone: text("phone").notNull().default(""),
  /** 联系方式列表：电话 / 微信 / WhatsApp 等，每项可带二维码图片 */
  contacts: jsonb("contacts").$type<ShopContact[]>().notNull().default([]),

  /** 顾客端页头主题：背景与文字配色 */
  theme: jsonb("theme").$type<HeaderTheme>().notNull().default(DEFAULT_THEME),

  /** 支付渠道配置：启用哪些支付方式、各自走什么模式 */
  paymentConfig: jsonb("payment_config").$type<PaymentConfig>().notNull().default(DEFAULT_PAYMENT_CONFIG),

  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  sort: integer("sort").notNull().default(0),
});

export const dishes = pgTable("dishes", {
  id: serial("id").primaryKey(),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  emoji: text("emoji").notNull().default("🍽️"),
  imageUrl: text("image_url").notNull().default(""),
  price: integer("price").notNull(),
  /** null 表示不限库存 */
  stock: integer("stock"),
  available: boolean("available").notNull().default(true),
  optionGroups: jsonb("option_groups").$type<OptionGroup[]>().notNull().default([]),
  sort: integer("sort").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const diningTables = pgTable("dining_tables", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  no: serial("no").notNull(),
  /** dine_in 堂食 | pickup 自取 | takeout 外卖 */
  type: text("type").notNull(),
  tableCode: text("table_code"),
  customerName: text("customer_name").notNull().default(""),
  phone: text("phone").notNull().default(""),
  address: text("address").notNull().default(""),
  note: text("note").notNull().default(""),
  /** pending | preparing | ready | completed | cancelled */
  status: text("status").notNull().default("pending"),
  /** cash 到店付款 | wechat 微信 | alipay 支付宝 | card 银行卡 | applepay | googlepay */
  paymentMethod: text("payment_method").notNull().default("cash"),
  /** unpaid | paid | refunded */
  paymentStatus: text("payment_status").notNull().default("unpaid"),
  total: integer("total").notNull(),
  cancelReason: text("cancel_reason").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** 员工账号：店员 / 管理员 */
export const staffAccounts = pgTable("staff_accounts", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  /** scrypt 哈希：scrypt$N$r$p$salt$hash */
  passwordHash: text("password_hash").notNull(),
  /** admin 管理员 | staff 店员 */
  role: text("role").notNull().default("staff"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  lastLoginAt: timestamp("last_login_at"),
});

/**
 * 支付流水：每笔收款 / 退款一条，用于对账。
 * 金额一律为正数，方向由 kind 区分：收款（payment）加，退款（refund）减。
 */
export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  /** 支付渠道：cash | wechat | alipay | card | applepay | googlepay */
  method: text("method").notNull(),
  amount: integer("amount").notNull(),
  /** payment 收款 | refund 退款 */
  kind: text("kind").notNull().default("payment"),
  /** succeeded 成功 | pending 等待支付 | failed 失败 | refunded 已退款 */
  status: text("status").notNull().default("succeeded"),
  /** 经手方式：cashier 店员确认 | mock 模拟支付 | qrcode 收款码 | gateway 网关 */
  provider: text("provider").notNull().default("mock"),
  /** 第三方订单号 / 退款单号 */
  transactionId: text("transaction_id").notNull().default(""),
  /** 退款时关联的原始收款流水 */
  refundOf: integer("refund_of"),
  remark: text("remark").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  dishId: integer("dish_id"),
  name: text("name").notNull(),
  /** 含规格加价的单价(分) */
  price: integer("price").notNull(),
  quantity: integer("quantity").notNull(),
  options: text("options").notNull().default(""),
  note: text("note").notNull().default(""),
});
