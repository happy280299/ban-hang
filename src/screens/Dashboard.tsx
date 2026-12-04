"use client";
import { useState } from "react";
import { Card, Empty, Line, Page, Pending, Stat, Tabs, Thumb } from "@/components/ui";
import { addDays, day, money, qty, today } from "@/lib/format";
import { NavLink } from "@/lib/nav";
import { isLow } from "@/lib/logic";
import { useQuery } from "@/lib/query";
import { useStore } from "@/lib/store";

type Period = "today" | "week" | "month" | "lastMonth";

/** Khoảng ngày [from, to] của từng kỳ báo cáo. */
function range(p: Period): [string, string] {
  const t = today();
  const first = `${t.slice(0, 8)}01`;
  if (p === "today") return [t, t];
  if (p === "week") return [addDays(t, -6), t];
  if (p === "month") return [first, t];
  const lastEnd = addDays(first, -1);
  return [`${lastEnd.slice(0, 8)}01`, lastEnd];
}

export default function Dashboard() {
  const { data } = useStore();
  const [period, setPeriod] = useState<Period>("today");
  const [from, to] = range(period);
  const stats = useQuery((api) => api.dashboard(from, to), [from, to]);
  const st = stats.data;
  const dash = (n: number | undefined) => (n === undefined ? "…" : money(n));
  const revenue = st?.revenue ?? 0;
  const profit = st ? st.revenue - st.cogs : undefined;
  const noCost = data.products.filter((p) => p.active && !p.cost).length;
  const top = st?.top ?? [];
  const low = data.products.filter(isLow).sort((a, b) => a.stock / a.minStock - b.stock / b.minStock);

  return (
    <Page title="Tổng quan">
      <Tabs className="lg:max-w-xl" value={period} onChange={setPeriod} options={[["today", "Hôm nay"], ["week", "7 ngày"], ["month", "Tháng này"], ["lastMonth", "Tháng trước"]]} />
      <p className="text-sm text-muted">{from === to ? day(from) : `${day(from)} – ${day(to)}`}</p>
      {stats.error && <Pending error={stats.error} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Doanh thu" value={dash(st?.revenue)} hint={st ? `${st.orders} đơn` : undefined} />
        <Stat label="Lãi gộp" value={dash(profit)} tone={(profit ?? 0) >= 0 ? "brand" : "warn"} hint={revenue && profit !== undefined ? `${Math.round((profit / revenue) * 100)}% doanh thu` : undefined} />
        <Stat label="Tiền đã thu" value={dash(st?.collected)} hint="Gồm thu nợ đơn cũ" />
        <Stat label="Giá trị tồn kho" value={dash(st?.stockValue)} hint="Theo giá vốn" />
      </div>
      {noCost > 0 && <p className="rounded-xl bg-soft p-3 text-sm text-muted">{noCost} sản phẩm chưa có giá vốn nên lãi đang tính cao hơn thực tế. Nhập hàng có giá nhập để cập nhật.</p>}

      <div className="grid gap-3 lg:grid-cols-2">
        <NavLink href="/cong-no" className="block"><Stat label="Khách đang nợ" value={dash(st?.customerDebt)} tone={st?.customerDebt ? "warn" : undefined} hint="Xem Công nợ →" /></NavLink>
        <NavLink href="/nha-cung-cap" className="block"><Stat label="Đang nợ nhà cung cấp" value={dash(st?.supplierDebt)} tone={st?.supplierDebt ? "warn" : undefined} hint="Xem Nhà cung cấp →" /></NavLink>
      </div>

      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <Card className="space-y-2">
          <h2 className="font-semibold">Bán chạy</h2>
          {top.map((x, i) => {
            const p = data.products.find((y) => y.id === x.productId);
            return <Line key={x.productId} label={`${i + 1}. ${p?.name ?? ""} · ${qty(x.qty, p?.unit ?? "")}`}>{money(x.value)}</Line>;
          })}
          {!st ? <Pending error={stats.error} /> : !top.length && <Empty>Chưa bán được hàng trong kỳ này.</Empty>}
        </Card>
        <Card className="space-y-2">
          <h2 className="font-semibold">Sắp hết hàng</h2>
          {low.map((p) => (
            <NavLink key={p.id} href="/nhap-hang" className="flex items-center gap-3">
              <Thumb product={p} />
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="block text-xs text-muted">Báo khi còn {qty(p.minStock, p.unit)}</span></span>
              <span className="font-bold tabular-nums text-warn">{qty(p.stock, p.unit)}</span>
            </NavLink>
          ))}
          {!low.length && <Empty>Không có sản phẩm nào sắp hết.</Empty>}
        </Card>
      </div>
    </Page>
  );
}
