"use client";
import { useState } from "react";
import { PayQr } from "@/components/Invoice";
import { Button, Card, Empty, Field, ListFooter, MoneyField, Page, Pending, Search, Sheet, cx, gridCls, tapCard } from "@/components/ui";
import type { CustomerBalance } from "@/lib/api";
import { day, money, today } from "@/lib/format";
import { usePaged, useQuery } from "@/lib/query";
import { useDebounced } from "@/lib/search";
import { useStore } from "@/lib/store";

/** Thu nợ một khách: số nợ và lịch sử lấy mới từ server sau mỗi lần ghi. */
function Collect({ customer }: { customer: CustomerBalance }) {
  const { run } = useStore();
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today);
  const fresh = useQuery((api) => api.customer(customer.id), [customer.id]);
  const history = useQuery((api) => api.customerPayments(customer.id, 50), [customer.id]);
  const debt = fresh.data?.debt ?? customer.debt;
  const save = async () => {
    if (amount <= 0 || amount > debt || !date) return;
    if (await run((a) => a.collect(customer.id, amount, date), "Đang thu nợ…")) setAmount(0);
  };
  return (
    <>
      <p className="flex justify-between text-lg font-bold"><span>Còn nợ</span><span className="tabular-nums">{money(debt)}</span></p>
      {debt > 0 && (
        <Card className="space-y-3">
          <MoneyField label="Số tiền thu" value={amount} onChange={setAmount} error={amount > debt ? "Nhiều hơn số còn nợ." : undefined} />
          <Field label="Ngày trả" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" onClick={() => setAmount(debt)}>Trả hết</Button>
            <Button className="flex-1" disabled={amount <= 0 || amount > debt || !date} onClick={save}>Ghi thu tiền</Button>
          </div>
          <PayQr amount={amount > 0 && amount <= debt ? amount : debt} info={`Tra no ${customer.phone}`} />
        </Card>
      )}
      <h3 className="font-semibold">Lịch sử trả</h3>
      {!history.data ? <Pending error={history.error} /> : history.data.map((p) => (
        <p key={p.id} className="flex justify-between border-b border-line pb-2 text-sm"><span>{day(p.date)} · đơn {p.orderCode}{p.orderStatus === "cancelled" && " (đã hủy)"}{p.amount < 0 && " · hoàn tiền"}</span><b>{money(p.amount)}</b></p>
      ))}
      {history.data && !history.data.length && <Empty>Chưa trả lần nào.</Empty>}
    </>
  );
}

export default function Debts() {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<CustomerBalance | null>(null);
  const term = useDebounced(q.trim(), 300);
  const owing = usePaged((api, limit) => api.customers(term, "debt", true, 0, limit), [term]);
  return (
    <Page title="Công nợ">
      <Card className="bg-soft lg:max-w-md">
        <p className="text-sm text-muted">{term ? "Khách tìm thấy còn nợ" : "Tổng khách còn nợ"} · {owing.count} người</p>
        <p className="text-3xl font-bold tabular-nums text-warn">{money(owing.sum)}</p>
      </Card>
      <Search value={q} onChange={setQ} placeholder="Tìm tên hoặc số điện thoại" />
      <div className={gridCls}>
        {owing.items.map((c) => (
          <button key={c.id} type="button" className="block w-full text-left" onClick={() => setOpen(c)}>
            <Card className={cx("flex items-center justify-between gap-3", tapCard)}>
              <div><p className="font-semibold">{c.name}</p><p className="text-sm text-muted">{c.phone}</p></div>
              <p className="font-bold tabular-nums text-warn">{money(c.debt)}</p>
            </Card>
          </button>
        ))}
      </div>
      <ListFooter list={owing} empty={term ? "Không tìm thấy khách còn nợ." : "Không còn ai nợ."} />
      {open && (
        <Sheet title={open.name} onClose={() => setOpen(null)}>
          <Collect key={open.id} customer={open} />
        </Sheet>
      )}
    </Page>
  );
}
