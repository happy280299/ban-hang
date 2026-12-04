"use client";
import { useState } from "react";
import SearchSelect from "@/components/SearchSelect";
import { Button, Card, Empty, Field, Line, MoneyField, Page, QtyField, Search, Select, Sheet, Tabs, Thumb, cx, gridCls, tapCard } from "@/components/ui";
import { DEFAULT_UNIT, UNITS, day, downloadCsv, fold, money, num, qty, today } from "@/lib/format";
import { isLow } from "@/lib/logic";
import { useQuery } from "@/lib/query";
import { useStore } from "@/lib/store";
import type { Product } from "@/lib/types";

const blank: Product = { id: "", name: "", sku: "", unit: DEFAULT_UNIT, price: 0, cost: 0, stock: 0, minStock: 0, active: true };
const REASONS = ["Kiểm kê", "Hư hỏng", "Hao hụt", "Hết hạn", "Khác"];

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

/** Điều chỉnh tồn kho bằng tay, có lý do. */
function Adjust({ product }: { product: Product }) {
  const { run } = useStore();
  const [stock, setStock] = useState(product.stock);
  const [reason, setReason] = useState(REASONS[0]);
  const [note, setNote] = useState("");
  const history = useQuery((api) => api.adjustments(product.id, 5), [product.id]).data ?? [];
  const why = reason === "Khác" ? note.trim() : note.trim() ? `${reason}: ${note.trim()}` : reason;
  const changed = Math.abs(stock - product.stock) > 1e-9;
  return (
    <Card className="space-y-3">
      <h3 className="font-semibold">Điều chỉnh tồn kho</h3>
      <p className="text-sm text-muted">Dùng khi kiểm kê lệch, hàng hư hỏng, hao hụt. Nhập hàng mới thì dùng màn Nhập hàng.</p>
      <div className="grid grid-cols-2 gap-2">
        <QtyField label={`Tồn thực tế (${product.unit})`} value={stock} onChange={setStock} />
        <Select label="Lý do" value={reason} onChange={(e) => setReason(e.target.value)}>
          {REASONS.map((r) => <option key={r}>{r}</option>)}
        </Select>
      </div>
      <Field label={reason === "Khác" ? "Ghi chú (bắt buộc)" : "Ghi chú"} value={note} onChange={(e) => setNote(e.target.value)} />
      {changed && <p className="text-sm text-muted">{qty(product.stock, product.unit)} → <b className="text-ink">{qty(stock, product.unit)}</b> ({stock > product.stock ? "+" : ""}{num(stock - product.stock)})</p>}
      <Button variant="ghost" className="w-full" disabled={!changed || !why || stock < 0} onClick={() => run((a) => a.adjustStock(product.id, stock, why, today()), "Đang điều chỉnh tồn…")}>
        Lưu điều chỉnh
      </Button>
      {history.map((a) => (
        <Line key={a.id} label={`${day(a.date)} · ${a.reason}`}>{a.delta > 0 ? "+" : ""}{qty(a.delta, product.unit)}</Line>
      ))}
    </Card>
  );
}

export default function Products() {
  const { data, run } = useStore();
  const [q, setQ] = useState("");
  const [view, setView] = useState<"active" | "low" | "off">("active");
  const [form, setForm] = useState<Product | null>(null);
  const [uq, setUq] = useState("");
  const [asking, setAsking] = useState(false);

  const list = data.products
    .filter((p) => (view === "off" ? !p.active : view === "low" ? isLow(p) : p.active))
    .filter((p) => fold(`${p.name} ${p.sku}`).includes(fold(q)));
  const lowCount = data.products.filter(isLow).length;
  const saved = form?.id ? data.products.find((p) => p.id === form.id) : undefined;
  // Đã có lịch sử (nhập, bán, điều chỉnh) thì chỉ cho ngừng bán. Chưa biết (đang tải) thì coi như đã có.
  const used = useQuery((api) => api.productUsed(saved?.id ?? ""), [saved?.id], !!saved).data;
  const dup = form && data.products.some((p) => p.id !== form.id && fold(p.sku) === fold(form.sku.trim()));
  // Danh sách đơn vị: các đơn vị hay dùng + đơn vị riêng đang chọn (nếu có), lọc theo ô tìm.
  const units = [...new Set([...(form?.unit && !UNITS.includes(form.unit) ? [form.unit] : []), ...UNITS])].filter((u) => fold(u).includes(fold(uq.trim())));
  const valid = form && form.name.trim() && form.sku.trim() && form.unit.trim() && form.price > 0 && !dup;

  const open = (p: Product) => { setForm(p); setAsking(false); setUq(""); };
  const close = () => { setForm(null); setAsking(false); };
  const save = async () => {
    if (!form || !valid) return;
    const p = { ...form, name: form.name.trim(), sku: form.sku.trim().toUpperCase(), unit: form.unit.trim() };
    if (await run((a) => a.saveProduct(p), "Đang lưu sản phẩm…")) close();
  };
  const toggle = async () => {
    if (!saved) return;
    if (await run((a) => a.saveProduct({ ...saved, active: !saved.active }), saved.active ? "Đang ngừng bán…" : "Đang mở bán lại…")) close();
  };
  const remove = async () => {
    if (saved && (await run((a) => a.deleteProduct(saved.id), "Đang xóa sản phẩm…"))) close();
  };
  const exportCsv = () =>
    downloadCsv(`san-pham-${today()}.csv`, [
      ["SKU", "Tên", "Đơn vị", "Giá bán", "Giá vốn", "Tồn kho", "Ngưỡng sắp hết", "Trạng thái"],
      ...data.products.map((p) => [p.sku, p.name, p.unit, p.price, p.cost, p.stock, p.minStock, p.active ? "Đang bán" : "Ngừng bán"]),
    ]);

  return (
    <Page title="Sản phẩm" action={<div className="flex gap-2"><Button variant="ghost" className="hidden sm:block" onClick={exportCsv}>Xuất Excel</Button><Button onClick={() => open(blank)}>Thêm sản phẩm</Button></div>}>
      <div className="flex flex-col gap-2 lg:flex-row">
        <Search value={q} onChange={setQ} placeholder="Tìm theo tên hoặc SKU" />
        <Tabs className="lg:w-96" value={view} onChange={setView} options={[["active", "Đang bán"], ["low", `Sắp hết${lowCount ? ` (${lowCount})` : ""}`], ["off", "Ngừng bán"]]} />
      </div>
      <div className={gridCls}>
        {list.map((p) => (
          <button key={p.id} type="button" className="block w-full text-left" onClick={() => open(p)}>
            <Card className={cx("flex items-center gap-3", tapCard, !p.active && "opacity-60")}>
              <Thumb product={p} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.name}</p>
                <p className="text-sm text-muted">{p.sku} · {money(p.price)}/{p.unit}</p>
                {isLow(p) && <p className="text-xs font-semibold text-warn">Sắp hết hàng</p>}
              </div>
              <div className="text-right">
                <p className={cx("text-xl font-bold tabular-nums", (p.stock <= 0 || isLow(p)) && "text-warn")}>{num(p.stock)}</p>
                <p className="text-xs text-muted">{p.unit} tồn kho</p>
              </div>
            </Card>
          </button>
        ))}
      </div>
      {!list.length && <Empty>{view === "low" ? "Không có sản phẩm nào sắp hết." : view === "off" ? "Không có sản phẩm ngừng bán." : "Không có sản phẩm phù hợp."}</Empty>}

      {form && (
        <Sheet title={form.id ? "Sửa sản phẩm" : "Thêm sản phẩm"} onClose={close}>
          {saved && !saved.active && <p className="rounded-xl bg-soft p-3 text-sm">Sản phẩm đang <b>ngừng bán</b>: không hiện ở Lên đơn và Nhập hàng.</p>}
          <label className="flex items-center gap-3">
            <Thumb product={{ ...form, sku: form.sku || "+" }} />
            <span className="space-y-1 text-sm text-muted">
              <span className="block">Ảnh sản phẩm</span>
              <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) shrink(f, (image) => setForm((c) => c && { ...c, image })); }} />
            </span>
          </label>
          <Field label="Tên sản phẩm" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Field label="SKU" value={form.sku} error={dup ? "SKU này đã có." : undefined} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          <div className="space-y-1">
            <span className="text-sm text-muted">Đơn vị tính</span>
            <SearchSelect
              label={form.unit || "Chọn đơn vị"}
              placeholder="Tìm hoặc gõ đơn vị khác"
              query={uq}
              onQuery={setUq}
              items={units}
              getKey={(u) => u}
              isSelected={(u) => u === form.unit}
              renderItem={(u) => <><span className="flex-1">{u}</span>{u === form.unit && <span className="text-sm font-semibold">✓</span>}</>}
              onPick={(u) => setForm({ ...form, unit: u })}
              emptyText="Không có trong danh sách."
              emptyAction={uq.trim() && <Button className="w-full" onClick={() => { setForm({ ...form, unit: uq.trim() }); setUq(""); }}>Dùng đơn vị “{uq.trim()}”</Button>}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <MoneyField label={`Giá bán / ${form.unit.trim() || "đơn vị"}`} value={form.price} onChange={(price) => setForm({ ...form, price })} />
            <QtyField label="Báo sắp hết khi còn" value={form.minStock} onChange={(minStock) => setForm({ ...form, minStock })} placeholder="0 = không báo" />
          </div>
          {form.id ? (
            <div className="space-y-1 rounded-xl bg-soft p-3">
              <Line label="Tồn kho">{qty(saved?.stock ?? form.stock, form.unit)}</Line>
              <Line label="Giá vốn bình quân">{money(saved?.cost ?? form.cost)}/{form.unit}</Line>
              {form.price > 0 && (saved?.cost ?? 0) > 0 && <Line label="Lãi mỗi đơn vị">{money(form.price - (saved?.cost ?? 0))}</Line>}
              <p className="pt-1 text-xs text-muted">Tồn kho và giá vốn tự đổi khi nhập hàng, bán hàng hoặc điều chỉnh tồn.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <QtyField label={`Tồn kho hiện có (${form.unit.trim() || "đơn vị"})`} value={form.stock} onChange={(stock) => setForm({ ...form, stock })} />
              <MoneyField label="Giá vốn / đơn vị" value={form.cost} onChange={(cost) => setForm({ ...form, cost })} placeholder="Giá nhập" />
            </div>
          )}
          <Button className="w-full" disabled={!valid} onClick={save}>Lưu sản phẩm</Button>

          {saved && <Adjust key={`${saved.id}-${saved.stock}`} product={saved} />}

          {saved && (
            used !== false ? (
              <Button variant={saved.active ? "danger" : "ghost"} className="w-full" onClick={toggle}>{saved.active ? "Ngừng bán" : "Bán lại"}</Button>
            ) : asking ? (
              <Card className="space-y-2">
                <p className="text-sm">Xóa hẳn sản phẩm <b>{saved.name}</b>? Không khôi phục được.</p>
                <div className="flex gap-2">
                  <Button variant="ghost" className="flex-1" onClick={() => setAsking(false)}>Giữ lại</Button>
                  <Button variant="danger" className="flex-1" onClick={remove}>Xác nhận xóa</Button>
                </div>
              </Card>
            ) : (
              <div className="flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={toggle}>{saved.active ? "Ngừng bán" : "Bán lại"}</Button>
                <Button variant="danger" className="flex-1" onClick={() => setAsking(true)}>Xóa sản phẩm</Button>
              </div>
            )
          )}
        </Sheet>
      )}
    </Page>
  );
}
