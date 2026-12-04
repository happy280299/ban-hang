"use client";
import { useState } from "react";
import SearchSelect from "@/components/SearchSelect";
import { Button, Card, Field, ListFooter, Line, MoneyField, Page, QtyField, Select, Sheet, Thumb, cx, tapCard } from "@/components/ui";
import { day, money, qty as withUnit, today } from "@/lib/format";
import { lineValue } from "@/lib/logic";
import { usePaged } from "@/lib/query";
import { useProductSearch } from "@/lib/search";
import { useStore } from "@/lib/store";
import type { Product, Receipt } from "@/lib/types";

export default function StockIn() {
  const { data, run } = useStore();
  const [picked, setPicked] = useState<Product | null>(null);
  const [pq, setPq] = useState("");
  const [qty, setQty] = useState(0);
  const [cost, setCost] = useState(0);
  const [supplierId, setSupplierId] = useState("");
  const [paidInput, setPaidInput] = useState<number | null>(null);
  const [date, setDate] = useState(today);
  const [done, setDone] = useState("");
  const [open, setOpen] = useState<Receipt | null>(null);
  const [asking, setAsking] = useState(false);

  const product = picked && (data.products.find((p) => p.id === picked.id) ?? picked);
  const productId = product?.id ?? "";
  const products = useProductSearch(pq);
  const total = lineValue(qty, cost);
  const paid = supplierId ? (paidInput ?? total) : total;
  const valid = !!product && qty > 0 && cost >= 0 && !!date && paid >= 0 && paid <= total;
  const receipts = usePaged((api, limit) => api.receipts(0, limit), []);
  const openProduct = data.products.find((p) => p.id === open?.productId);

  const pick = (p: Product) => {
    setPicked(p);
    setCost(p.cost); // gợi ý giá nhập = giá vốn hiện tại
    setDone("");
  };
  const save = async () => {
    if (!product || !valid) return;
    const r = { productId, qty, cost, supplierId: supplierId || undefined, paid, date };
    if (!(await run((a) => a.receive(r), "Đang nhập hàng…"))) return;
    setDone(`Đã nhập ${withUnit(qty, product.unit)} ${product.name}.${supplierId && paid < total ? ` Ghi nợ NCC ${money(total - paid)}.` : ""}`);
    setQty(0);
    setPaidInput(null);
  };
  const cancel = async () => {
    if (open && (await run((a) => a.cancelReceipt(open.id), "Đang hủy phiếu nhập…"))) { setOpen(null); setAsking(false); }
  };

  return (
    <Page title="Nhập hàng">
      <div className="space-y-3 lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
        <Card className="space-y-3 lg:sticky lg:top-8">
          <div className="space-y-1">
            <span className="text-sm text-muted">Sản phẩm</span>
            {product ? (
              <div className="flex items-center gap-3 rounded-xl border border-line p-2">
                <Thumb product={product} />
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{product.name}</p><p className="text-xs text-muted">{product.sku} · tồn {withUnit(product.stock, product.unit)}</p></div>
                <Button variant="ghost" onClick={() => setPicked(null)}>Đổi</Button>
              </div>
            ) : (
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
                renderItem={(p) => (<><Thumb product={p} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="block text-xs text-muted">{p.sku}</span></span><span className="shrink-0 text-sm text-muted">Tồn {withUnit(p.stock, p.unit)}</span></>)}
                onPick={pick}
                emptyText="Không tìm thấy sản phẩm."
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <QtyField label={product ? `Số lượng (${product.unit})` : "Số lượng"} value={qty} onChange={(v) => { setQty(v); setDone(""); }} />
            <MoneyField label={product ? `Giá nhập / ${product.unit}` : "Giá nhập"} value={cost} onChange={setCost} placeholder="0" />
          </div>
          <Select label="Nhà cung cấp" value={supplierId} onChange={(e) => { setSupplierId(e.target.value); setPaidInput(null); }}>
            <option value="">Không ghi (trả đủ ngay)</option>
            {data.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          {supplierId && (
            <>
              <MoneyField label="Đã trả nhà cung cấp" value={paid} placeholder="0" error={paid > total ? "Nhiều hơn tiền hàng." : undefined} onChange={setPaidInput} />
              <div className="flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={() => setPaidInput(null)}>Trả đủ</Button>
                <Button variant="ghost" className="flex-1" onClick={() => setPaidInput(0)}>Nợ hết</Button>
              </div>
            </>
          )}
          <Field label="Ngày nhập" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          {product && qty > 0 && (
            <div className="space-y-1 rounded-xl bg-soft p-3">
              <Line label="Tiền hàng">{money(total)}</Line>
              {supplierId && paid < total && <Line label="Ghi nợ NCC" className="text-warn">{money(total - paid)}</Line>}
              <Line label="Tồn kho">{withUnit(product.stock, product.unit)} → {withUnit(product.stock + qty, product.unit)}</Line>
            </div>
          )}
          <Button className="w-full" disabled={!valid} onClick={save}>Lưu phiếu nhập</Button>
          {done && <p role="status" className="text-sm font-semibold text-brand">{done}</p>}
          {!data.suppliers.length && <p className="text-xs text-muted">Muốn theo dõi nợ nhà cung cấp? Thêm NCC ở mục Nhà cung cấp.</p>}
        </Card>

        <div className="space-y-3">
          <h2 className="pt-2 font-semibold lg:pt-0">Phiếu đã nhập</h2>
          {receipts.items.map((r) => {
            const p = data.products.find((x) => x.id === r.productId);
            const s = data.suppliers.find((x) => x.id === r.supplierId);
            const off = r.status === "cancelled";
            return (
              <button key={r.id} type="button" className="block w-full text-left" onClick={() => { setOpen(r); setAsking(false); }}>
                <Card className={cx("flex justify-between gap-3", tapCard, off && "opacity-60")}>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p?.name}</p>
                    <p className="text-sm text-muted">{day(r.date)}{s && ` · ${s.name}`}{r.cost > 0 && ` · ${money(r.cost)}/${p?.unit}`}</p>
                  </div>
                  <div className="text-right">
                    <p className={cx("font-bold tabular-nums", off ? "text-muted line-through" : "text-brand")}>+{withUnit(r.qty, p?.unit ?? "")}</p>
                    {off ? <p className="text-sm text-muted">Đã hủy</p> : r.paid < lineValue(r.qty, r.cost) && <p className="text-sm text-warn">Nợ {money(lineValue(r.qty, r.cost) - r.paid)}</p>}
                  </div>
                </Card>
              </button>
            );
          })}
          <ListFooter list={receipts} empty="Chưa có phiếu nhập." />
        </div>
      </div>

      {open && (
        <Sheet title={`Phiếu nhập ${day(open.date)}`} onClose={() => setOpen(null)}>
          <Card className="space-y-1">
            <Line label="Sản phẩm">{openProduct?.name}</Line>
            <Line label="Số lượng">{withUnit(open.qty, openProduct?.unit ?? "")}</Line>
            <Line label="Giá nhập">{money(open.cost)}</Line>
            <Line label="Tiền hàng">{money(lineValue(open.qty, open.cost))}</Line>
            <Line label="Nhà cung cấp">{data.suppliers.find((s) => s.id === open.supplierId)?.name ?? "—"}</Line>
            <Line label="Đã trả lúc nhập">{money(open.paid)}</Line>
          </Card>
          {open.status === "cancelled" ? (
            <p className="text-sm text-muted">Phiếu đã hủy. Tồn kho đã được trừ lại.</p>
          ) : asking ? (
            <Card className="space-y-2">
              <p className="text-sm">Hủy phiếu này? Tồn kho bị trừ {withUnit(open.qty, openProduct?.unit ?? "")}, giá vốn được tính lại{open.supplierId ? ", khoản nợ NCC của phiếu được xóa" : ""}.</p>
              <div className="flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={() => setAsking(false)}>Giữ phiếu</Button>
                <Button variant="danger" className="flex-1" onClick={cancel}>Xác nhận hủy</Button>
              </div>
            </Card>
          ) : (
            <Button variant="danger" className="w-full" onClick={() => setAsking(true)}>Hủy phiếu nhập</Button>
          )}
        </Sheet>
      )}
    </Page>
  );
}
