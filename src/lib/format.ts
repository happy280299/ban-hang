export const money = (n: number) => `${Math.round(n).toLocaleString("vi-VN")} đ`;
export const num = (n: number) => n.toLocaleString("vi-VN");
export const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const day = (iso: string) => iso.split("-").reverse().join("/");
export const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
export const digits = (s: string) => s.replace(/\D/g, "");
export const uid = () => Math.random().toString(36).slice(2, 10);
export const matchCustomer = (c: { name: string; phone: string }, q: string) =>
  fold(c.name).includes(fold(q.trim())) || (digits(q) !== "" && c.phone.includes(digits(q)));
