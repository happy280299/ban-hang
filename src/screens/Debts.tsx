"use client";
import { useState } from "react";
import { Button, Card, Empty, Field, MoneyField, Page, Sheet } from "@/components/ui";
import { day, money, today } from "@/lib/format";
import { customerDebt } from "@/lib/logic";
import { useStore } from "@/lib/store";

export default function Debts() {
  const { data, run } = useStore();
  const [openId, setOpenId] = useState("");
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today);
  const owing = data.customers.map((c) => ({ c, debt: customerDebt(data, c.id) })).filter((x) => x.debt > 0).sort((a, b) => b.debt - a.debt);
  const open = data.customers.find((c) => c.id === openId);
  const debt = open ? customerDebt(data, open.id) : 0;
  const history = data.payments.map((p) => ({ p, o: data.orders.find((o) => o.id === p.orderId) })).filter((x) => x.o?.customerId === openId).reverse();
  const save = async () => {
    if (!open || amount <= 0 || amount > debt || !date) return;
    if (await run((a) => a.collect(open.id, amount, date), "Đang thu nợ…")) setAmount(0);
  };
  return (
    <Page title="Công nợ">
      <Card className="bg-soft">
        <p className="text-sm text-muted">Tổng khách còn nợ · {owing.length} người</p>
        <p className="text-3xl font-bold tabular-nums text-warn">{money(owing.reduce((s, x) => s + x.debt, 0))}</p>
      </Card>
      {owing.map(({ c, debt }) => (
        <button key={c.id} type="button" className="block w-full text-left" onClick={() => { setOpenId(c.id); setAmount(0); setDate(today()); }}>
          <Card className="flex items-center justify-between gap-3">
            <div><p className="font-semibold">{c.name}</p><p className="text-sm text-muted">{c.phone}</p></div>
            <p className="font-bold tabular-nums text-warn">{money(debt)}</p>
          </Card>
        </button>
      ))}
      {!owing.length && <Empty>Không còn ai nợ.</Empty>}
      {open && (
        <Sheet title={open.name} onClose={() => setOpenId("")}>
          <p className="flex justify-between text-lg font-bold"><span>Còn nợ</span><span className="tabular-nums">{money(debt)}</span></p>
          {debt > 0 && (
            <Card className="space-y-3">
              <MoneyField label="Số tiền thu" value={amount} onChange={setAmount} error={amount > debt ? "Nhiều hơn số còn nợ." : undefined} />
              <Field label="Ngày trả" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <div className="flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={() => setAmount(debt)}>Trả hết</Button>
                <Button className="flex-1" disabled={amount <= 0 || amount > debt || !date} onClick={save}>Ghi thu tiền</Button>
              </div>
            </Card>
          )}
          <h3 className="font-semibold">Lịch sử trả</h3>
          {history.map(({ p, o }) => (
            <p key={p.id} className="flex justify-between border-b border-line pb-2 text-sm"><span>{day(p.date)} · đơn {o?.code}{o?.status === "cancelled" && " (đã hủy)"}</span><b>{money(p.amount)}</b></p>
          ))}
          {!history.length && <Empty>Chưa trả lần nào.</Empty>}
        </Sheet>
      )}
    </Page>
  );
}
