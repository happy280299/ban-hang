import { digits, uid } from "./format";
import { cancelOrder, collect, createOrder, type NewOrder } from "./logic";
import type { Customer, Data, Product } from "./types";

export type Actions = {
  saveProduct: (p: Product) => Promise<void>;
  saveCustomer: (c: Customer) => Promise<void>;
  receive: (productId: string, qty: number, date: string) => Promise<void>;
  createOrder: (o: NewOrder) => Promise<void>;
  cancelOrder: (id: string) => Promise<void>;
  collect: (customerId: string, amount: number, date: string) => Promise<void>;
};

// Chế độ dữ liệu giả: áp dụng quy tắc ngay trong trình duyệt.
export function localActions(update: (fn: (d: Data) => Data) => void): Actions {
  const upsert = <T extends { id: string }>(list: T[], item: T) =>
    item.id ? list.map((x) => (x.id === item.id ? item : x)) : [...list, { ...item, id: uid() }];
  return {
    async saveProduct(p) { update((d) => ({ ...d, products: upsert(d.products, p) })); },
    async saveCustomer(c) { update((d) => ({ ...d, customers: upsert(d.customers, { ...c, name: c.name.trim(), phone: digits(c.phone) }) })); },
    async receive(productId, qty, date) {
      update((d) => ({ ...d, receipts: [...d.receipts, { id: uid(), productId, qty, date }], products: d.products.map((p) => (p.id === productId ? { ...p, stock: p.stock + qty } : p)) }));
    },
    async createOrder(o) { update((d) => createOrder(d, o)); },
    async cancelOrder(id) { update((d) => cancelOrder(d, id)); },
    async collect(customerId, amount, date) { update((d) => collect(d, customerId, amount, date)); },
  };
}
