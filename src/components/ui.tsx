"use client";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { digits } from "@/lib/format";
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

export function Search({ value, onChange, placeholder }: { value: string; onChange: (s: string) => void; placeholder: string }) {
  return <input type="search" aria-label={placeholder} className={inputCls} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-2xl border border-line bg-card p-3", className)}>{children}</div>;
}

export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{title}</h1>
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

export const Empty =({ children }: { children: ReactNode }) => <p className="py-6 text-center text-sm text-muted">{children}</p>;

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
      <div role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()} className="max-h-[90dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-3xl bg-page p-4 sm:rounded-3xl">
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
