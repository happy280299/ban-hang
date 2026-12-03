"use client";
import { useState } from "react";
import { Button, Card, Empty, Page, Search, Sheet, cx } from "@/components/ui";
import { day, fold, money, num } from "@/lib/format";
import { orderDebt, orderPaid, orderTotal } from "@/lib/logic";
import { useStore } from "@/lib/store";
import type { Order } from "@/lib/types";

export function OrderRow({ order, onClick }: { order: Order; onClick?: () => void }) {
  const { data } = useStore();
  const c = data.customers.find((x) => x.id === order.customerId);
  const debt = orderDebt(data, order);
  const off = order.status === "cancelled";
  return (
    <button type="button" disabled={!onClick} onClick={onClick} className="block w-full text-left">
      <Card className="flex justify-between gap-3">
        <div>
          <p className="font-semibold">{c?.name}</p>
          <p className="text-sm text-muted">{order.code} · {day(order.date)}</p>
        </div>
        <div className="text-right">
          <p className={cx("font-bold tabular-nums", off && "text-muted line-through")}>{money(orderTotal(order))}</p>
          <p className={cx("text-sm", off ? "text-muted" : debt ? "text-warn" : "text-brand")}>{off ? "Đã hủy" : debt ? `Nợ ${money(debt)}` : "Đã trả đủ"}</p>
        </div>
      </Card>
    </button>
  );
}

export default function Orders() {
  const { data, run } = useStore();
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState("");
  const [asking, setAsking] = useState(false);
  const open = data.orders.find((o) => o.id === openId);
  const list = [...data.orders].reverse().filter((o) => {
    const c = data.customers.find((x) => x.id === o.customerId);
    return fold(`${o.code} ${c?.name} ${c?.phone}`).includes(fold(q));
  });
  const close = () => { setOpenId(""); setAsking(false); };
  return (
    <Page title="Đơn hàng">
      <Search value={q} onChange={setQ} placeholder="Tìm mã đơn, tên hoặc số điện thoại" />
      {list.map((o) => <OrderRow key={o.id} order={o} onClick={() => setOpenId(o.id)} />)}
      {!list.length && <Empty>Không có đơn phù hợp.</Empty>}
      {open && (
        <Sheet title={`Đơn ${open.code}`} onClose={close}>
          <OrderRow order={open} />
          <Card className="space-y-2">
            {open.lines.map((l) => (
              <div key={l.productId} className="flex justify-between gap-3 text-sm">
                <span>{data.products.find((p) => p.id === l.productId)?.name} · {num(l.qty)} × {money(l.price)}</span>
                <b>{money(l.qty * l.price)}</b>
              </div>
            ))}
            <p className="flex justify-between border-t border-line pt-2 text-sm"><span>Đã thu</span><b>{money(orderPaid(data, open.id))}</b></p>
          </Card>
          {open.status === "cancelled" ? (
            orderPaid(data, open.id) > 0 && <p className="text-sm text-warn">Đơn đã hủy. Hoàn lại khách {money(orderPaid(data, open.id))}.</p>
          ) : asking ? (
            <Card className="space-y-2">
              <p className="text-sm">Hủy đơn này? Tồn kho được cộng lại. Nợ của đơn được xóa.{orderPaid(data, open.id) > 0 && ` Bạn cần hoàn khách ${money(orderPaid(data, open.id))}.`}</p>
              <div className="flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={() => setAsking(false)}>Giữ đơn</Button>
                <Button variant="danger" className="flex-1" onClick={async () => { await run((a) => a.cancelOrder(open.id), "Đang hủy đơn…"); setAsking(false); }}>Xác nhận hủy</Button>
              </div>
            </Card>
          ) : (
            <Button variant="danger" className="w-full" onClick={() => setAsking(true)}>Hủy đơn</Button>
          )}
        </Sheet>
      )}
    </Page>
  );
}
