// Số lượng (qty, stock) có thể là số lẻ, tối đa 3 chữ số thập phân. Tiền luôn là số nguyên (đồng).

/** cost: giá vốn bình quân của một đơn vị, tự cập nhật khi nhập hàng. */
export type Product = {
  id: string; name: string; image?: string; sku: string; unit: string;
  price: number; cost: number; stock: number; minStock: number; active: boolean;
};
/** paid: số tiền đã trả nhà cung cấp ngay lúc nhập. */
export type Receipt = {
  id: string; productId: string; qty: number; cost: number; supplierId?: string; paid: number;
  date: string; status: "active" | "cancelled";
};
/** Điều chỉnh tồn kho bằng tay (kiểm kê, hư hỏng...). delta âm là giảm. */
export type Adjustment = { id: string; productId: string; delta: number; reason: string; date: string };
export type Customer = { id: string; name: string; phone: string };
export type Supplier = { id: string; name: string; phone: string };
/** cost: giá vốn tại lúc bán, để tính lãi. */
export type OrderLine = { productId: string; qty: number; price: number; cost: number };
export type Order = {
  id: string; code: string; customerId: string; date: string; lines: OrderLine[];
  discount: number; shipping: number; status: "active" | "cancelled";
};
/** Khách trả lại một phần hàng của đơn. */
export type OrderReturn = { id: string; orderId: string; productId: string; qty: number; price: number; date: string };
/** amount âm là tiền hoàn lại cho khách. */
export type Payment = { id: string; orderId: string; amount: number; date: string };
export type SupplierPayment = { id: string; supplierId: string; amount: number; date: string };
export type Settings = { shopName: string; address: string; phone: string; bankBin: string; accountNo: string; accountName: string };

export type Data = {
  products: Product[]; receipts: Receipt[]; adjustments: Adjustment[];
  customers: Customer[]; suppliers: Supplier[];
  orders: Order[]; returns: OrderReturn[]; payments: Payment[]; supplierPayments: SupplierPayment[];
  settings: Settings;
};
/** Danh mục: phần dữ liệu nhỏ, tải hết khi mở app. Phần còn lại hỏi theo trang (xem api.ts). */
export type Catalog = Pick<Data, "products" | "suppliers" | "settings">;
export type Part = keyof Catalog;
