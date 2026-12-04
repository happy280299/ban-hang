"use client";
import { useState } from "react";
import { Button, Card, Field, ListFooter, Page, Search, Sheet, cx, gridCls, tapCard } from "@/components/ui";
import { digits, money } from "@/lib/format";
import { usePaged, useQuery } from "@/lib/query";
import { useDebounced, usePhoneOwner } from "@/lib/search";
import { useStore } from "@/lib/store";
import type { Customer } from "@/lib/types";
import { OrderRow } from "./Orders";

/** Nợ và các đơn của một khách (tải từ server). */
function History({ id }: { id: string }) {
  const debt = useQuery((api) => api.customer(id), [id]).data?.debt;
  const orders = usePaged((api, limit) => api.orders({ customerId: id }, 0, limit), [id], 10);
  return (
    <>
      <p className="flex justify-between pt-2 font-semibold"><span>Còn nợ</span><span className={cx(!!debt && "text-warn")}>{debt === undefined ? "…" : money(debt)}</span></p>
      <h3 className="font-semibold">Đơn đã mua{orders.count > 0 && ` (${orders.count})`}</h3>
      {orders.items.map((o) => <OrderRow key={o.id} order={o} />)}
      <ListFooter list={orders} empty="Chưa có đơn nào." />
    </>
  );
}

export default function Customers() {
  const { run } = useStore();
  const [q, setQ] = useState("");
  const [form, setForm] = useState<Customer | null>(null);
  const term = useDebounced(q.trim(), 300);
  const list = usePaged((api, limit) => api.customers(term, "name", false, 0, limit), [term]);
  const { owner, checking } = usePhoneOwner(form?.phone ?? "", form?.id);
  const valid = form && form.name.trim() && digits(form.phone).length >= 9 && !owner && !checking;
  const save = async () => {
    if (!form || !valid) return;
    if (await run((a) => a.saveCustomer({ id: form.id, name: form.name, phone: form.phone }), "Đang lưu khách…")) setForm(null);
  };
  return (
    <Page title="Khách hàng" action={<Button onClick={() => setForm({ id: "", name: "", phone: "" })}>Thêm khách</Button>}>
      <Search value={q} onChange={setQ} placeholder="Tìm tên hoặc số điện thoại" />
      {list.count > 0 && <p className="text-sm text-muted">{list.count} khách</p>}
      <div className={gridCls}>
        {list.items.map((c) => (
          <button key={c.id} type="button" className="block w-full text-left" onClick={() => setForm(c)}>
            <Card className={cx("flex items-center justify-between gap-3", tapCard)}>
              <div><p className="font-semibold">{c.name}</p><p className="text-sm text-muted">{c.phone}</p></div>
              {c.debt > 0 && <p className="text-sm font-semibold text-warn">Nợ {money(c.debt)}</p>}
            </Card>
          </button>
        ))}
      </div>
      <ListFooter list={list} empty={term ? "Không tìm thấy khách." : "Chưa có khách."} />
      {form && (
        <Sheet title={form.id ? "Thông tin khách" : "Thêm khách"} onClose={() => setForm(null)}>
          <Field label="Tên khách" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Field label="Số điện thoại" inputMode="tel" value={form.phone} error={owner ? `Số này là của ${owner.name}.` : undefined} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Button className="w-full" disabled={!valid} onClick={save}>Lưu khách</Button>
          {form.id && <History key={form.id} id={form.id} />}
        </Sheet>
      )}
    </Page>
  );
}
