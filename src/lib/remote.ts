import { createClient } from "@supabase/supabase-js";
import { touches, type Actions } from "./actions";
import type { Api, CustomerBalance, OrderSummary, Page, PaymentRow } from "./api";
import { DEFAULT_UNIT, digits, uid } from "./format";
import type { Adjustment, Catalog, Customer, Data, Order, OrderLine, OrderReturn, Part, Payment, Product, Receipt, Settings, SupplierPayment } from "./types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;
const db = () => supabase!;

function check<T>(r: { data: T; error: { message: string; code?: string } | null }): T {
  if (!r.error) return r.data;
  if (r.error.code === "23505") throw new Error("SKU hoặc số điện thoại đã tồn tại.");
  if (r.error.code === "23503") throw new Error("Sản phẩm đã có phiếu nhập hoặc đơn hàng, chỉ có thể ngừng bán.");
  if (r.error.code === "PGRST202" || r.error.code === "PGRST204" || r.error.code === "PGRST205" || r.error.code === "42883" || r.error.code === "42P01" || /schema cache/.test(r.error.message))
    throw new Error("Database chưa được nâng cấp. Chạy các file supabase/upgrade-*.sql trong Supabase > SQL Editor.");
  throw new Error(r.error.message);
}

type Row = Record<string, any>;
const n = (v: unknown) => Number(v ?? 0);

// Supabase trả tối đa 1000 dòng mỗi lần, nên đọc theo từng trang.
async function all(table: string, order: string[]): Promise<Row[]> {
  const rows: Row[] = [];
  for (;;) {
    let q = db().from(table).select("*");
    for (const col of order) q = q.order(col);
    const page = check(await q.range(rows.length, rows.length + 999)) as Row[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

export const emptySettings: Settings = { shopName: "", address: "", phone: "", bankBin: "", accountNo: "", accountName: "" };

// ---- Đổi tên cột (snake_case) sang kiểu trong app ----
const toProduct = (p: Row): Product => ({
  id: p.id, name: p.name, sku: p.sku, unit: p.unit || DEFAULT_UNIT, image: p.image ?? undefined,
  price: n(p.price), cost: n(p.cost), stock: n(p.stock), minStock: n(p.min_stock), active: p.active ?? true,
});
const toReceipt = (r: Row): Receipt => ({
  id: r.id, productId: r.product_id, qty: n(r.qty), cost: n(r.cost), supplierId: r.supplier_id ?? undefined,
  paid: n(r.paid), date: r.date, status: r.status ?? "active",
});
const toAdjustment = (a: Row): Adjustment => ({ id: a.id, productId: a.product_id, delta: n(a.delta), reason: a.reason, date: a.date });
const toCustomer = (c: Row): Customer => ({ id: c.id, name: c.name, phone: c.phone });
const toPayment = (p: Row): Payment => ({ id: p.id, orderId: p.order_id, amount: n(p.amount), date: p.date });
const toSupplierPayment = (p: Row): SupplierPayment => ({ id: p.id, supplierId: p.supplier_id, amount: n(p.amount), date: p.date });
const toLine = (l: Row): OrderLine => ({ productId: l.product_id, qty: n(l.qty), price: n(l.price), cost: n(l.cost) });
const toReturn = (r: Row): OrderReturn => ({ id: r.id, orderId: r.order_id, productId: r.product_id, qty: n(r.qty), price: n(r.price), date: r.date });
const toSummary = (o: Row): OrderSummary => ({
  id: o.id, code: o.code, date: o.date, status: o.status, customerId: o.customer_id, customerName: o.customer_name, customerPhone: o.customer_phone,
  subtotal: n(o.subtotal), returned: n(o.returned), discount: n(o.discount), shipping: n(o.shipping),
  total: n(o.total), paid: n(o.paid), debt: n(o.debt), revenue: n(o.revenue), cogs: n(o.cogs),
});
const toBalance = (c: Row): CustomerBalance => ({ ...toCustomer(c), debt: n(c.debt), orders: n(c.orders), lastOrder: c.last_order ?? undefined });
const toPage = <T,>(r: Row, map: (x: Row) => T): Page<T> => ({ items: (r.items ?? []).map(map), count: n(r.count), sum: n(r.sum) });
const toSettings = (s: Row | null): Settings =>
  s ? { shopName: s.shop_name, address: s.address, phone: s.phone, bankBin: s.bank_bin, accountNo: s.account_no, accountName: s.account_name } : emptySettings;

// ---- Danh mục: tải khi mở app (thường ít dòng) ----
const loaders: Record<Part, () => Promise<Partial<Catalog>>> = {
  products: async () => ({ products: (await all("products", ["sku"])).map(toProduct) }),
  suppliers: async () => ({ suppliers: (await all("suppliers", ["name", "id"])).map((s) => ({ id: s.id, name: s.name, phone: s.phone ?? "" })) }),
  settings: async () => ({ settings: toSettings(check(await db().from("settings").select("*").maybeSingle()) as Row | null) }),
};

/** Tải danh mục (lần đầu) hoặc chỉ những phần được nêu (sau khi lưu). */
export async function load(): Promise<Catalog>;
export async function load(parts: Part[]): Promise<Partial<Catalog>>;
export async function load(parts?: Part[]) {
  if (!parts && !check(await db().rpc("is_member"))) throw new Error("Tài khoản này chưa được cấp quyền. Chạy file add-member.sql.");
  const list = parts ?? (Object.keys(loaders) as Part[]);
  return Object.assign({}, ...(await Promise.all(list.map((p) => loaders[p]()))));
}

/** Tìm trên server (không dấu), trả tối đa `limit` dòng. */
export async function searchProducts(q: string, activeOnly: boolean, limit: number): Promise<Product[]> {
  return (check(await db().rpc("search_products", { p_q: q, p_active_only: activeOnly, p_limit: limit })) as Row[]).map(toProduct);
}

const paymentRows = (rows: Row[]): PaymentRow[] =>
  rows.map((p) => ({ ...toPayment(p), orderCode: p.order_summaries?.code ?? "", orderStatus: p.order_summaries?.status ?? "active", customerName: p.order_summaries?.customer_name ?? "" }));

// ---- Truy vấn theo trang (supabase/upgrade-v4-scale.sql) ----
export const remoteApi: Api = {
  async customers(q, sort, onlyDebt, offset, limit) {
    return toPage(check(await db().rpc("list_customers", { p_q: q, p_sort: sort, p_only_debt: onlyDebt, p_offset: offset, p_limit: limit })) as Row, toBalance);
  },
  async customer(id) {
    const r = check(await db().from("customer_balances").select("*").eq("id", id).maybeSingle()) as Row | null;
    return r ? toBalance(r) : null;
  },
  async customerByPhone(phone) {
    const r = check(await db().from("customers").select("*").eq("phone", digits(phone)).maybeSingle()) as Row | null;
    return r ? toCustomer(r) : null;
  },
  async customerPayments(customerId, limit) {
    // Lọc qua đơn của khách ngay trên server (join), không gửi danh sách id.
    const rows = check(await db().from("payments").select("*, orders!inner(no, status, customer_id)")
      .eq("orders.customer_id", customerId).order("date", { ascending: false }).order("created_at", { ascending: false }).limit(limit)) as Row[];
    return rows.map((p) => ({ ...toPayment(p), orderCode: `D${String(p.orders.no).padStart(3, "0")}`, orderStatus: p.orders.status, customerName: "" }));
  },
  async orders(f, offset, limit) {
    return toPage(check(await db().rpc("list_orders", {
      p_q: f.q ?? "", p_from: f.from || null, p_to: f.to || null, p_status: f.status ?? "all", p_customer: f.customerId ?? null, p_offset: offset, p_limit: limit,
    })) as Row, toSummary);
  },
  async order(id) {
    const [s, lines, returns, payments] = await Promise.all([
      db().from("order_summaries").select("*").eq("id", id).maybeSingle(),
      db().from("order_lines").select("*").eq("order_id", id).order("product_id"),
      db().from("order_returns").select("*").eq("order_id", id).order("created_at"),
      db().from("payments").select("*").eq("order_id", id).order("created_at"),
    ]);
    const row = check(s) as Row | null;
    if (!row) return null;
    return { ...toSummary(row), lines: (check(lines) as Row[]).map(toLine), returns: (check(returns) as Row[]).map(toReturn), payments: (check(payments) as Row[]).map(toPayment) };
  },
  async receipts(offset, limit) {
    const r = await db().from("receipts").select("*", { count: "exact" })
      .order("date", { ascending: false }).order("created_at", { ascending: false }).range(offset, offset + limit - 1);
    return { items: (check(r) as Row[]).map(toReceipt), count: r.count ?? 0, sum: 0 };
  },
  async adjustments(productId, limit) {
    return (check(await db().from("adjustments").select("*").eq("product_id", productId).order("created_at", { ascending: false }).limit(limit)) as Row[]).map(toAdjustment);
  },
  async productUsed(productId) {
    const head = (t: string) => db().from(t).select("product_id", { count: "exact", head: true }).eq("product_id", productId);
    const rs = await Promise.all([head("receipts"), head("order_lines"), head("adjustments")]);
    rs.forEach((r) => check(r));
    return rs.some((r) => (r.count ?? 0) > 0);
  },
  async supplierBalances() {
    return (check(await db().from("supplier_balances").select("*").order("name")) as Row[]).map((s) => ({ id: s.id, name: s.name, phone: s.phone ?? "", debt: n(s.debt) }));
  },
  async supplierHistory(supplierId, limit) {
    const [r, p] = await Promise.all([
      db().from("receipts").select("*").eq("supplier_id", supplierId).order("date", { ascending: false }).order("created_at", { ascending: false }).limit(limit),
      db().from("supplier_payments").select("*").eq("supplier_id", supplierId).order("date", { ascending: false }).limit(limit),
    ]);
    return { receipts: (check(r) as Row[]).map(toReceipt), payments: (check(p) as Row[]).map(toSupplierPayment) };
  },
  async dashboard(from, to) {
    const r = check(await db().rpc("dashboard", { p_from: from, p_to: to })) as Row;
    return {
      revenue: n(r.revenue), cogs: n(r.cogs), orders: n(r.orders), collected: n(r.collected),
      customerDebt: n(r.customer_debt), supplierDebt: n(r.supplier_debt), stockValue: n(r.stock_value),
      top: (r.top ?? []).map((t: Row) => ({ productId: t.product_id, qty: n(t.qty), value: n(t.value) })),
    };
  },
  async allPayments() {
    const [pays, sums] = await Promise.all([all("payments", ["date", "created_at", "id"]), all("order_summaries", ["no"])]);
    const byId = new Map(sums.map((o) => [o.id, o]));
    return paymentRows(pays.map((p) => ({ ...p, order_summaries: byId.get(p.order_id) })));
  },
  async backup() {
    const [catalog, receipts, adjustments, customers, orders, lines, returns, payments, supplierPayments] = await Promise.all([
      load([...Object.keys(loaders)] as Part[]), all("receipts", ["date", "created_at", "id"]), all("adjustments", ["date", "created_at", "id"]),
      all("customers", ["name", "id"]), all("orders", ["no"]), all("order_lines", ["order_id", "product_id"]),
      all("order_returns", ["date", "created_at", "id"]), all("payments", ["date", "created_at", "id"]), all("supplier_payments", ["date", "created_at", "id"]),
    ]);
    const byOrder = new Map<string, OrderLine[]>();
    for (const l of lines) byOrder.set(l.order_id, [...(byOrder.get(l.order_id) ?? []), toLine(l)]);
    return {
      products: catalog.products ?? [], suppliers: catalog.suppliers ?? [], settings: catalog.settings ?? emptySettings,
      receipts: receipts.map(toReceipt), adjustments: adjustments.map(toAdjustment), customers: customers.map(toCustomer),
      orders: orders.map((o): Order => ({
        id: o.id, code: `D${String(o.no).padStart(3, "0")}`, customerId: o.customer_id, date: o.date, status: o.status,
        discount: n(o.discount), shipping: n(o.shipping), lines: byOrder.get(o.id) ?? [],
      })),
      returns: returns.map(toReturn), payments: payments.map(toPayment), supplierPayments: supplierPayments.map(toSupplierPayment),
    } satisfies Data;
  },
};

async function upload(image?: string) {
  if (!image?.startsWith("data:")) return image ?? null;
  const path = `${uid()}-${Date.now()}.jpg`;
  const blob = await (await fetch(image)).blob();
  check(await db().storage.from("products").upload(path, blob, { contentType: "image/jpeg" }));
  return db().storage.from("products").getPublicUrl(path).data.publicUrl;
}

const remoteActions: Actions = {
  async saveProduct(p) {
    const row = { name: p.name, sku: p.sku, unit: p.unit, price: p.price, min_stock: p.minStock, active: p.active, image: await upload(p.image) };
    check(await (p.id ? db().from("products").update(row).eq("id", p.id) : db().from("products").insert({ ...row, stock: p.stock, cost: p.cost })));
  },
  async deleteProduct(id) {
    check(await db().from("products").delete().eq("id", id));
  },
  async adjustStock(productId, stock, reason, date) {
    check(await db().rpc("adjust_stock", { p_product: productId, p_stock: stock, p_reason: reason, p_date: date }));
  },
  async saveCustomer(c) {
    const row = { name: c.name.trim(), phone: digits(c.phone) };
    check(await (c.id ? db().from("customers").update(row).eq("id", c.id) : db().from("customers").insert(row)));
  },
  async saveSupplier(s) {
    const row = { name: s.name.trim(), phone: digits(s.phone) };
    check(await (s.id ? db().from("suppliers").update(row).eq("id", s.id) : db().from("suppliers").insert(row)));
  },
  async receive(r) {
    check(await db().rpc("receive_stock", { p_product: r.productId, p_qty: r.qty, p_cost: r.cost, p_supplier: r.supplierId ?? null, p_paid: r.paid, p_date: r.date }));
  },
  async cancelReceipt(id) {
    check(await db().rpc("cancel_receipt", { p_receipt: id }));
  },
  async createOrder(o) {
    return check(await db().rpc("create_order", {
      p_customer: o.customerId ?? null,
      p_name: o.newCustomer?.name ?? null,
      p_phone: o.newCustomer ? digits(o.newCustomer.phone) : null,
      p_lines: o.lines.map((l) => ({ product_id: l.productId, qty: l.qty, price: l.price })),
      p_discount: o.discount,
      p_shipping: o.shipping,
      p_paid: o.paid,
      p_date: o.date,
    })) as string;
  },
  async cancelOrder(id) {
    check(await db().rpc("cancel_order", { p_order: id }));
  },
  async returnItems(orderId, lines, date) {
    check(await db().rpc("return_items", { p_order: orderId, p_lines: lines.map((l) => ({ product_id: l.productId, qty: l.qty })), p_date: date }));
  },
  async collect(customerId, amount, date) {
    check(await db().rpc("collect_debt", { p_customer: customerId, p_amount: amount, p_date: date }));
  },
  async paySupplier(supplierId, amount, date) {
    check(await db().rpc("pay_supplier", { p_supplier: supplierId, p_amount: amount, p_date: date }));
  },
  async saveSettings(s) {
    check(await db().from("settings").update({
      shop_name: s.shopName, address: s.address, phone: s.phone, bank_bin: s.bankBin, account_no: s.accountNo, account_name: s.accountName,
    }).eq("id", 1));
  },
};

/** Thao tác Supabase, ghi lại phần dữ liệu bị đổi vào `used` để chỉ tải lại phần đó. */
export function trackedActions(used: Set<Part>): Actions {
  return Object.fromEntries(
    (Object.keys(remoteActions) as (keyof Actions)[]).map((k) => [
      k,
      (...args: unknown[]) => {
        touches[k].forEach((p) => used.add(p));
        return (remoteActions[k] as (...a: unknown[]) => Promise<unknown>)(...args);
      },
    ]),
  ) as Actions;
}
