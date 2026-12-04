"use client";
import { useState } from "react";
import Invoice, { PayQr } from "@/components/Invoice";
import SearchSelect from "@/components/SearchSelect";
import { Button, Card, Field, Line, MoneyField, Page, QtyField, Sheet, Thumb, cx } from "@/components/ui";
import { digits, money, qty, today } from "@/lib/format";
import { lineValue } from "@/lib/logic";
import { useQuery } from "@/lib/query";
import { useCustomerSearch, usePhoneOwner, useProductSearch } from "@/lib/search";
import { useStore } from "@/lib/store";
import type { Customer, Product } from "@/lib/types";

/** product: bản chụp lúc chọn, dùng khi sản phẩm chưa có trong dữ liệu đã tải. */
type Draft = { productId: string; qty: number; price: number; product: Product };

export default function NewOrder() {
  const { data, run } = useStore();
  const [mode, setMode] = useState<"old" | "new">("old");
  const [picked, setPicked] = useState<Customer | null>(null);
  const [cq, setCq] = useState("");
  const [fresh, setFresh] = useState({ name: "", phone: "" });
  const [pq, setPq] = useState("");
  const [lines, setLines] = useState<Draft[]>([]);
  const [discount, setDiscount] = useState(0);
  const [shipping, setShipping] = useState(0);
  const [paidInput, setPaidInput] = useState<number | null>(null);
  const [done, setDone] = useState("");
  const [lastId, setLastId] = useState("");
  const [showInvoice, setShowInvoice] = useState(false);

  const customer = picked;
  const customerId = customer?.id ?? "";
  const found = useCustomerSearch(cq);
  const phone = usePhoneOwner(mode === "new" ? fresh.phone : "");
  const owner = mode === "new" ? phone.owner : undefined;
  const customerDebt = useQuery((api) => api.customer(customerId), [customerId], !!customerId).data;
  const pickedDebt = customerDebt?.id === customerId ? customerDebt.debt : 0;
  const products = useProductSearch(pq);
  /** Sản phẩm mới nhất của một dòng: ưu tiên dữ liệu đã tải, không có thì dùng bản chụp. */
  const productOf = (l: Draft) => data.products.find((p) => p.id === l.productId) ?? l.product;
  const subtotal = lines.reduce((s, l) => s + lineValue(l.qty, l.price), 0);
  const total = Math.max(0, subtotal - discount + shipping);
  const paid = paidInput ?? total;
  const debt = Math.max(0, total - paid);
  const added = (id: string) => lines.some((l) => l.productId === id);


  const customerOk = mode === "old" ? !!customer : !!fresh.name.trim() && digits(fresh.phone).length >= 9 && !owner && !phone.checking;
  const linesOk = lines.length > 0 && lines.every((l) => l.qty > 0 && l.price > 0 && l.qty <= productOf(l).stock);
  const paidOk = paid <= total;
  const discountOk = discount <= subtotal;
  const ready = customerOk && linesOk && paidOk && discountOk;
  const lastOrder = useQuery((api) => api.order(lastId), [lastId], !!lastId).data;
  const missing = !customerOk ? "Chọn khách hàng để lưu đơn." : !lines.length ? "Thêm ít nhất một sản phẩm." : !linesOk ? "Kiểm tra lại số lượng và giá." : "";

  const patch = (id: string, p: Partial<Draft>) => setLines((ls) => ls.map((l) => (l.productId === id ? { ...l, ...p } : l)));
  const toNew = () => {
    const isPhone = /^[\d\s.+-]+$/.test(cq.trim());
    setFresh({ name: isPhone ? "" : cq.trim(), phone: isPhone ? digits(cq) : "" });
    setMode("new");
    setDone("");
  };
  const pick = (c: Customer) => { setMode("old"); setPicked(c); setCq(""); };

  const save = async () => {
    if (!ready) return;
    let id = "";
    const input = {
      customerId: mode === "old" ? customerId : undefined, newCustomer: mode === "new" ? fresh : undefined,
      lines: lines.map(({ productId, qty, price }) => ({ productId, qty, price })), discount, shipping, paid, date: today(),
    };
    if (!(await run(async (a) => { id = await a.createOrder(input); }, "Đang lưu đơn…"))) return;
    setDone(debt ? `Đã lưu đơn. Ghi nợ ${money(debt)}.` : "Đã lưu đơn. Khách trả đủ.");
    setLastId(id);
    setLines([]); setDiscount(0); setShipping(0); setPaidInput(null); setPicked(null); setFresh({ name: "", phone: "" }); setMode("old"); setCq(""); setPq("");
    window.scrollTo({ top: 0 });
  };

  return (
    <Page title="Lên đơn">
      {done && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft p-3">
          <p className="text-sm font-semibold text-brand">{done}</p>
          {lastOrder && <Button variant="ghost" onClick={() => setShowInvoice(true)}>Xem hóa đơn {lastOrder.code}</Button>}
        </div>
      )}
      {showInvoice && lastOrder && <Sheet title={`Hóa đơn ${lastOrder.code}`} onClose={() => setShowInvoice(false)}><Invoice order={lastOrder} /></Sheet>}
      <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6 lg:space-y-0">
      <div className="space-y-3">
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
              <p className="text-sm text-muted">{customer.phone}{pickedDebt > 0 && <span className="text-warn"> · đang nợ {money(pickedDebt)}</span>}</p>
            </div>
            <Button variant="ghost" onClick={() => setPicked(null)}>Đổi</Button>
          </div>
        )}
        {mode === "old" && !customer && (
          <SearchSelect
            label="Chọn khách hàng"
            placeholder="Gõ tên hoặc số điện thoại"
            query={cq}
            onQuery={(v) => { setCq(v); setDone(""); }}
            items={found.items}
            loading={found.loading}
            more={found.more}
            error={found.error}
            getKey={(c) => c.id}
            renderItem={(c) => (<><span className="flex-1 font-semibold">{c.name}</span><span className="text-sm text-muted">{c.phone}</span></>)}
            onPick={pick}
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
                <Button variant="ghost" onClick={() => pick(owner)}>Chọn khách cũ này</Button>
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
          items={products.items}
          loading={products.loading}
          more={products.more}
          error={products.error}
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
              <span className="shrink-0 text-sm text-muted">{added(p.id) ? "Đã thêm" : p.stock <= 0 ? "Hết hàng" : `Còn ${qty(p.stock, p.unit)}`}</span>
            </>
          )}
          onPick={(p) => { setLines((ls) => [...ls, { productId: p.id, qty: 1, price: p.price, product: p }]); setDone(""); }}
          emptyText="Không tìm thấy sản phẩm."
        />
        {lines.map((l) => {
          const p = productOf(l);
          return (
            <div key={l.productId} className="space-y-2 border-t border-line pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{p.name} <span className="text-sm font-normal text-muted">{p.sku}</span></p>
                <button type="button" className="min-h-8 text-sm text-warn underline" onClick={() => setLines(lines.filter((x) => x.productId !== l.productId))}>Bỏ</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <QtyField label={`Số lượng (${p.unit})`} value={l.qty} error={l.qty > p.stock ? `Chỉ còn ${qty(p.stock, p.unit)}.` : undefined} onChange={(v) => patch(p.id, { qty: v })} />
                <MoneyField label={`Giá bán / ${p.unit}`} value={l.price} onChange={(price) => patch(p.id, { price })} />
              </div>
              <p className="flex justify-between text-sm text-muted">
                <span>{l.price !== p.price && `Giá gốc ${money(p.price)}`}</span>
                <b className="text-ink">{money(lineValue(l.qty, l.price))}</b>
              </p>
            </div>
          );
        })}
      </Card>

      </div>
      <Card className="space-y-3 lg:sticky lg:top-8">
        <h2 className="font-semibold">3. Thanh toán</h2>
        <Line label="Tiền hàng">{money(subtotal)}</Line>
        <div className="grid grid-cols-2 gap-2">
          <MoneyField label="Giảm giá" value={discount} placeholder="0" error={discountOk ? undefined : "Lớn hơn tiền hàng."} onChange={(v) => { setDiscount(v); setPaidInput(null); }} />
          <MoneyField label="Phí giao hàng" value={shipping} placeholder="0" onChange={(v) => { setShipping(v); setPaidInput(null); }} />
        </div>
        <p className="flex items-baseline justify-between"><span className="text-muted">Khách phải trả</span><b className="text-2xl tabular-nums">{money(total)}</b></p>
        <MoneyField label="Khách trả" value={paid} placeholder="0" error={paidOk ? undefined : "Nhiều hơn tổng tiền."} onChange={setPaidInput} />
        <div className="flex gap-2">
          <Button variant="ghost" className="flex-1" onClick={() => setPaidInput(null)}>Trả đủ</Button>
          <Button variant="ghost" className="flex-1" onClick={() => setPaidInput(0)}>Nợ hết</Button>
        </div>
        {debt > 0 && <p className="flex justify-between font-semibold text-warn"><span>Còn nợ</span><span>{money(debt)}</span></p>}
        {paid > 0 && <details className="text-sm"><summary className="cursor-pointer text-muted">Mã QR chuyển khoản</summary><div className="pt-2"><PayQr amount={paid} info="Thanh toan don hang" /></div>{!data.settings.accountNo && <p className="text-xs text-muted">Cài đặt tài khoản ngân hàng ở mục Cài đặt để hiện mã QR.</p>}</details>}
        <Button className="w-full" disabled={!ready} onClick={save}>Lưu đơn</Button>
        {missing && <p className="text-center text-sm text-muted">{missing}</p>}
      </Card>
      </div>
    </Page>
  );
}
