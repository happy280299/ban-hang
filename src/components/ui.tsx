"use client";
import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { digits, parseQty, qtyInput } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Product } from "@/lib/types";

export const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export function Button({ variant = "primary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-brand text-on-brand",
    ghost: "border border-line bg-card text-ink",
    danger: "border border-warn text-warn bg-card",
  };
  return <button type="button" {...p} className={cx("min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-40", styles[variant], className)} />;
}

const inputCls = "min-h-11 w-full rounded-xl border border-line bg-card px-3 text-base text-ink placeholder:text-muted";

export function Field({ label, error, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm text-muted">{label}</span>
      <input {...p} className={cx(inputCls, p.className, error && "border-warn")} />
      {error && <span className="block text-sm text-warn">{error}</span>}
    </label>
  );
}

export function MoneyField({ value, onChange, ...p }: { label: string; value: number; onChange: (n: number) => void; error?: string; placeholder?: string }) {
  return <Field {...p} inputMode="numeric" value={value ? value.toLocaleString("vi-VN") : ""} onChange={(e) => onChange(Number(digits(e.target.value)))} />;
}

/** Ô số lượng, nhận số lẻ (2,5). Giữ nguyên chữ đang gõ cho tới khi số thực sự đổi. */
export function QtyField({ value, onChange, ...p }: { label: string; value: number; onChange: (n: number) => void; error?: string; placeholder?: string }) {
  const [text, setText] = useState(qtyInput(value));
  const shown = parseQty(text) === value ? text : qtyInput(value);
  return <Field {...p} inputMode="decimal" value={shown} onChange={(e) => { setText(e.target.value); onChange(parseQty(e.target.value)); }} />;
}

export function Select({ label, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm text-muted">{label}</span>
      <select {...p} className={cx("min-h-11 w-full rounded-xl border border-line bg-card px-3 text-base text-ink", p.className)}>{children}</select>
    </label>
  );
}

/** Nhóm nút chọn một (bộ lọc, chế độ). */
export function Tabs<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: [T, string][]; className?: string }) {
  return (
    <div role="group" className={cx("flex gap-1 overflow-x-auto rounded-xl bg-soft p-1", className)}>
      {options.map(([v, label]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={cx("min-h-10 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold", value === v ? "bg-card text-brand shadow-sm" : "text-muted")}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Ô số liệu cho trang Tổng quan. */
export function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "brand" | "warn" }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className={cx("text-2xl font-bold tabular-nums", tone === "brand" && "text-brand", tone === "warn" && "text-warn")}>{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </Card>
  );
}

/** Một dòng "nhãn ... giá trị". */
export const Line = ({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) => (
  <p className={cx("flex justify-between gap-3 text-sm", className)}><span className="text-muted">{label}</span><span className="text-right font-semibold tabular-nums">{children}</span></p>
);

/** Lưới danh sách: 1 cột trên điện thoại, nhiều cột trên desktop. */
export const gridCls = "grid gap-3 lg:grid-cols-2 xl:grid-cols-3";
/** Thẻ bấm được: cao bằng nhau trong lưới, viền sáng khi rê chuột. */
export const tapCard = "h-full transition-colors hover:border-brand";

export function Search({ value, onChange, placeholder }: { value: string; onChange: (s: string) => void; placeholder: string }) {
  return <input type="search" aria-label={placeholder} className={cx(inputCls, "lg:max-w-md")} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-2xl border border-line bg-card p-3", className)}>{children}</div>;
}

export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h1 className="text-xl font-bold lg:text-2xl">{title}</h1>
        {action}
      </div>
      {children}
    </section>
  );
}

export const Spinner = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={cx("size-5 shrink-0 animate-spin", className)} fill="none" aria-hidden>
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" className="opacity-25" />
    <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/** Màn hình chờ. overlay: phủ mờ lên trang hiện tại và chặn bấm; không thì chiếm cả màn hình. */
export function Loading({ label = "Đang tải…", overlay }: { label?: string; overlay?: boolean }) {
  return (
    <div role="status" aria-live="polite" className={cx("grid place-items-center", overlay ? "fixed inset-0 z-30 bg-black/30" : "min-h-dvh bg-page")}>
      <p className="flex items-center gap-3 rounded-xl bg-card px-4 py-3 text-sm font-semibold text-ink shadow-sm">
        <Spinner className="text-brand" />
        {label}
      </p>
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="py-6 text-center text-sm text-muted">{children}</p>;

/** Chân danh sách theo trang: báo lỗi, chờ tải, nút "Xem thêm" hoặc dòng trống. */
export function ListFooter({ list, empty }: { list: { items: unknown[]; count: number; loading: boolean; error: string; hasMore: boolean; loadMore: () => void }; empty: ReactNode }) {
  if (list.error) return <p role="alert" className="py-4 text-center text-sm text-warn">{list.error}</p>;
  if (list.loading && !list.items.length) return <p role="status" className="flex items-center justify-center gap-2 py-6 text-sm text-muted"><Spinner className="text-brand" />Đang tải…</p>;
  if (!list.items.length) return <Empty>{empty}</Empty>;
  if (!list.hasMore) return null;
  return (
    <Button variant="ghost" className="flex w-full items-center justify-center gap-2" disabled={list.loading} onClick={list.loadMore}>
      {list.loading ? <><Spinner />Đang tải…</> : `Xem thêm (còn ${list.count - list.items.length})`}
    </Button>
  );
}

/** Chờ tải trong một khối nhỏ (trong hộp thoại, thẻ). */
export const Pending = ({ error }: { error?: string }) =>
  error ? <p role="alert" className="py-4 text-center text-sm text-warn">{error}</p>
  : <p role="status" className="flex items-center justify-center gap-2 py-4 text-sm text-muted"><Spinner className="text-brand" />Đang tải…</p>;

export function Thumb({ product }: { product: Product }) {
  return product.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={product.image} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
  ) : (
    <div aria-hidden className="grid size-14 shrink-0 place-items-center rounded-xl bg-soft text-lg font-bold text-brand">{product.sku.slice(-1)}</div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { error } = useStore();
  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()} className="max-h-[90dvh] w-full max-w-md space-y-3 overflow-y-auto lg:max-w-lg rounded-t-3xl bg-page p-4 sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <Button variant="ghost" onClick={onClose}>Đóng</Button>
        </div>
        {error && <p role="alert" className="rounded-xl border border-warn p-3 text-sm text-warn">{error}</p>}
        {children}
      </div>
    </div>
  );
}
