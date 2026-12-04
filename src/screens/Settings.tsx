"use client";
import { useState } from "react";
import { PayQr } from "@/components/Invoice";
import { Button, Card, Field, Page, Select, Spinner } from "@/components/ui";
import { fetchAll } from "@/lib/api";
import { BANKS, day, download, downloadCsv, today } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Settings as S } from "@/lib/types";

export default function Settings() {
  const { data, api, run, demo } = useStore();
  const [form, setForm] = useState<S>(data.settings);
  const [saved, setSaved] = useState(false);
  const set = (patch: Partial<S>) => { setForm({ ...form, ...patch }); setSaved(false); };
  const changed = JSON.stringify(form) !== JSON.stringify(data.settings);
  const bankOk = !form.accountNo || (!!form.bankBin && !!form.accountName.trim());

  const save = async () => {
    const s = { ...form, accountName: form.accountName.trim().toUpperCase(), accountNo: form.accountNo.replace(/\s/g, "") };
    if (await run((a) => a.saveSettings(s), "Đang lưu cài đặt…")) { setForm(s); setSaved(true); }
  };

  const [exporting, setExporting] = useState("");
  const [exportError, setExportError] = useState("");
  /** Tải dữ liệu đầy đủ từ server rồi lưu file; báo lỗi nếu mạng hỏng. */
  const exportWith = (label: string, job: () => Promise<void>) => async () => {
    setExporting(label);
    setExportError("");
    try { await job(); } catch (e) { setExportError(e instanceof Error ? e.message : "Không xuất được."); } finally { setExporting(""); }
  };
  const backup = exportWith("Đang tạo bản sao lưu…", async () => {
    const all = await api.backup();
    download(`kho-nha-sao-luu-${today()}.json`, JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), data: all }, null, 2), "application/json");
  });
  const customersCsv = exportWith("Đang xuất khách hàng…", async () => {
    const all = await fetchAll((offset, limit) => api.customers("", "name", false, offset, limit));
    downloadCsv(`khach-hang-${today()}.csv`, [["Tên", "SĐT", "Số đơn", "Còn nợ", "Mua gần nhất"], ...all.map((c) => [c.name, c.phone, c.orders, c.debt, c.lastOrder ? day(c.lastOrder) : ""])]);
  });
  const paymentsCsv = exportWith("Đang xuất lịch sử thu tiền…", async () => {
    const all = await api.allPayments();
    downloadCsv(`thu-tien-${today()}.csv`, [
      ["Ngày", "Đơn", "Khách", "Số tiền", "Loại", "Trạng thái đơn"],
      ...all.map((p) => [day(p.date), p.orderCode, p.customerName, p.amount, p.amount < 0 ? "Hoàn tiền" : "Thu tiền", p.orderStatus === "cancelled" ? "Đã hủy" : "Còn hiệu lực"]),
    ]);
  });

  return (
    <Page title="Cài đặt">
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <Card className="space-y-3">
          <h2 className="font-semibold">Cửa hàng</h2>
          <p className="text-sm text-muted">In trên đầu hóa đơn.</p>
          <Field label="Tên cửa hàng" value={form.shopName} onChange={(e) => set({ shopName: e.target.value })} />
          <Field label="Địa chỉ" value={form.address} onChange={(e) => set({ address: e.target.value })} />
          <Field label="Số điện thoại" inputMode="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">Tài khoản nhận chuyển khoản</h2>
          <p className="text-sm text-muted">Dùng để tạo mã QR (VietQR) đúng số tiền trên hóa đơn và khi thu nợ.</p>
          <Select label="Ngân hàng" value={form.bankBin} onChange={(e) => set({ bankBin: e.target.value })}>
            <option value="">Chưa chọn</option>
            {BANKS.map((b) => <option key={b.bin} value={b.bin}>{b.name}</option>)}
          </Select>
          <Field label="Số tài khoản" inputMode="numeric" value={form.accountNo} onChange={(e) => set({ accountNo: e.target.value })} />
          <Field label="Tên chủ tài khoản" value={form.accountName} placeholder="VIET HOA KHONG DAU" error={bankOk ? undefined : "Chọn ngân hàng và nhập tên chủ tài khoản."} onChange={(e) => set({ accountName: e.target.value })} />
          {form.bankBin && form.accountNo && <PayQrPreview s={form} />}
        </Card>
      </div>
      <div className="flex items-center gap-3">
        <Button disabled={!changed || !bankOk} onClick={save}>Lưu cài đặt</Button>
        {saved && <p role="status" className="text-sm font-semibold text-brand">Đã lưu.</p>}
      </div>

      <Card className="space-y-3">
        <h2 className="font-semibold">Sao lưu & xuất dữ liệu</h2>
        <p className="text-sm text-muted">Nên tải bản sao lưu định kỳ (ví dụ cuối tuần) và cất ở nơi an toàn.{demo && " Đang dùng dữ liệu giả: dữ liệu chỉ nằm trong trình duyệt này."}</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!!exporting} onClick={backup}>Tải bản sao lưu (JSON)</Button>
          <Button variant="ghost" disabled={!!exporting} onClick={customersCsv}>Khách hàng (Excel)</Button>
          <Button variant="ghost" disabled={!!exporting} onClick={paymentsCsv}>Lịch sử thu tiền (Excel)</Button>
        </div>
        {exporting && <p role="status" className="flex items-center gap-2 text-sm text-muted"><Spinner className="text-brand" />{exporting}</p>}
        {exportError && <p role="alert" className="text-sm text-warn">{exportError}</p>}
        <p className="text-xs text-muted">Sản phẩm và đơn hàng xuất Excel ở màn Sản phẩm và Đơn hàng.</p>
      </Card>
    </Page>
  );
}

/** Xem thử mã QR với thông tin đang nhập (chưa cần lưu). */
function PayQrPreview({ s }: { s: S }) {
  const { data } = useStore();
  if (s.bankBin === data.settings.bankBin && s.accountNo === data.settings.accountNo && s.accountName === data.settings.accountName) {
    return <div className="space-y-1"><p className="text-sm text-muted">Mã QR mẫu (10.000 đ):</p><PayQr amount={10000} info="Thu QR" /></div>;
  }
  return <p className="text-sm text-muted">Lưu cài đặt để xem thử mã QR.</p>;
}
