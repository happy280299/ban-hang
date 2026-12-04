import { digits, uid } from "./format";
import type { Adjustment, Customer, Data, Order, Product, Receipt, Settings, Supplier } from "./types";

// ============ Tính toán (dùng chung cho Supabase và dữ liệu giả; khớp với supabase/upgrade-v2.sql) ============

/** Thành tiền một dòng: làm tròn tới đồng, như SQL round(qty * price). */
export const lineValue = (qty: number, price: number) => Math.round(qty * price);
const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((s, x) => s + f(x), 0);

export const returnedQty = (d: Data, orderId: string, productId: string) =>
  sum(d.returns.filter((r) => r.orderId === orderId && r.productId === productId), (r) => r.qty);
/** Tiền hàng trước giảm giá. */
export const orderSubtotal = (o: Order) => sum(o.lines, (l) => lineValue(l.qty, l.price));
/** Giá trị hàng khách đã trả lại. */
export const orderReturned = (d: Data, o: Order) => sum(d.returns.filter((r) => r.orderId === o.id), (r) => lineValue(r.qty, r.price));
/** Khách phải trả = tiền hàng - trả hàng - giảm giá + phí giao. */
export const orderTotal = (d: Data, o: Order) => Math.max(0, orderSubtotal(o) - orderReturned(d, o) - o.discount + o.shipping);
/** Đã thu (trừ tiền đã hoàn). */
export const orderPaid = (d: Data, id: string) => sum(d.payments.filter((p) => p.orderId === id), (p) => p.amount);
export const orderDebt = (d: Data, o: Order) => (o.status === "cancelled" ? 0 : Math.max(0, orderTotal(d, o) - orderPaid(d, o.id)));
/** Doanh thu tiền hàng (không tính phí giao). */
export const orderRevenue = (d: Data, o: Order) => (o.status === "cancelled" ? 0 : Math.max(0, orderSubtotal(o) - orderReturned(d, o) - o.discount));
/** Giá vốn của phần hàng khách giữ lại. */
export const orderCogs = (d: Data, o: Order) =>
  o.status === "cancelled" ? 0 : sum(o.lines, (l) => lineValue(l.qty - returnedQty(d, o.id, l.productId), l.cost));
export const orderProfit = (d: Data, o: Order) => orderRevenue(d, o) - orderCogs(d, o);

export const customerDebt = (d: Data, id: string) => sum(d.orders.filter((o) => o.customerId === id), (o) => orderDebt(d, o));
export const phoneOwner = (d: Data, phone: string, exceptId?: string) =>
  digits(phone) ? d.customers.find((c) => c.id !== exceptId && c.phone === digits(phone)) : undefined;

/** Còn nợ nhà cung cấp = tiền hàng các phiếu nhập còn hiệu lực - đã trả lúc nhập - các lần trả sau. */
export const supplierDebt = (d: Data, id: string) =>
  sum(d.receipts.filter((r) => r.supplierId === id && r.status === "active"), (r) => lineValue(r.qty, r.cost) - r.paid) -
  sum(d.supplierPayments.filter((p) => p.supplierId === id), (p) => p.amount);

/** Sản phẩm đã có lịch sử (nhập, bán, điều chỉnh) thì không xóa được, chỉ ngừng bán. */
export const productUsed = (d: Data, id: string) =>
  d.receipts.some((r) => r.productId === id) || d.adjustments.some((a) => a.productId === id) || d.orders.some((o) => o.lines.some((l) => l.productId === id));
export const isLow = (p: Product) => p.active && p.minStock > 0 && p.stock <= p.minStock;
export const stockValue = (d: Data) => sum(d.products, (p) => lineValue(Math.max(0, p.stock), p.cost));

// ============ Thay đổi dữ liệu ở chế độ dữ liệu giả (cùng quy tắc với các hàm SQL) ============

const fail = (msg: string): never => { throw new Error(msg); };
const product = (d: Data, id: string) => d.products.find((p) => p.id === id) ?? fail("Không tìm thấy sản phẩm.");
const setProduct = (d: Data, id: string, patch: Partial<Product>) => d.products.map((p) => (p.id === id ? { ...p, ...patch } : p));
const upsert = <T extends { id: string }>(list: T[], item: T) =>
  item.id ? list.map((x) => (x.id === item.id ? item : x)) : [...list, { ...item, id: uid() }];

export function saveProduct(d: Data, p: Product): Data {
  if (d.products.some((x) => x.id !== p.id && x.sku === p.sku)) fail("SKU hoặc số điện thoại đã tồn tại.");
  // Sửa sản phẩm không được đổi tồn kho và giá vốn.
  const old = d.products.find((x) => x.id === p.id);
  return { ...d, products: upsert(d.products, old ? { ...p, stock: old.stock, cost: old.cost } : p) };
}

export function deleteProduct(d: Data, id: string): Data {
  if (productUsed(d, id)) fail("Sản phẩm đã có phiếu nhập hoặc đơn hàng, chỉ có thể ngừng bán.");
  return { ...d, products: d.products.filter((p) => p.id !== id) };
}

export function saveCustomer(d: Data, c: Customer): Data {
  const row = { id: c.id, name: c.name.trim(), phone: digits(c.phone) }; // bỏ các trường tính thêm (nợ, số đơn)
  if (d.customers.some((x) => x.id !== c.id && x.phone === row.phone)) fail("SKU hoặc số điện thoại đã tồn tại.");
  return { ...d, customers: upsert(d.customers, row) };
}

export const saveSupplier = (d: Data, s: Supplier): Data => ({ ...d, suppliers: upsert(d.suppliers, { id: s.id, name: s.name.trim(), phone: digits(s.phone) }) });
export const saveSettings = (d: Data, s: Settings): Data => ({ ...d, settings: s });

export type NewReceipt = { productId: string; qty: number; cost: number; supplierId?: string; paid: number; date: string };

export function receive(d: Data, r: NewReceipt): Data {
  if (!(r.qty > 0)) fail("Số lượng không hợp lệ.");
  if (r.cost < 0) fail("Giá nhập không hợp lệ.");
  const total = lineValue(r.qty, r.cost);
  const paid = r.supplierId ? r.paid : total;
  if (paid < 0 || paid > total) fail("Số tiền trả nhà cung cấp không hợp lệ.");
  const p = product(d, r.productId);
  const base = Math.max(0, p.stock);
  const cost = base + r.qty > 0 ? Math.round((base * p.cost + r.qty * r.cost) / (base + r.qty)) : r.cost;
  const receipt: Receipt = { id: uid(), productId: r.productId, qty: r.qty, cost: r.cost, supplierId: r.supplierId, paid, date: r.date, status: "active" };
  return { ...d, receipts: [...d.receipts, receipt], products: setProduct(d, p.id, { stock: p.stock + r.qty, cost }) };
}

export function cancelReceipt(d: Data, id: string): Data {
  const r = d.receipts.find((x) => x.id === id && x.status === "active") ?? fail("Phiếu không tồn tại hoặc đã hủy.");
  const p = product(d, r.productId);
  if (p.stock < r.qty) fail("Không đủ tồn kho để hủy phiếu (hàng của phiếu này đã bán bớt).");
  const left = p.stock - r.qty;
  const cost = left > 0 ? Math.max(0, Math.round((p.stock * p.cost - r.qty * r.cost) / left)) : p.cost;
  return { ...d, receipts: d.receipts.map((x) => (x.id === id ? { ...x, status: "cancelled" } : x)), products: setProduct(d, p.id, { stock: left, cost }) };
}

export function adjustStock(d: Data, productId: string, stock: number, reason: string, date: string): Data {
  if (!(stock >= 0)) fail("Tồn kho mới không hợp lệ.");
  if (!reason.trim()) fail("Nhập lý do điều chỉnh.");
  const p = product(d, productId);
  const delta = Math.round((stock - p.stock) * 1000) / 1000;
  if (!delta) fail("Tồn kho không thay đổi.");
  const a: Adjustment = { id: uid(), productId, delta, reason: reason.trim(), date };
  return { ...d, adjustments: [...d.adjustments, a], products: setProduct(d, productId, { stock }) };
}

export type NewOrder = {
  customerId?: string; newCustomer?: { name: string; phone: string };
  lines: { productId: string; qty: number; price: number }[];
  discount: number; shipping: number; paid: number; date: string;
};

export function createOrder(d: Data, input: NewOrder, id: string): Data {
  if (!input.lines.length) fail("Đơn chưa có sản phẩm.");
  if (input.discount < 0 || input.shipping < 0) fail("Giảm giá hoặc phí giao không hợp lệ.");
  let next = d;
  let customerId = input.customerId;
  if (input.newCustomer) {
    next = saveCustomer(next, { id: "", ...input.newCustomer });
    customerId = next.customers[next.customers.length - 1].id;
  }
  if (!customerId) fail("Chưa chọn khách hàng.");
  let products = next.products;
  const lines = input.lines.map((l) => {
    const p = products.find((x) => x.id === l.productId);
    if (!(l.qty > 0) || !(l.price > 0)) fail("Số lượng hoặc giá không hợp lệ.");
    if (!p || !p.active || p.stock < l.qty) fail("Không đủ tồn kho hoặc sản phẩm đã ngừng bán.");
    products = products.map((x) => (x.id === l.productId ? { ...x, stock: x.stock - l.qty } : x));
    return { ...l, cost: p!.cost };
  });
  const order: Order = {
    id, code: `D${String(Math.max(0, ...d.orders.map((o) => Number(o.code.slice(1)))) + 1).padStart(3, "0")}`,
    customerId: customerId!, date: input.date, lines, discount: input.discount, shipping: input.shipping, status: "active",
  };
  const sub = orderSubtotal(order);
  if (input.discount > sub) fail("Giảm giá lớn hơn tiền hàng.");
  const total = sub - input.discount + input.shipping;
  if (input.paid < 0 || input.paid > total) fail("Số tiền trả không hợp lệ.");
  return {
    ...next, products,
    orders: [...next.orders, order],
    payments: input.paid > 0 ? [...next.payments, { id: uid(), orderId: id, amount: input.paid, date: input.date }] : next.payments,
  };
}

export function cancelOrder(d: Data, id: string): Data {
  const order = d.orders.find((o) => o.id === id && o.status === "active") ?? fail("Đơn không tồn tại hoặc đã hủy.");
  const back = (pid: string) => sum(order.lines.filter((l) => l.productId === pid), (l) => l.qty - returnedQty(d, id, pid));
  return {
    ...d,
    orders: d.orders.map((o) => (o.id === id ? { ...o, status: "cancelled" } : o)),
    products: d.products.map((p) => ({ ...p, stock: p.stock + back(p.id) })),
  };
}

export function returnItems(d: Data, orderId: string, lines: { productId: string; qty: number }[], date: string): Data {
  const order = d.orders.find((o) => o.id === orderId && o.status === "active") ?? fail("Đơn không tồn tại hoặc đã hủy.");
  if (!lines.length) fail("Chưa chọn hàng trả.");
  let next = d;
  for (const l of lines) {
    const sold = order.lines.find((x) => x.productId === l.productId) ?? fail("Sản phẩm không có trong đơn.");
    if (!(l.qty > 0)) fail("Số lượng trả không hợp lệ.");
    if (l.qty > sold.qty - returnedQty(next, orderId, l.productId) + 1e-9) fail("Số lượng trả nhiều hơn số đã mua.");
    next = {
      ...next,
      returns: [...next.returns, { id: uid(), orderId, productId: l.productId, qty: l.qty, price: sold.price, date }],
      products: next.products.map((p) => (p.id === l.productId ? { ...p, stock: p.stock + l.qty } : p)),
    };
  }
  const over = orderPaid(next, orderId) - orderTotal(next, order);
  return over > 0 ? { ...next, payments: [...next.payments, { id: uid(), orderId, amount: -over, date }] } : next;
}

// Tiền thu được trừ vào đơn nợ cũ nhất trước.
export function collect(d: Data, customerId: string, amount: number, date: string): Data {
  if (!(amount > 0)) fail("Số tiền không hợp lệ.");
  if (amount > customerDebt(d, customerId)) fail("Số tiền thu nhiều hơn số còn nợ.");
  let left = amount;
  const payments = [...d.payments];
  const owing = d.orders.filter((o) => o.customerId === customerId).sort((a, b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code));
  for (const o of owing) {
    const part = Math.min(left, orderDebt(d, o));
    if (part <= 0) continue;
    payments.push({ id: uid(), orderId: o.id, amount: part, date });
    left -= part;
  }
  return { ...d, payments };
}

export function paySupplier(d: Data, supplierId: string, amount: number, date: string): Data {
  if (!(amount > 0)) fail("Số tiền không hợp lệ.");
  if (amount > supplierDebt(d, supplierId)) fail("Số tiền trả nhiều hơn số đang nợ nhà cung cấp.");
  return { ...d, supplierPayments: [...d.supplierPayments, { id: uid(), supplierId, amount, date }] };
}
