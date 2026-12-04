"use client";
import { useState } from "react";
import Invoice from "@/components/Invoice";
import { Button, Card, Field, Line, ListFooter, Page, Pending, QtyField, Search, Sheet, Tabs, cx, tapCard } from "@/components/ui";
import { fetchAll, type OrderDetail, type OrderFilter, type OrderStatus, type OrderSummary } from "@/lib/api";
import { day, downloadCsv, money, qty, today } from "@/lib/format";
import { lineValue } from "@/lib/logic";
import { usePaged, useQuery } from "@/lib/query";
import { useDebounced } from "@/lib/search";
import { useStore } from "@/lib/store";

export function OrderRow({ order, onClick }: { order: OrderSummary; onClick?: () => void }) {
  const off = order.status === "cancelled";
  return (
    <button type="button" disabled={!onClick} onClick={onClick} className="block w-full text-left">
      <Card className={cx("flex justify-between gap-3", onClick && tapCard)}>
        <div>
          <p className="font-semibold">{order.customerName}</p>
          <p className="text-sm text-muted">{order.code} · {day(order.date)}</p>
        </div>
        <div className="text-right">
          <p className={cx("font-bold tabular-nums", off && "text-muted line-through")}>{money(order.total)}</p>
          <p className={cx("text-sm", off ? "text-muted" : order.debt ? "text-warn" : "text-brand")}>{off ? "Đã hủy" : order.debt ? `Nợ ${money(order.debt)}` : "Đã trả đủ"}</p>
        </div>
      </Card>
    </button>
  );
}

const backOf = (order: OrderDetail, productId: string) => order.returns.filter((r) => r.productId === productId).reduce((s, r) => s + r.qty, 0);

/** Khách trả lại một phần hàng. */
function ReturnForm({ order, onDone }: { order: OrderDetail; onDone: () => void }) {
  const { data, run } = useStore();
  const [back, setBack] = useState<Record<string, number>>({});
  const items = order.lines.map((l) => ({ l, p: data.products.find((x) => x.id === l.productId), left: l.qty - backOf(order, l.productId) }));
  const chosen = items.filter((x) => (back[x.l.productId] ?? 0) > 0);
  const bad = chosen.some((x) => back[x.l.productId] > x.left + 1e-9);
  const value = chosen.reduce((s, x) => s + lineValue(back[x.l.productId], x.l.price), 0);
  const newTotal = Math.max(0, order.total - value);
  const refund = Math.max(0, order.paid - newTotal);
  const save = async () => {
    const lines = chosen.map((x) => ({ productId: x.l.productId, qty: back[x.l.productId] }));
    if (await run((a) => a.returnItems(order.id, lines, today()), "Đang ghi trả hàng…")) onDone();
  };
  return (
    <Card className="space-y-3">
      <h3 className="font-semibold">Khách trả hàng</h3>
      {items.map(({ l, p, left }) => (
        <QtyField key={l.productId} label={`${p?.name} (còn ${qty(left, p?.unit ?? "")})`} value={back[l.productId] ?? 0} placeholder="0"
          error={(back[l.productId] ?? 0) > left + 1e-9 ? "Nhiều hơn số đã mua." : undefined}
          onChange={(v) => setBack({ ...back, [l.productId]: v })} />
      ))}
      {chosen.length > 0 && !bad && (
        <div className="space-y-1 rounded-xl bg-soft p-3">
          <Line label="Giá trị hàng trả">{money(value)}</Line>
          <Line label="Tổng đơn mới">{money(newTotal)}</Line>
          {refund > 0 && <Line label="Hoàn tiền cho khách" className="text-warn">{money(refund)}</Line>}
        </div>
      )}
      <div className="flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={onDone}>Thôi</Button>
        <Button className="flex-1" disabled={!chosen.length || bad} onClick={save}>Ghi trả hàng</Button>
      </div>
    </Card>
  );
}

/** Hộp thoại chi tiết một đơn: xem, hóa đơn, trả hàng, hủy. Tải chi tiết đơn từ server. */
export function OrderSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, run } = useStore();
  const [mode, setMode] = useState<"detail" | "invoice" | "return" | "cancel">("detail");
  const q = useQuery((api) => api.order(id), [id]);
  const open = q.data?.id === id ? q.data : null;

  return (
    <Sheet title={open ? `Đơn ${open.code}` : "Đơn hàng"} onClose={onClose}>
      {!open ? (
        <Pending error={q.error || (!q.loading && q.data === null ? "Không tìm thấy đơn." : "")} />
      ) : mode === "invoice" ? (
        <>
          <Invoice order={open} />
          <Button variant="ghost" className="w-full" onClick={() => setMode("detail")}>Quay lại</Button>
        </>
      ) : (
        <>
          <OrderRow order={open} />
          <Card className="space-y-2">
            {open.lines.map((l) => {
              const p = data.products.find((x) => x.id === l.productId);
              const back = backOf(open, l.productId);
              return (
                <div key={l.productId} className="flex justify-between gap-3 text-sm">
                  <span>{p?.name} · {qty(l.qty, p?.unit ?? "")} × {money(l.price)}{back > 0 && <span className="block text-xs text-warn">Đã trả lại {qty(back, p?.unit ?? "")}</span>}</span>
                  <b>{money(lineValue(l.qty, l.price))}</b>
                </div>
              );
            })}
            <div className="space-y-1 border-t border-line pt-2">
              {open.returned > 0 && <Line label="Trả hàng">−{money(open.returned)}</Line>}
              {open.discount > 0 && <Line label="Giảm giá">−{money(open.discount)}</Line>}
              {open.shipping > 0 && <Line label="Phí giao">+{money(open.shipping)}</Line>}
              <Line label="Tổng">{money(open.total)}</Line>
              <Line label="Đã thu">{money(open.paid)}</Line>
              {open.status === "active" && <Line label="Lãi">{money(open.revenue - open.cogs)}</Line>}
            </div>
          </Card>
          {open.payments.length > 0 && (
            <Card className="space-y-1">
              <h3 className="text-sm font-semibold">Lịch sử thanh toán</h3>
              {open.payments.map((p) => (
                <Line key={p.id} label={`${day(p.date)}${p.amount < 0 ? " · hoàn tiền" : ""}`}>{money(p.amount)}</Line>
              ))}
            </Card>
          )}
          <Button variant="ghost" className="w-full" onClick={() => setMode("invoice")}>Xem / in hóa đơn</Button>

          {open.status === "cancelled" ? (
            open.paid > 0 && <p className="text-sm text-warn">Đơn đã hủy. Hoàn lại khách {money(open.paid)}.</p>
          ) : mode === "return" ? (
            <ReturnForm order={open} onDone={() => setMode("detail")} />
          ) : mode === "cancel" ? (
            <Card className="space-y-2">
              <p className="text-sm">Hủy đơn này? Tồn kho được cộng lại. Nợ của đơn được xóa.{open.paid > 0 && ` Bạn cần hoàn khách ${money(open.paid)}.`}</p>
              <div className="flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={() => setMode("detail")}>Giữ đơn</Button>
                <Button variant="danger" className="flex-1" onClick={async () => { await run((a) => a.cancelOrder(open.id), "Đang hủy đơn…"); setMode("detail"); }}>Xác nhận hủy</Button>
              </div>
            </Card>
          ) : (
            <div className="flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => setMode("return")}>Khách trả hàng</Button>
              <Button variant="danger" className="flex-1" onClick={() => setMode("cancel")}>Hủy đơn</Button>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}

export default function Orders() {
  const { api } = useStore();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<OrderStatus>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [openId, setOpenId] = useState("");
  const [exporting, setExporting] = useState(false);
  const term = useDebounced(q.trim(), 300);
  const filter: OrderFilter = { q: term, from: from || undefined, to: to || undefined, status };
  const list = usePaged((api, limit) => api.orders(filter, 0, limit), [term, from, to, status]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const all = await fetchAll((offset, limit) => api.orders(filter, offset, limit));
      downloadCsv(`don-hang-${today()}.csv`, [
        ["Mã đơn", "Ngày", "Khách", "SĐT", "Tiền hàng", "Trả hàng", "Giảm giá", "Phí giao", "Tổng", "Đã thu", "Còn nợ", "Lãi", "Trạng thái"],
        ...all.map((o) => [o.code, day(o.date), o.customerName, o.customerPhone, o.subtotal, o.returned, o.discount, o.shipping, o.total,
          o.paid, o.debt, o.revenue - o.cogs, o.status === "cancelled" ? "Đã hủy" : o.debt ? "Còn nợ" : "Đã trả đủ"]),
      ]);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Không xuất được.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <Page title="Đơn hàng" action={<Button variant="ghost" disabled={!list.count || exporting} onClick={exportCsv}>{exporting ? "Đang xuất…" : "Xuất Excel"}</Button>}>
      <div className="space-y-2 lg:flex lg:items-end lg:gap-2 lg:space-y-0">
        <Search value={q} onChange={setQ} placeholder="Tìm mã đơn, tên hoặc số điện thoại" />
        <div className="grid grid-cols-2 gap-2 lg:w-80">
          <Field label="Từ ngày" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Field label="Đến ngày" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <Tabs className="lg:max-w-xl" value={status} onChange={setStatus} options={[["all", "Tất cả"], ["debt", "Còn nợ"], ["paid", "Đã trả đủ"], ["cancelled", "Đã hủy"]]} />
      <p className="text-sm text-muted">{list.count} đơn · Tổng {money(list.sum)}</p>
      <div className="grid gap-3 lg:grid-cols-2">
        {list.items.map((o) => <OrderRow key={o.id} order={o} onClick={() => setOpenId(o.id)} />)}
      </div>
      <ListFooter list={list} empty="Không có đơn phù hợp." />

      {openId && <OrderSheet key={openId} id={openId} onClose={() => setOpenId("")} />}
    </Page>
  );
}
