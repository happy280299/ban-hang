export const money = (n: number) => `${Math.round(n).toLocaleString("vi-VN")} đ`;
/** Số lượng: tối đa 3 chữ số lẻ, ví dụ 2,5. */
export const num = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
/** Đơn vị tính hay dùng. Vẫn gõ được đơn vị khác. */
export const UNITS = ["kg", "g", "tấn", "bao", "chai", "lọ", "hũ", "can", "lít", "ml", "gói", "hộp", "thùng", "túi", "cái", "bộ"];
export const DEFAULT_UNIT = "kg";
/** Số lượng kèm đơn vị, ví dụ "1.000 kg". */
export const qty = (n: number, unit: string) => `${num(n)} ${unit}`;

/**
 * Đọc số lượng người dùng gõ, tối đa 3 số lẻ.
 * "2,5" và "2.5" là 2,5; "1.000" và "1.000,5" thì dấu chấm là ngăn cách hàng nghìn.
 */
export function parseQty(s: string): number {
  let t = s.replace(/[^\d.,]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".").replace(/,/g, "");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  else { const i = t.lastIndexOf("."); if (i >= 0) t = t.slice(0, i).replace(/\./g, "") + t.slice(i); }
  const [int, dec = ""] = t.split(".");
  return Number(`${int || 0}.${dec.slice(0, 3) || 0}`);
}
/** Hiện số lượng trong ô nhập: không ngăn cách nghìn, dấu phẩy cho số lẻ. */
export const qtyInput = (n: number) => (n ? String(n).replace(".", ",") : "");

export const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
/** Cộng/trừ ngày trên chuỗi yyyy-mm-dd. */
export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const day = (iso: string) => iso.split("-").reverse().join("/");
export const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
export const digits = (s: string) => s.replace(/\D/g, "");
export const uid = () => Math.random().toString(36).slice(2, 10);
export const matchCustomer = (c: { name: string; phone: string }, q: string) =>
  fold(c.name).includes(fold(q.trim())) || (digits(q) !== "" && c.phone.includes(digits(q)));

/** Tải một file về máy. */
export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Xuất bảng ra CSV mở được bằng Excel (có BOM để giữ tiếng Việt). */
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const cell = (v: string | number) => (typeof v === "number" ? String(v) : `"${v.replace(/"/g, '""')}"`);
  download(name, "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), "text/csv;charset=utf-8");
}

/** Ngân hàng hay dùng và mã BIN (Napas) cho VietQR. */
export const BANKS: { bin: string; name: string }[] = [
  { bin: "970436", name: "Vietcombank" }, { bin: "970415", name: "VietinBank" }, { bin: "970418", name: "BIDV" },
  { bin: "970405", name: "Agribank" }, { bin: "970407", name: "Techcombank" }, { bin: "970422", name: "MB Bank" },
  { bin: "970416", name: "ACB" }, { bin: "970432", name: "VPBank" }, { bin: "970403", name: "Sacombank" },
  { bin: "970423", name: "TPBank" }, { bin: "970441", name: "VIB" }, { bin: "970443", name: "SHB" },
  { bin: "970437", name: "HDBank" }, { bin: "970448", name: "OCB" }, { bin: "970426", name: "MSB" },
  { bin: "970440", name: "SeABank" }, { bin: "970431", name: "Eximbank" }, { bin: "970449", name: "LPBank" },
  { bin: "970428", name: "Nam A Bank" }, { bin: "970409", name: "Bac A Bank" }, { bin: "970429", name: "SCB" },
  { bin: "970425", name: "ABBANK" }, { bin: "970412", name: "PVcomBank" }, { bin: "970419", name: "NCB" },
  { bin: "970452", name: "KienlongBank" },
];

/** Ảnh mã QR chuyển khoản (dịch vụ VietQR). Chưa cài đặt ngân hàng thì trả về null. */
export function vietQr(s: { bankBin: string; accountNo: string; accountName: string }, amount: number, info: string) {
  if (!s.bankBin || !s.accountNo) return null;
  const q = new URLSearchParams({ amount: String(Math.max(0, Math.round(amount))), addInfo: info, accountName: s.accountName });
  return `https://img.vietqr.io/image/${s.bankBin}-${encodeURIComponent(s.accountNo)}-compact2.png?${q}`;
}
