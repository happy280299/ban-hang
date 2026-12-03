import { createClient } from "@supabase/supabase-js";
import type { Data, Order, Product } from "./types";
import type { Actions } from "./actions";
import { digits, uid } from "./format";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;
const db = () => supabase!;

function check<T>(r: { data: T; error: { message: string; code?: string } | null }): T {
  if (!r.error) return r.data;
  if (r.error.code === "23505") throw new Error("SKU hoặc số điện thoại đã tồn tại.");
  throw new Error(r.error.message);
}

// Supabase trả tối đa 1000 dòng mỗi lần, nên đọc theo từng trang.
async function all<T>(table: string, order: string[]): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    let q = db().from(table).select("*");
    for (const col of order) q = q.order(col);
    const page = check(await q.range(rows.length, rows.length + 999)) as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

type Row = Record<string, any>;

export async function load(): Promise<Data> {
  if (!check(await db().rpc("is_member"))) throw new Error("Tài khoản này chưa được cấp quyền. Chạy file add-member.sql.");
  const [products, receipts, customers, orders, lines, payments] = await Promise.all([
    all<Product>("products", ["sku"]),
    all<Row>("receipts", ["date", "created_at", "id"]),
    all<Row>("customers", ["name", "id"]),
    all<Row>("orders", ["no"]),
    all<Row>("order_lines", ["order_id", "product_id"]),
    all<Row>("payments", ["date", "created_at", "id"]),
  ]);
  return {
    products: products.map((p) => ({ ...p, image: p.image ?? undefined })),
    receipts: receipts.map((r) => ({ id: r.id, productId: r.product_id, qty: r.qty, date: r.date })),
    customers: customers as Data["customers"],
    orders: orders.map((o): Order => ({
      id: o.id, code: `D${String(o.no).padStart(3, "0")}`, customerId: o.customer_id, date: o.date, status: o.status,
      lines: lines.filter((l) => l.order_id === o.id).map((l) => ({ productId: l.product_id, qty: l.qty, price: l.price })),
    })),
    payments: payments.map((p) => ({ id: p.id, orderId: p.order_id, amount: p.amount, date: p.date })),
  };
}

async function upload(image?: string) {
  if (!image?.startsWith("data:")) return image ?? null;
  const path = `${uid()}-${Date.now()}.jpg`;
  const blob = await (await fetch(image)).blob();
  check(await db().storage.from("products").upload(path, blob, { contentType: "image/jpeg" }));
  return db().storage.from("products").getPublicUrl(path).data.publicUrl;
}

export const remoteActions: Actions = {
  async saveProduct(p) {
    const row = { name: p.name, sku: p.sku, price: p.price, image: await upload(p.image) };
    check(await (p.id ? db().from("products").update(row).eq("id", p.id) : db().from("products").insert({ ...row, stock: p.stock })));
  },
  async saveCustomer(c) {
    const row = { name: c.name.trim(), phone: digits(c.phone) };
    check(await (c.id ? db().from("customers").update(row).eq("id", c.id) : db().from("customers").insert(row)));
  },
  async receive(productId, qty, date) {
    check(await db().rpc("receive_stock", { p_product: productId, p_qty: qty, p_date: date }));
  },
  async createOrder(o) {
    check(await db().rpc("create_order", {
      p_customer: o.customerId ?? null,
      p_name: o.newCustomer?.name ?? null,
      p_phone: o.newCustomer ? digits(o.newCustomer.phone) : null,
      p_lines: o.lines.map((l) => ({ product_id: l.productId, qty: l.qty, price: l.price })),
      p_paid: o.paid,
      p_date: o.date,
    }));
  },
  async cancelOrder(id) {
    check(await db().rpc("cancel_order", { p_order: id }));
  },
  async collect(customerId, amount, date) {
    check(await db().rpc("collect_debt", { p_customer: customerId, p_amount: amount, p_date: date }));
  },
};
