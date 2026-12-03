import type { Data } from "./types";

// Dữ liệu giả để xem giao diện. Sẽ thay bằng Supabase ở bước 3.
export const seed: Data = {
  products: [
    { id: "p1", name: "Lúa giống A", sku: "LUA-A", price: 22000, stock: 875 },
    { id: "p2", name: "Lúa giống B", sku: "LUA-B", price: 19000, stock: 420 },
    { id: "p3", name: "Lúa giống C", sku: "LUA-C", price: 25000, stock: 35 },
  ],
  receipts: [
    { id: "r1", productId: "p1", qty: 1000, date: "2026-11-20" },
    { id: "r2", productId: "p2", qty: 500, date: "2026-11-25" },
    { id: "r3", productId: "p3", qty: 50, date: "2026-11-28" },
  ],
  customers: [
    { id: "c1", name: "Khách mẫu Một", phone: "0900000001" },
    { id: "c2", name: "Khách mẫu Hai", phone: "0900000002" },
    { id: "c3", name: "Khách mẫu Ba", phone: "0900000003" },
  ],
  orders: [
    { id: "o1", code: "D001", customerId: "c1", date: "2026-11-29", status: "active", lines: [{ productId: "p1", qty: 100, price: 22000 }] },
    { id: "o2", code: "D002", customerId: "c2", date: "2026-12-01", status: "active", lines: [{ productId: "p1", qty: 25, price: 22000 }, { productId: "p2", qty: 80, price: 18000 }] },
    { id: "o3", code: "D003", customerId: "c3", date: "2026-12-02", status: "active", lines: [{ productId: "p3", qty: 15, price: 25000 }] },
  ],
  payments: [
    { id: "t1", orderId: "o1", amount: 1000000, date: "2026-11-29" },
    { id: "t2", orderId: "o2", amount: 1990000, date: "2026-12-01" },
    { id: "t3", orderId: "o3", amount: 200000, date: "2026-12-02" },
  ],
};
