"use client";
import { useState, type ReactNode } from "react";
import { isLow } from "@/lib/logic";
import { NavLink, usePath } from "@/lib/nav";
import { useStore } from "@/lib/store";
import { Loading, Sheet, Spinner, cx } from "./ui";

type Tab = { href: string; label: string; full: string; icon: string };
const T = {
  dash: { href: "/tong-quan", label: "Tổng quan", full: "Tổng quan", icon: "M4 20V10M10 20V4M16 20v-8M22 20H2" },
  order: { href: "/len-don", label: "Lên đơn", full: "Lên đơn", icon: "M12 5v14M5 12h14" },
  orders: { href: "/don-hang", label: "Đơn", full: "Đơn hàng", icon: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" },
  customers: { href: "/khach-hang", label: "Khách", full: "Khách hàng", icon: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6s7 2 8 6" },
  debts: { href: "/cong-no", label: "Nợ", full: "Công nợ", icon: "M3 7h18v11H3zM3 11h18M7 15h4" },
  products: { href: "/hang", label: "Hàng", full: "Sản phẩm", icon: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" },
  stockIn: { href: "/nhap-hang", label: "Nhập", full: "Nhập hàng", icon: "M12 4v11M7 10l5 5 5-5M5 20h14" },
  suppliers: { href: "/nha-cung-cap", label: "NCC", full: "Nhà cung cấp", icon: "M3 7h11v10H3zM14 10h4l3 3v4h-7M7 20a2 2 0 100-4 2 2 0 000 4zM17 20a2 2 0 100-4 2 2 0 000 4z" },
  settings: { href: "/cai-dat", label: "Cài đặt", full: "Cài đặt", icon: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" },
} satisfies Record<string, Tab>;

// Desktop: thanh bên chia nhóm. Điện thoại: 5 tab hay dùng + nút "Thêm".
const groups: [string, Tab[]][] = [
  ["Bán hàng", [T.dash, T.order, T.orders, T.customers, T.debts]],
  ["Kho", [T.products, T.stockIn, T.suppliers]],
  ["", [T.settings]],
];
const bottom = [T.products, T.stockIn, T.order, T.orders, T.debts];
const more = [T.dash, T.customers, T.suppliers, T.settings];
const MORE_ICON = "M5 12h.01M12 12h.01M19 12h.01";

const Icon = ({ d, className }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={cx("size-6 shrink-0", className)} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePath();
  const { data, demo, busy, syncing, error, reset, signOut } = useStore();
  // Menu "Thêm" tự đóng khi chuyển trang: chỉ mở khi đang ở đúng trang lúc bấm.
  const [menuAt, setMenuAt] = useState<string | null>(null);
  const low = data.products.filter(isLow).length;
  const account = <button type="button" className="min-h-8 underline" onClick={demo ? reset : signOut}>{demo ? "Đặt lại dữ liệu mẫu" : "Đăng xuất"}</button>;
  const sync = syncing && <span role="status" className="flex items-center gap-1 text-brand"><Spinner className="size-3.5" />Đang cập nhật…</span>;
  const badge = (t: Tab) => t === T.products && low > 0 && <span className="ml-auto rounded-full bg-warn px-1.5 text-[10px] font-bold leading-4 text-on-brand">{low}</span>;

  return (
    <div className="min-h-dvh lg:pl-60">
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-60 flex-col overflow-y-auto border-r border-line bg-card px-3 py-6 lg:flex">
        <div className="px-3 pb-4">
          <p className="text-lg font-bold text-brand">{data.settings.shopName || "Kho nhà"}</p>
          {demo && <p className="text-xs text-muted">Đang dùng dữ liệu giả</p>}
        </div>
        {groups.map(([name, tabs]) => (
          <nav key={name || "end"} aria-label={name || "Khác"} className="space-y-1 pb-4">
            {name && <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">{name}</p>}
            {tabs.map((t) => (
              <NavLink key={t.href} href={t.href} className={cx("flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors", path === t.href ? "bg-soft text-brand" : "text-muted hover:bg-soft hover:text-ink")}>
                <Icon d={t.icon} className="size-5" />
                {t.full}
                {badge(t)}
              </NavLink>
            ))}
          </nav>
        ))}
        <div className="mt-auto space-y-2 px-3 text-xs text-muted">
          {sync}
          {account}
        </div>
      </aside>

      <div className="mx-auto max-w-2xl px-4 pb-28 pt-3 lg:max-w-6xl lg:px-8 lg:pb-10 lg:pt-8">
        <header className="mb-3 flex items-center justify-between text-xs text-muted lg:hidden">
          <span className="flex items-center gap-2">{data.settings.shopName || "Kho nhà"}{demo && " · dữ liệu giả"}{sync}</span>
          {account}
        </header>
        {error && <p role="alert" className="mb-3 rounded-xl border border-warn p-3 text-sm text-warn">{error}</p>}
        <main>{children}</main>
      </div>

      {busy && <Loading overlay label={busy} />}

      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto grid max-w-2xl grid-cols-6">
          {bottom.map((t) => (
            <NavLink key={t.href} href={t.href} className={cx("relative flex flex-col items-center gap-1 py-2 text-[11px]", path === t.href ? "font-bold text-brand" : "text-muted")}>
              <Icon d={t.icon} />
              {t.label}
              {t === T.products && low > 0 && <span className="absolute right-[22%] top-1 size-2 rounded-full bg-warn" aria-label={`${low} sản phẩm sắp hết`} />}
            </NavLink>
          ))}
          <button type="button" aria-haspopup="dialog" onClick={() => setMenuAt(path)} className={cx("flex flex-col items-center gap-1 py-2 text-[11px]", more.some((t) => t.href === path) ? "font-bold text-brand" : "text-muted")}>
            <Icon d={MORE_ICON} />
            Thêm
          </button>
        </div>
      </nav>
      {menuAt === path && (
        <Sheet title="Thêm" onClose={() => setMenuAt(null)}>
          <div className="grid grid-cols-2 gap-2">
            {more.map((t) => (
              <NavLink key={t.href} href={t.href} className={cx("flex min-h-16 items-center gap-3 rounded-2xl border px-4 font-semibold", path === t.href ? "border-brand bg-soft text-brand" : "border-line bg-card")}>
                <Icon d={t.icon} />
                {t.full}
              </NavLink>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
