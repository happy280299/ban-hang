import { DEFAULT_UNIT } from "./format";
import type { Data, Settings } from "./types";

const settings: Settings = { shopName: "Cửa hàng mẫu", address: "", phone: "", bankBin: "", accountNo: "", accountName: "" };

// Dữ liệu giả để xem giao diện khi chưa nối Supabase.
export const seed: Data = {
  products: [
    { id: "p1", name: "Lúa giống A", sku: "LUA-A", unit: "kg", price: 22000, cost: 17000, stock: 875, minStock: 100, active: true },
    { id: "p2", name: "Lúa giống B", sku: "LUA-B", unit: "kg", price: 19000, cost: 15000, stock: 420, minStock: 100, active: true },
    { id: "p3", name: "Lúa giống C", sku: "LUA-C", unit: "bao", price: 25000, cost: 20000, stock: 35, minStock: 40, active: true },
  ],
  receipts: [
    { id: "r1", productId: "p1", qty: 1000, cost: 17000, supplierId: "s1", paid: 17000000, date: "2026-11-20", status: "active" },
    { id: "r2", productId: "p2", qty: 500, cost: 15000, supplierId: "s1", paid: 5000000, date: "2026-11-25", status: "active" },
    { id: "r3", productId: "p3", qty: 50, cost: 20000, paid: 1000000, date: "2026-11-28", status: "active" },
  ],
  adjustments: [],
  customers: [
    { id: "c1", name: "Khách mẫu Một", phone: "0900000001" },
    { id: "c2", name: "Khách mẫu Hai", phone: "0900000002" },
    { id: "c3", name: "Khách mẫu Ba", phone: "0900000003" },
  ],
  suppliers: [{ id: "s1", name: "Đại lý giống mẫu", phone: "0900000009" }],
  orders: [
    { id: "o1", code: "D001", customerId: "c1", date: "2026-11-29", status: "active", discount: 0, shipping: 0, lines: [{ productId: "p1", qty: 100, price: 22000, cost: 17000 }] },
    { id: "o2", code: "D002", customerId: "c2", date: "2026-12-01", status: "active", discount: 10000, shipping: 20000, lines: [{ productId: "p1", qty: 25, price: 22000, cost: 17000 }, { productId: "p2", qty: 80, price: 18000, cost: 15000 }] },
    { id: "o3", code: "D003", customerId: "c3", date: "2026-12-02", status: "active", discount: 0, shipping: 0, lines: [{ productId: "p3", qty: 15, price: 25000, cost: 20000 }] },
  ],
  returns: [],
  payments: [
    { id: "t1", orderId: "o1", amount: 1000000, date: "2026-11-29" },
    { id: "t2", orderId: "o2", amount: 1990000, date: "2026-12-01" },
    { id: "t3", orderId: "o3", amount: 200000, date: "2026-12-02" },
  ],
  supplierPayments: [],
  settings,
};

/** Dữ liệu giả lưu trong trình duyệt từ bản cũ: bổ sung các trường mới. */
export function upgrade(raw: Partial<Data>): Data {
  return {
    products: (raw.products ?? []).map((p) => ({ ...p, cost: p.cost ?? 0, minStock: p.minStock ?? 0, active: p.active ?? true, unit: p.unit || DEFAULT_UNIT })),
    receipts: (raw.receipts ?? []).map((r) => ({ ...r, cost: r.cost ?? 0, paid: r.paid ?? 0, status: r.status ?? "active" })),
    adjustments: raw.adjustments ?? [],
    customers: raw.customers ?? [],
    suppliers: raw.suppliers ?? [],
    orders: (raw.orders ?? []).map((o) => ({ ...o, discount: o.discount ?? 0, shipping: o.shipping ?? 0, lines: o.lines.map((l) => ({ ...l, cost: l.cost ?? 0 })) })),
    returns: raw.returns ?? [],
    payments: raw.payments ?? [],
    supplierPayments: raw.supplierPayments ?? [],
    settings: { ...settings, ...raw.settings },
  };
}
