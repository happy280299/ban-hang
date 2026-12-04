// Truy vấn dữ liệu lớn (khách, đơn, phiếu nhập, thanh toán) theo trang.
// Supabase: hỏi database (supabase/upgrade-v4-scale.sql). Dữ liệu giả: tính trong máy bằng logic.ts.
// Hai bên phải cho cùng kết quả.
import { digits, fold, matchCustomer } from "./format";
import * as L from "./logic";
import type { Adjustment, Customer, Data, Order, OrderLine, OrderReturn, Payment, Receipt, Supplier, SupplierPayment } from "./types";

export type Page<T> = { items: T[]; count: number; sum: number };

export type OrderSummary = {
  id: string; code: string; date: string; status: Order["status"];
  customerId: string; customerName: string; customerPhone: string;
  subtotal: number; returned: number; discount: number; shipping: number;
  total: number; paid: number; debt: number; revenue: number; cogs: number;
};
export type OrderDetail = OrderSummary & { lines: OrderLine[]; returns: OrderReturn[]; payments: Payment[] };
export type CustomerBalance = Customer & { debt: number; orders: number; lastOrder?: string };
export type SupplierBalance = Supplier & { debt: number };
export type OrderStatus = "all" | "debt" | "paid" | "cancelled";
export type OrderFilter = { q?: string; from?: string; to?: string; status?: OrderStatus; customerId?: string };
export type CustomerSort = "name" | "debt" | "recent";
export type DashboardStats = {
  revenue: number; cogs: number; orders: number; collected: number;
  customerDebt: number; supplierDebt: number; stockValue: number;
  top: { productId: string; qty: number; value: number }[];
};
export type PaymentRow = Payment & { orderCode: string; orderStatus: Order["status"]; customerName: string };

export type Api = {
  customers: (q: string, sort: CustomerSort, onlyDebt: boolean, offset: number, limit: number) => Promise<Page<CustomerBalance>>;
  customer: (id: string) => Promise<CustomerBalance | null>;
  customerByPhone: (phone: string) => Promise<Customer | null>;
  customerPayments: (customerId: string, limit: number) => Promise<PaymentRow[]>;
  orders: (f: OrderFilter, offset: number, limit: number) => Promise<Page<OrderSummary>>;
  order: (id: string) => Promise<OrderDetail | null>;
  receipts: (offset: number, limit: number) => Promise<Page<Receipt>>;
  adjustments: (productId: string, limit: number) => Promise<Adjustment[]>;
  productUsed: (productId: string) => Promise<boolean>;
  supplierBalances: () => Promise<SupplierBalance[]>;
  supplierHistory: (supplierId: string, limit: number) => Promise<{ receipts: Receipt[]; payments: SupplierPayment[] }>;
  dashboard: (from: string, to: string) => Promise<DashboardStats>;
  /** Xuất Excel: toàn bộ lịch sử thu tiền. */
  allPayments: () => Promise<PaymentRow[]>;
  /** Bản sao lưu: toàn bộ dữ liệu. */
  backup: () => Promise<Data>;
};

/** Lấy hết các trang (dùng cho xuất Excel). */
export async function fetchAll<T>(get: (offset: number, limit: number) => Promise<Page<T>>): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const page = await get(out.length, 1000);
    out.push(...page.items);
    if (!page.items.length || out.length >= page.count) return out;
  }
}

const slice = <T,>(all: T[], offset: number, limit: number, sum = 0): Page<T> => ({ items: all.slice(offset, offset + limit), count: all.length, sum });

export function summarize(d: Data, o: Order): OrderSummary {
  const c = d.customers.find((x) => x.id === o.customerId);
  return {
    id: o.id, code: o.code, date: o.date, status: o.status,
    customerId: o.customerId, customerName: c?.name ?? "", customerPhone: c?.phone ?? "",
    subtotal: L.orderSubtotal(o), returned: L.orderReturned(d, o), discount: o.discount, shipping: o.shipping,
    total: L.orderTotal(d, o), paid: L.orderPaid(d, o.id), debt: L.orderDebt(d, o), revenue: L.orderRevenue(d, o), cogs: L.orderCogs(d, o),
  };
}

const balance = (d: Data, c: Customer): CustomerBalance => {
  const mine = d.orders.filter((o) => o.customerId === c.id);
  const dates = mine.map((o) => o.date).sort();
  return { ...c, debt: L.customerDebt(d, c.id), orders: mine.filter((o) => o.status === "active").length, lastOrder: dates[dates.length - 1] };
};

const paymentRow = (d: Data, p: Payment): PaymentRow => {
  const o = d.orders.find((x) => x.id === p.orderId);
  return { ...p, orderCode: o?.code ?? "", orderStatus: o?.status ?? "active", customerName: d.customers.find((c) => c.id === o?.customerId)?.name ?? "" };
};

/** Chế độ dữ liệu giả: trả lời từ dữ liệu trong trình duyệt. */
export function demoApi(get: () => Data): Api {
  return {
    async customers(q, sort, onlyDebt, offset, limit) {
      const d = get();
      const list = d.customers.filter((c) => !q.trim() || matchCustomer(c, q)).map((c) => balance(d, c)).filter((c) => !onlyDebt || c.debt > 0);
      list.sort((a, b) =>
        sort === "debt" ? b.debt - a.debt || a.name.localeCompare(b.name)
        : sort === "recent" ? (b.lastOrder ?? "").localeCompare(a.lastOrder ?? "") || a.name.localeCompare(b.name)
        : a.name.localeCompare(b.name));
      return slice(list, offset, limit, list.reduce((s, c) => s + c.debt, 0));
    },
    async customer(id) {
      const d = get();
      const c = d.customers.find((x) => x.id === id);
      return c ? balance(d, c) : null;
    },
    async customerByPhone(phone) {
      return get().customers.find((c) => c.phone === digits(phone)) ?? null;
    },
    async customerPayments(customerId, limit) {
      const d = get();
      const ids = new Set(d.orders.filter((o) => o.customerId === customerId).map((o) => o.id));
      return d.payments.filter((p) => ids.has(p.orderId)).reverse().slice(0, limit).map((p) => paymentRow(d, p));
    },
    async orders(f, offset, limit) {
      const d = get();
      const list = [...d.orders].reverse().map((o) => summarize(d, o)).filter((s) => {
        if (f.from && s.date < f.from) return false;
        if (f.to && s.date > f.to) return false;
        if (f.customerId && s.customerId !== f.customerId) return false;
        if (f.status === "cancelled" && s.status !== "cancelled") return false;
        if (f.status === "debt" && !s.debt) return false;
        if (f.status === "paid" && (s.status === "cancelled" || s.debt > 0)) return false;
        const q = f.q?.trim();
        return !q || fold(`${s.code} ${s.customerName}`).includes(fold(q)) || (digits(q) !== "" && s.customerPhone.includes(digits(q)));
      });
      return slice(list, offset, limit, list.filter((s) => s.status === "active").reduce((x, s) => x + s.total, 0));
    },
    async order(id) {
      const d = get();
      const o = d.orders.find((x) => x.id === id);
      if (!o) return null;
      return { ...summarize(d, o), lines: o.lines, returns: d.returns.filter((r) => r.orderId === id), payments: d.payments.filter((p) => p.orderId === id) };
    },
    async receipts(offset, limit) {
      const list = [...get().receipts].reverse().sort((a, b) => b.date.localeCompare(a.date));
      return slice(list, offset, limit);
    },
    async adjustments(productId, limit) {
      return get().adjustments.filter((a) => a.productId === productId).reverse().slice(0, limit);
    },
    async productUsed(productId) {
      return L.productUsed(get(), productId);
    },
    async supplierBalances() {
      const d = get();
      return d.suppliers.map((s) => ({ ...s, debt: L.supplierDebt(d, s.id) }));
    },
    async supplierHistory(supplierId, limit) {
      const d = get();
      return {
        receipts: d.receipts.filter((r) => r.supplierId === supplierId).reverse().slice(0, limit),
        payments: d.supplierPayments.filter((p) => p.supplierId === supplierId).reverse().slice(0, limit),
      };
    },
    async dashboard(from, to) {
      const d = get();
      const inRange = (x: string) => x >= from && x <= to;
      const orders = d.orders.filter((o) => o.status === "active" && inRange(o.date));
      const sold = new Map<string, { qty: number; value: number }>();
      for (const o of orders) for (const l of o.lines) {
        const q = l.qty - L.returnedQty(d, o.id, l.productId);
        if (q <= 0) continue;
        const cur = sold.get(l.productId) ?? { qty: 0, value: 0 };
        sold.set(l.productId, { qty: cur.qty + q, value: cur.value + L.lineValue(q, l.price) });
      }
      return {
        revenue: orders.reduce((s, o) => s + L.orderRevenue(d, o), 0),
        cogs: orders.reduce((s, o) => s + L.orderCogs(d, o), 0),
        orders: orders.length,
        collected: d.payments.filter((p) => inRange(p.date)).reduce((s, p) => s + p.amount, 0),
        customerDebt: d.orders.reduce((s, o) => s + L.orderDebt(d, o), 0),
        supplierDebt: d.suppliers.reduce((s, x) => s + Math.max(0, L.supplierDebt(d, x.id)), 0),
        stockValue: L.stockValue(d),
        top: [...sold].map(([productId, x]) => ({ productId, ...x })).sort((a, b) => b.value - a.value).slice(0, 5),
      };
    },
    async allPayments() {
      const d = get();
      return d.payments.map((p) => paymentRow(d, p));
    },
    async backup() {
      return get();
    },
  };
}
