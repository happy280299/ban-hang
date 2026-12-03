export type Product = { id: string; name: string; image?: string; sku: string; price: number; stock: number };
export type Receipt = { id: string; productId: string; qty: number; date: string };
export type Customer = { id: string; name: string; phone: string };
export type OrderLine = { productId: string; qty: number; price: number };
export type Payment = { id: string; orderId: string; amount: number; date: string };
export type Order = { id: string; code: string; customerId: string; date: string; lines: OrderLine[]; status: "active" | "cancelled" };
export type Data = { products: Product[]; receipts: Receipt[]; customers: Customer[]; orders: Order[]; payments: Payment[] };
