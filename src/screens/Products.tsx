"use client";
import { useState } from "react";
import { Button, Card, Empty, Field, MoneyField, Page, Search, Sheet, Thumb, cx } from "@/components/ui";
import { fold, money, num } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Product } from "@/lib/types";

const blank: Product = { id: "", name: "", sku: "", price: 0, stock: 0 };

function shrink(file: File, done: (url: string) => void) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, 400 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = img.width * k;
    c.height = img.height * k;
    c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
    done(c.toDataURL("image/jpeg", 0.8));
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

export default function Products() {
  const { data, run } = useStore();
  const [q, setQ] = useState("");
  const [form, setForm] = useState<Product | null>(null);
  const list = data.products.filter((p) => fold(`${p.name} ${p.sku}`).includes(fold(q)));
  const dup = form && data.products.some((p) => p.id !== form.id && fold(p.sku) === fold(form.sku.trim()));
  const valid = form && form.name.trim() && form.sku.trim() && form.price > 0 && !dup;

  const save = async () => {
    if (!form || !valid) return;
    const p = { ...form, name: form.name.trim(), sku: form.sku.trim().toUpperCase(), id: form.id };
    if (await run((a) => a.saveProduct(p), "Đang lưu sản phẩm…")) setForm(null);
  };

  return (
    <Page title="Sản phẩm" action={<Button onClick={() => setForm(blank)}>Thêm sản phẩm</Button>}>
      <Search value={q} onChange={setQ} placeholder="Tìm theo tên hoặc SKU" />
      {list.map((p) => (
        <button key={p.id} type="button" className="block w-full text-left" onClick={() => setForm(p)}>
          <Card className="flex items-center gap-3">
            <Thumb product={p} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{p.name}</p>
              <p className="text-sm text-muted">{p.sku} · {money(p.price)}</p>
            </div>
            <div className="text-right">
              <p className={cx("text-xl font-bold tabular-nums", p.stock <= 0 && "text-warn")}>{num(p.stock)}</p>
              <p className="text-xs text-muted">tồn kho</p>
            </div>
          </Card>
        </button>
      ))}
      {!list.length && <Empty>Không có sản phẩm phù hợp.</Empty>}
      {form && (
        <Sheet title={form.id ? "Sửa sản phẩm" : "Thêm sản phẩm"} onClose={() => setForm(null)}>
          <label className="flex items-center gap-3">
            <Thumb product={{ ...form, sku: form.sku || "+" }} />
            <span className="space-y-1 text-sm text-muted">
              <span className="block">Image</span>
              <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) shrink(f, (image) => setForm((c) => c && { ...c, image })); }} />
            </span>
          </label>
          <Field label="Tên sản phẩm" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Field label="SKU" value={form.sku} error={dup ? "SKU này đã có." : undefined} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          <MoneyField label="Giá bán" value={form.price} onChange={(price) => setForm({ ...form, price })} />
          {form.id ? (
            <p className="text-sm text-muted">Tồn kho: <b className="text-ink">{num(form.stock)}</b>. Số này đổi khi nhập hàng hoặc lên đơn.</p>
          ) : (
            <Field label="Tồn kho hiện có" inputMode="decimal" value={form.stock || ""} onChange={(e) => setForm({ ...form, stock: Number(e.target.value.replace(/[^\d]/g, "")) })} />
          )}
          <Button className="w-full" disabled={!valid} onClick={save}>Lưu sản phẩm</Button>
        </Sheet>
      )}
    </Page>
  );
}
