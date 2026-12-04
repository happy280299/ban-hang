import { uid } from "./format";
import * as L from "./logic";
import type { Customer, Data, Part, Product, Settings, Supplier } from "./types";

export type Actions = {
  saveProduct: (p: Product) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  adjustStock: (productId: string, stock: number, reason: string, date: string) => Promise<void>;
  saveCustomer: (c: Customer) => Promise<void>;
  saveSupplier: (s: Supplier) => Promise<void>;
  receive: (r: L.NewReceipt) => Promise<void>;
  cancelReceipt: (id: string) => Promise<void>;
  /** Trả về id đơn vừa tạo. */
  createOrder: (o: L.NewOrder) => Promise<string>;
  cancelOrder: (id: string) => Promise<void>;
  returnItems: (orderId: string, lines: { productId: string; qty: number }[], date: string) => Promise<void>;
  collect: (customerId: string, amount: number, date: string) => Promise<void>;
  paySupplier: (supplierId: string, amount: number, date: string) => Promise<void>;
  saveSettings: (s: Settings) => Promise<void>;
};

/**
 * Mỗi thao tác làm thay đổi phần danh mục nào: sau khi lưu chỉ tải lại phần đó.
 * Các truy vấn theo trang (đơn, khách...) luôn được hỏi lại sau mỗi lần lưu.
 */
export const touches: Record<keyof Actions, Part[]> = {
  saveProduct: ["products"],
  deleteProduct: ["products"],
  adjustStock: ["products"],
  saveCustomer: [],
  saveSupplier: ["suppliers"],
  receive: ["products"],
  cancelReceipt: ["products"],
  createOrder: ["products"],
  cancelOrder: ["products"],
  returnItems: ["products"],
  collect: [],
  paySupplier: [],
  saveSettings: ["settings"],
};

// Chế độ dữ liệu giả: kiểm tra và áp dụng quy tắc ngay trong trình duyệt.
export function localActions(get: () => Data, set: (d: Data) => void): Actions {
  const apply = async (fn: (d: Data) => Data) => set(fn(get()));
  return {
    saveProduct: (p) => apply((d) => L.saveProduct(d, p)),
    deleteProduct: (id) => apply((d) => L.deleteProduct(d, id)),
    adjustStock: (id, stock, reason, date) => apply((d) => L.adjustStock(d, id, stock, reason, date)),
    saveCustomer: (c) => apply((d) => L.saveCustomer(d, c)),
    saveSupplier: (s) => apply((d) => L.saveSupplier(d, s)),
    receive: (r) => apply((d) => L.receive(d, r)),
    cancelReceipt: (id) => apply((d) => L.cancelReceipt(d, id)),
    async createOrder(o) {
      const id = uid();
      await apply((d) => L.createOrder(d, o, id));
      return id;
    },
    cancelOrder: (id) => apply((d) => L.cancelOrder(d, id)),
    returnItems: (orderId, lines, date) => apply((d) => L.returnItems(d, orderId, lines, date)),
    collect: (id, amount, date) => apply((d) => L.collect(d, id, amount, date)),
    paySupplier: (id, amount, date) => apply((d) => L.paySupplier(d, id, amount, date)),
    saveSettings: (s) => apply((d) => L.saveSettings(d, s)),
  };
}
