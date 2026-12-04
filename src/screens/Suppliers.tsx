"use client";
import { useState } from "react";
import { Button, Card, Empty, Field, Line, MoneyField, Page, Pending, Search, Sheet, cx, gridCls, tapCard } from "@/components/ui";
import { day, digits, fold, money, qty, today } from "@/lib/format";
import { lineValue } from "@/lib/logic";
import { useQuery } from "@/lib/query";
import { useStore } from "@/lib/store";
import type { Supplier } from "@/lib/types";

export default function Suppliers() {
  const { data, run } = useStore();
  const [q, setQ] = useState("");
  const [form, setForm] = useState<Supplier | null>(null);
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today);

  const balances = useQuery((api) => api.supplierBalances(), []);
  const all = balances.data ?? [];
  const list = all
    .filter((s) => fold(`${s.name} ${s.phone}`).includes(fold(q)))
    .sort((a, b) => b.debt - a.debt);
  const totalDebt = all.reduce((sum, s) => sum + Math.max(0, s.debt), 0);
  const debt = all.find((s) => s.id === form?.id)?.debt ?? 0;
  const hist = useQuery((api) => api.supplierHistory(form?.id ?? "", 50), [form?.id], !!form?.id);
  const valid = form && form.name.trim() && (!form.phone || digits(form.phone).length >= 9);
  // Lịch sử: phiếu nhập và các lần trả tiền, mới nhất trước.
  const history = form?.id && hist.data
    ? [
        ...hist.data.receipts.map((r) => ({ id: r.id, date: r.date, r })),
        ...hist.data.payments.map((p) => ({ id: p.id, date: p.date, p })),
      ].sort((a, b) => b.date.localeCompare(a.date))
    : [];

  const openForm = (s: Supplier) => { setForm(s); setAmount(0); setDate(today()); };
  const save = async () => {
    if (form && valid && (await run((a) => a.saveSupplier(form), "Đang lưu nhà cung cấp…")) && !form.id) setForm(null);
  };
  const pay = async () => {
    if (form?.id && amount > 0 && amount <= debt && (await run((a) => a.paySupplier(form.id, amount, date), "Đang ghi trả tiền…"))) setAmount(0);
  };

  return (
    <Page title="Nhà cung cấp" action={<Button onClick={() => openForm({ id: "", name: "", phone: "" })}>Thêm NCC</Button>}>
      <Card className="bg-soft lg:max-w-md">
        <p className="text-sm text-muted">Tổng đang nợ nhà cung cấp</p>
        <p className="text-3xl font-bold tabular-nums text-warn">{money(totalDebt)}</p>
      </Card>
      <Search value={q} onChange={setQ} placeholder="Tìm tên hoặc số điện thoại" />
      <div className={gridCls}>
        {list.map((s) => (
          <button key={s.id} type="button" className="block w-full text-left" onClick={() => openForm(s)}>
            <Card className={cx("flex items-center justify-between gap-3", tapCard)}>
              <div><p className="font-semibold">{s.name}</p><p className="text-sm text-muted">{s.phone || "Chưa có SĐT"}</p></div>
              {s.debt > 0 ? <p className="font-bold tabular-nums text-warn">{money(s.debt)}</p> : <p className="text-sm text-muted">Không nợ</p>}
            </Card>
          </button>
        ))}
      </div>
      {balances.loading && !balances.data ? <Pending /> : balances.error ? <Pending error={balances.error} /> : !list.length && <Empty>{data.suppliers.length ? "Không tìm thấy nhà cung cấp." : "Chưa có nhà cung cấp. Thêm NCC để ghi nợ khi nhập hàng."}</Empty>}

      {form && (
        <Sheet title={form.id ? form.name || "Nhà cung cấp" : "Thêm nhà cung cấp"} onClose={() => setForm(null)}>
          <Field label="Tên nhà cung cấp" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Field label="Số điện thoại (không bắt buộc)" inputMode="tel" value={form.phone} error={form.phone && digits(form.phone).length < 9 ? "Số điện thoại chưa đủ." : undefined} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Button className="w-full" disabled={!valid} onClick={save}>Lưu</Button>
          {form.id && (
            <>
              <p className="flex justify-between pt-2 text-lg font-bold"><span>Còn nợ</span><span className={cx("tabular-nums", debt > 0 && "text-warn")}>{money(debt)}</span></p>
              {debt > 0 && (
                <Card className="space-y-3">
                  <MoneyField label="Số tiền trả" value={amount} onChange={setAmount} error={amount > debt ? "Nhiều hơn số đang nợ." : undefined} />
                  <Field label="Ngày trả" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                  <div className="flex gap-2">
                    <Button variant="ghost" className="flex-1" onClick={() => setAmount(debt)}>Trả hết</Button>
                    <Button className="flex-1" disabled={amount <= 0 || amount > debt || !date} onClick={pay}>Ghi trả tiền</Button>
                  </div>
                </Card>
              )}
              <h3 className="font-semibold">Lịch sử</h3>
              {history.map((h) => {
                if ("p" in h) return <Line key={h.id} label={`${day(h.date)} · trả tiền`}>−{money(h.p.amount)}</Line>;
                const r = h.r;
                const p = data.products.find((x) => x.id === r.productId);
                return (
                  <Line key={h.id} label={`${day(h.date)} · nhập ${qty(r.qty, p?.unit ?? "")} ${p?.name ?? ""}${r.status === "cancelled" ? " (đã hủy)" : ""}`} className={cx(r.status === "cancelled" && "opacity-50")}>
                    {money(lineValue(r.qty, r.cost))}{r.paid > 0 && <span className="block text-xs font-normal text-muted">đã trả {money(r.paid)}</span>}
                  </Line>
                );
              })}
              {!hist.data ? <Pending error={hist.error} /> : !history.length && <Empty>Chưa có giao dịch.</Empty>}
            </>
          )}
        </Sheet>
      )}
    </Page>
  );
}
