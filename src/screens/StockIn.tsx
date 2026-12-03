"use client";
import { useState } from "react";
import { Button, Card, Field, Page } from "@/components/ui";
import { day, digits, num, today } from "@/lib/format";
import { useStore } from "@/lib/store";

export default function StockIn() {
  const { data, run } = useStore();
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState(0);
  const [date, setDate] = useState(today);
  const [done, setDone] = useState("");
  const product = data.products.find((p) => p.id === productId);

  const save = async () => {
    if (!product || qty <= 0 || !date) return;
    if (!(await run((a) => a.receive(productId, qty, date), "Đang nhập hàng…"))) return;
    setDone(`Đã nhập ${num(qty)} ${product.name}.`);
    setQty(0);
  };

  return (
    <Page title="Nhập hàng">
      <Card className="space-y-3">
        <label className="block space-y-1">
          <span className="text-sm text-muted">Sản phẩm</span>
          <select className="min-h-11 w-full rounded-xl border border-line bg-card px-3" value={productId} onChange={(e) => { setProductId(e.target.value); setDone(""); }}>
            <option value="">Chọn sản phẩm</option>
            {data.products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
          </select>
        </label>
        <Field label="Số lượng" inputMode="numeric" value={qty || ""} onChange={(e) => { setQty(Number(digits(e.target.value))); setDone(""); }} />
        <Field label="Ngày nhập" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        {product && qty > 0 && <p className="text-sm text-muted">Tồn kho: {num(product.stock)} → <b className="text-ink">{num(product.stock + qty)}</b></p>}
        <Button className="w-full" disabled={!product || qty <= 0 || !date} onClick={save}>Lưu phiếu nhập</Button>
        {done && <p role="status" className="text-sm font-semibold text-brand">{done}</p>}
      </Card>
      <h2 className="pt-2 font-semibold">Phiếu đã nhập</h2>
      {[...data.receipts].reverse().sort((a, b) => b.date.localeCompare(a.date)).map((r) => (
        <Card key={r.id} className="flex justify-between gap-3">
          <div>
            <p className="font-semibold">{data.products.find((p) => p.id === r.productId)?.name}</p>
            <p className="text-sm text-muted">{day(r.date)}</p>
          </div>
          <p className="font-bold tabular-nums text-brand">+{num(r.qty)}</p>
        </Card>
      ))}
    </Page>
  );
}
