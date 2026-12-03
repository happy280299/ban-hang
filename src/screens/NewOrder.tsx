"use client";
import { useState } from "react";
import SearchSelect from "@/components/SearchSelect";
import { Button, Card, Field, MoneyField, Page, Thumb, cx } from "@/components/ui";
import { digits, fold, matchCustomer, money, num, today } from "@/lib/format";
import { customerDebt, phoneOwner } from "@/lib/logic";
import { useStore } from "@/lib/store";
import type { OrderLine } from "@/lib/types";

export default function NewOrder() {
  const { data, run } = useStore();
  const [mode, setMode] = useState<"old" | "new">("old");
  const [customerId, setCustomerId] = useState("");
  const [cq, setCq] = useState("");
  const [fresh, setFresh] = useState({ name: "", phone: "" });
  const [pq, setPq] = useState("");
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [paidInput, setPaidInput] = useState<number | null>(null);
  const [done, setDone] = useState("");

  const customer = data.customers.find((c) => c.id === customerId);
  const found = cq.trim() ? data.customers.filter((c) => matchCustomer(c, cq)) : data.customers.slice(-3).reverse();
  const owner = mode === "new" ? phoneOwner(data, fresh.phone) : undefined;
  const products = pq.trim() ? data.products.filter((p) => fold(`${p.name} ${p.sku}`).includes(fold(pq))) : data.products;
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const paid = paidInput ?? total;
  const debt = Math.max(0, total - paid);
  const added = (id: string) => lines.some((l) => l.productId === id);
  const stockOf =(id: string) => data.products.find((p) => p.id === id)?.stock ?? 0;

  const customerOk = mode === "old" ? !!customer : !!fresh.name.trim() && digits(fresh.phone).length >= 9 && !owner;
  const linesOk = lines.length > 0 && lines.every((l) => l.qty > 0 && l.price > 0 && l.qty <= stockOf(l.productId));
  const paidOk = paid <= total;
  const missing = !customerOk ? "Chọn khách hàng để lưu đơn." : !lines.length ? "Thêm ít nhất một sản phẩm." : !linesOk ? "Kiểm tra lại số lượng và giá." : "";

  const patch = (id: string, p: Partial<OrderLine>) => setLines((ls) => ls.map((l) => (l.productId === id ? { ...l, ...p } : l)));
  const toNew = () => {
    const isPhone = /^[\d\s.+-]+$/.test(cq.trim());
    setFresh({ name: isPhone ? "" : cq.trim(), phone: isPhone ? digits(cq) : "" });
    setMode("new");
    setDone("");
  };
  const pick = (id: string) => { setMode("old"); setCustomerId(id); setCq(""); };

  const save = async () => {
    if (!customerOk || !linesOk || !paidOk) return;
    if (!(await run((a) => a.createOrder({ customerId: mode === "old" ? customerId : undefined, newCustomer: mode === "new" ? fresh : undefined, lines, paid, date: today() }), "Đang lưu đơn…"))) return;
    setDone(debt ? `Đã lưu đơn. Ghi nợ ${money(debt)}.` : "Đã lưu đơn. Khách trả đủ.");
    setLines([]); setPaidInput(null); setCustomerId(""); setFresh({ name: "", phone: "" }); setMode("old"); setCq(""); setPq("");
    window.scrollTo({ top: 0 });
  };

  return (
    <Page title="Lên đơn">
      {done && <p role="status" className="rounded-xl bg-soft p-3 text-sm font-semibold text-brand">{done}</p>}
      <Card className="space-y-3">
        <h2 className="font-semibold">1. Khách hàng</h2>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-soft p-1">
          {(["old", "new"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={cx("min-h-10 rounded-lg text-sm font-semibold", mode === m ? "bg-card text-brand shadow-sm" : "text-muted")}>
              {m === "old" ? "Khách cũ" : "Khách mới"}
            </button>
          ))}
        </div>
        {mode === "old" && customer && (
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold">{customer.name}</p>
              <p className="text-sm text-muted">{customer.phone}{customerDebt(data, customer.id) > 0 && <span className="text-warn"> · đang nợ {money(customerDebt(data, customer.id))}</span>}</p>
            </div>
            <Button variant="ghost" onClick={() => setCustomerId("")}>Đổi</Button>
          </div>
        )}
        {mode === "old" && !customer && (
          <SearchSelect
            label="Chọn khách hàng"
            placeholder="Gõ tên hoặc số điện thoại"
            query={cq}
            onQuery={(v) => { setCq(v); setDone(""); }}
            items={found}
            getKey={(c) => c.id}
            renderItem={(c) => (<><span className="flex-1 font-semibold">{c.name}</span><span className="text-sm text-muted">{c.phone}</span></>)}
            onPick={(c) => pick(c.id)}
            emptyText="Không tìm thấy khách."
            emptyAction={<Button className="w-full" onClick={toNew}>Tạo khách mới</Button>}
          />
        )}
        {mode === "new" && (
          <>
            <Field label="Tên khách" value={fresh.name} onChange={(e) => setFresh({ ...fresh, name: e.target.value })} />
            <Field label="Số điện thoại" inputMode="tel" value={fresh.phone} onChange={(e) => setFresh({ ...fresh, phone: e.target.value })} />
            {owner && (
              <div className="space-y-2 rounded-xl border border-warn p-3 text-sm">
                <p className="text-warn">Số này là của {owner.name}.</p>
                <Button variant="ghost" onClick={() => pick(owner.id)}>Chọn khách cũ này</Button>
              </div>
            )}
          </>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">2. Sản phẩm</h2>
        <SearchSelect
          label="Chọn sản phẩm"
          placeholder="Tìm theo tên hoặc SKU"
          query={pq}
          onQuery={setPq}
          items={products}
          getKey={(p) => p.id}
          isDisabled={(p) => added(p.id) || p.stock <= 0}
          isSelected={(p) => added(p.id)}
          renderItem={(p) => (
            <>
              <Thumb product={p} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="block text-xs text-muted">{p.sku}</span>
              </span>
              <span className="shrink-0 text-sm text-muted">{added(p.id) ? "Đã thêm" : p.stock <= 0 ? "Hết hàng" : `Còn ${num(p.stock)}`}</span>
            </>
          )}
          onPick={(p) => { setLines((ls) => [...ls, { productId: p.id, qty: 1, price: p.price }]); setDone(""); }}
          emptyText="Không tìm thấy sản phẩm."
        />
        {lines.map((l) => {
          const p = data.products.find((x) => x.id === l.productId);
          if (!p) return null;
          return (
            <div key={l.productId} className="space-y-2 border-t border-line pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{p.name} <span className="text-sm font-normal text-muted">{p.sku}</span></p>
                <button type="button" className="min-h-8 text-sm text-warn underline" onClick={() => setLines(lines.filter((x) => x.productId !== l.productId))}>Bỏ</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Số lượng" inputMode="numeric" value={l.qty || ""} error={l.qty > p.stock ? `Chỉ còn ${num(p.stock)}.` : undefined} onChange={(e) => patch(p.id, { qty: Number(digits(e.target.value)) })} />
                <MoneyField label="Giá bán" value={l.price} onChange={(price) => patch(p.id, { price })} />
              </div>
              <p className="flex justify-between text-sm text-muted">
                <span>{l.price !== p.price && `Giá gốc ${money(p.price)}`}</span>
                <b className="text-ink">{money(l.qty * l.price)}</b>
              </p>
            </div>
          );
        })}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">3. Thanh toán</h2>
        <p className="flex items-baseline justify-between"><span className="text-muted">Tổng tiền</span><b className="text-2xl tabular-nums">{money(total)}</b></p>
        <MoneyField label="Khách trả" value={paid} placeholder="0" error={paidOk ? undefined : "Nhiều hơn tổng tiền."} onChange={setPaidInput} />
        <div className="flex gap-2">
          <Button variant="ghost" className="flex-1" onClick={() => setPaidInput(null)}>Trả đủ</Button>
          <Button variant="ghost" className="flex-1" onClick={() => setPaidInput(0)}>Nợ hết</Button>
        </div>
        {debt > 0 && <p className="flex justify-between font-semibold text-warn"><span>Còn nợ</span><span>{money(debt)}</span></p>}
        <Button className="w-full" disabled={!customerOk || !linesOk || !paidOk} onClick={save}>Lưu đơn</Button>
        {missing && <p className="text-center text-sm text-muted">{missing}</p>}
      </Card>
    </Page>
  );
}
