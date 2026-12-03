import { digits, uid } from "./format";
import type { Data, Order, OrderLine } from "./types";

export const orderTotal = (o: Order) => o.lines.reduce((s, l) => s + l.qty * l.price, 0);
export const orderPaid = (d: Data, id: string) => d.payments.filter((p) => p.orderId === id).reduce((s, p) => s + p.amount, 0);
export const orderDebt = (d: Data, o: Order) => (o.status === "cancelled" ? 0 : Math.max(0, orderTotal(o) - orderPaid(d, o.id)));
export const customerDebt = (d: Data, id: string) => d.orders.filter((o) => o.customerId === id).reduce((s, o) => s + orderDebt(d, o), 0);
export const phoneOwner = (d: Data, phone: string, exceptId?: string) =>
  digits(phone) ? d.customers.find((c) => c.id !== exceptId && c.phone === digits(phone)) : undefined;

export type NewOrder = { customerId?: string; newCustomer?: { name: string; phone: string }; lines: OrderLine[]; paid: number; date: string };

export function createOrder(d: Data, input: NewOrder): Data {
  const need = new Map<string, number>();
  for (const l of input.lines) need.set(l.productId, (need.get(l.productId) ?? 0) + l.qty);
  for (const [id, qty] of need) if (qty > (d.products.find((p) => p.id === id)?.stock ?? 0)) return d;

  let customers = d.customers;
  let customerId = input.customerId;
  if (input.newCustomer) {
    customerId = uid();
    customers = [...customers, { id: customerId, name: input.newCustomer.name.trim(), phone: digits(input.newCustomer.phone) }];
  }
  if (!customerId) return d;
  const next = Math.max(0, ...d.orders.map((o) => Number(o.code.slice(1)))) + 1;
  const order: Order = { id: uid(), code: `D${String(next).padStart(3, "0")}`, customerId, date: input.date, lines: input.lines, status: "active" };
  return {
    ...d,
    customers,
    orders: [...d.orders, order],
    payments: input.paid > 0 ? [...d.payments, { id: uid(), orderId: order.id, amount: input.paid, date: input.date }] : d.payments,
    products: d.products.map((p) => ({ ...p, stock: p.stock - (need.get(p.id) ?? 0) })),
  };
}

export function cancelOrder(d: Data, id: string): Data {
  const order = d.orders.find((o) => o.id === id);
  if (!order || order.status === "cancelled") return d;
  return {
    ...d,
    orders: d.orders.map((o) => (o.id === id ? { ...o, status: "cancelled" } : o)),
    products: d.products.map((p) => ({ ...p, stock: p.stock + order.lines.filter((l) => l.productId === p.id).reduce((s, l) => s + l.qty, 0) })),
  };
}

// Tiền thu được trừ vào đơn nợ cũ nhất trước.
export function collect(d: Data, customerId: string, amount: number, date: string): Data {
  let left = Math.min(amount, customerDebt(d, customerId));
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
