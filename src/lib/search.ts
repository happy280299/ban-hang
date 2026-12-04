"use client";
import { useEffect, useState } from "react";
import { digits, fold } from "./format";
import { useQuery } from "./query";
import { searchProducts } from "./remote";
import { useStore } from "./store";
import type { Customer, Product } from "./types";

/** Số dòng tối đa hiện trong dropdown. Lấy thêm 1 dòng để biết còn kết quả nữa hay không. */
export const PAGE = 20;

type Result<T> = { items: T[]; more: boolean; loading: boolean; error: string };

/** Giá trị chỉ đổi sau khi người dùng ngừng gõ `ms` mili giây. */
export function useDebounced(value: string, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Tìm khách trên server (dữ liệu giả: trong máy). Ô trống: khách mua gần nhất. */
export function useCustomerSearch(q: string): Result<Customer> {
  const term = useDebounced(q.trim(), 250);
  const r = useQuery((api) => api.customers(term, term ? "name" : "recent", false, 0, term ? PAGE + 1 : 5), [term]);
  const all = r.data?.items ?? [];
  return { items: all.slice(0, PAGE), more: (r.data?.count ?? 0) > PAGE, loading: r.loading || term !== q.trim(), error: r.error };
}

/** Tìm sản phẩm theo tên/SKU. Ô trống: hàng đang bán, còn tồn trước. Có chữ: Supabase thì gọi API. */
export function useProductSearch(q: string, activeOnly = true): Result<Product> {
  const { data, demo } = useStore();
  const term = useDebounced(q.trim(), 250);
  const remote = useQuery(() => searchProducts(term, activeOnly, PAGE + 1), [term, activeOnly], !demo && !!term);
  const pool = data.products.filter((p) => !activeOnly || p.active);
  const all = !term
    ? [...pool].sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0))
    : demo ? pool.filter((p) => fold(`${p.name} ${p.sku}`).includes(fold(term))) : remote.data ?? [];
  const waiting = term !== q.trim() || (!demo && !!term && remote.loading);
  return { items: all.slice(0, PAGE), more: all.length > PAGE, loading: waiting, error: !demo && term ? remote.error : "" };
}

/** Khách khác đang dùng số điện thoại này (kiểm tra trên server khi đã gõ đủ 9 số). */
export function usePhoneOwner(phone: string, exceptId = "") {
  const d = useDebounced(digits(phone), 300);
  const enabled = d.length >= 9;
  const q = useQuery((api) => api.customerByPhone(d), [d], enabled);
  const owner = enabled && q.data && q.data.phone === d && q.data.id !== exceptId ? q.data : undefined;
  // Đang chờ kết quả cho đúng số vừa gõ: chưa cho lưu.
  const checking = digits(phone).length >= 9 && (d !== digits(phone) || q.loading);
  return { owner, checking };
}
