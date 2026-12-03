"use client";
import { useState } from "react";
import { Button, Card, Empty, Field, Page, Search, Sheet } from "@/components/ui";
import { digits, matchCustomer, money } from "@/lib/format";
import { customerDebt, phoneOwner } from "@/lib/logic";
import { useStore } from "@/lib/store";
import type { Customer } from "@/lib/types";
import { OrderRow } from "./Orders";

export default function Customers() {
  const { data, run } = useStore();
  const [q, setQ] = useState("");
  const [form, setForm] = useState<Customer | null>(null);
  const list = data.customers.filter((c) => !q.trim() || matchCustomer(c, q));
  const owner = form ? phoneOwner(data, form.phone, form.id) : undefined;
  const valid = form && form.name.trim() && digits(form.phone).length >= 9 && !owner;
  const orders = form?.id ? data.orders.filter((o) => o.customerId === form.id).reverse() : [];
  const save = async () => {
    if (!form || !valid) return;
    if (await run((a) => a.saveCustomer(form), "Đang lưu khách…")) setForm(null);
  };
  return (
    <Page title="Khách hàng" action={<Button onClick={() => setForm({ id: "", name: "", phone: "" })}>Thêm khách</Button>}>
      <Search value={q} onChange={setQ} placeholder="Tìm tên hoặc số điện thoại" />
      {list.map((c) => (
        <button key={c.id} type="button" className="block w-full text-left" onClick={() => setForm(c)}>
          <Card className="flex items-center justify-between gap-3">
            <div><p className="font-semibold">{c.name}</p><p className="text-sm text-muted">{c.phone}</p></div>
            {customerDebt(data, c.id) > 0 && <p className="text-sm font-semibold text-warn">Nợ {money(customerDebt(data, c.id))}</p>}
          </Card>
        </button>
      ))}
      {!list.length && <Empty>Không tìm thấy khách.</Empty>}
      {form && (
        <Sheet title={form.id ? "Thông tin khách" : "Thêm khách"} onClose={() => setForm(null)}>
          <Field label="Tên khách" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Field label="Số điện thoại" inputMode="tel" value={form.phone} error={owner ? `Số này là của ${owner.name}.` : undefined} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Button className="w-full" disabled={!valid} onClick={save}>Lưu khách</Button>
          {form.id && (
            <>
              <p className="flex justify-between pt-2 font-semibold"><span>Còn nợ</span><span>{money(customerDebt(data, form.id))}</span></p>
              <h3 className="font-semibold">Đơn đã mua</h3>
              {orders.map((o) => <OrderRow key={o.id} order={o} />)}
              {!orders.length && <Empty>Chưa có đơn nào.</Empty>}
            </>
          )}
        </Sheet>
      )}
    </Page>
  );
}
