"use client";
import type { ReactNode } from "react";
import { NavLink, usePath } from "@/lib/nav";
import { useStore } from "@/lib/store";
import { Loading, Spinner, cx } from "./ui";

const tabs = [
  { href: "/hang", label: "Hàng", icon: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" },
  { href: "/nhap-hang", label: "Nhập", icon: "M12 4v11M7 10l5 5 5-5M5 20h14" },
  { href: "/len-don", label: "Lên đơn", icon: "M12 5v14M5 12h14" },
  { href: "/don-hang", label: "Đơn", icon: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" },
  { href: "/khach-hang", label: "Khách", icon: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6s7 2 8 6" },
  { href: "/cong-no", label: "Nợ", icon: "M3 7h18v11H3zM3 11h18M7 15h4" },
];

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePath();
  const { demo, busy, syncing, error, reset, signOut } = useStore();
  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 pb-28 pt-3">
      <header className="mb-3 flex items-center justify-between text-xs text-muted">
        <span className="flex items-center gap-2">
          Kho nhà{demo && " · dữ liệu giả"}
          {syncing && <span role="status" className="flex items-center gap-1 text-brand"><Spinner className="size-3.5" />Đang cập nhật…</span>}
        </span>
        <button type="button" className="min-h-8 underline" onClick={demo ? reset : signOut}>{demo ? "Đặt lại dữ liệu mẫu" : "Đăng xuất"}</button>
      </header>
      {error && <p role="alert" className="mb-3 rounded-xl border border-warn p-3 text-sm text-warn">{error}</p>}
      <main>{children}</main>
      {busy && <Loading overlay label={busy} />}
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-2xl grid-cols-6">
          {tabs.map((t) => (
            <NavLink key={t.href} href={t.href} className={cx("flex flex-col items-center gap-1 py-2 text-[11px]", path === t.href ? "font-bold text-brand" : "text-muted")}>
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.icon} /></svg>
              {t.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
