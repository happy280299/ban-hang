"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { day, money, qty, vietQr } from "@/lib/format";
import type { OrderDetail } from "@/lib/api";
import { lineValue } from "@/lib/logic";
import { useStore } from "@/lib/store";
import { Button, Line } from "./ui";

/** Ảnh mã QR chuyển khoản đúng số tiền. Chưa cài ngân hàng thì không hiện gì. */
export function PayQr({ amount, info }: { amount: number; info: string }) {
  const { data } = useStore();
  const src = amount > 0 ? vietQr(data.settings, amount, info) : null;
  if (!src) return null;
  return (
    <figure className="space-y-1 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`Mã QR chuyển khoản ${money(amount)}`} className="mx-auto w-48 rounded-xl bg-white p-2" />
      <figcaption className="text-xs text-muted">Quét mã để chuyển khoản {money(amount)}</figcaption>
    </figure>
  );
}

/** Số lượng khách đã trả lại của một sản phẩm trong đơn. */
const backOf = (order: OrderDetail, productId: string) => order.returns.filter((r) => r.productId === productId).reduce((s, r) => s + r.qty, 0);

function Body({ order }: { order: OrderDetail }) {
  const { data } = useStore();
  const s = data.settings;
  const c = { name: order.customerName, phone: order.customerPhone };
  const { paid, debt, returned } = order;
  return (
    <div className="space-y-3 text-ink">
      <div className="text-center">
        <p className="text-lg font-bold">{s.shopName || "Hóa đơn bán hàng"}</p>
        {s.address && <p className="text-sm text-muted">{s.address}</p>}
        {s.phone && <p className="text-sm text-muted">ĐT: {s.phone}</p>}
      </div>
      <div className="flex justify-between gap-3 border-y border-line py-2 text-sm">
        <span>Đơn <b>{order.code}</b> · {day(order.date)}</span>
        <span className="text-right">{c?.name}{c?.phone && <><br /><span className="text-muted">{c.phone}</span></>}</span>
      </div>
      {order.status === "cancelled" && <p className="text-center font-bold text-warn">ĐƠN ĐÃ HỦY</p>}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-muted"><th className="py-1 font-normal">Hàng</th><th className="py-1 text-right font-normal">SL × Giá</th><th className="py-1 text-right font-normal">Tiền</th></tr>
        </thead>
        <tbody>
          {order.lines.map((l) => {
            const p = data.products.find((x) => x.id === l.productId);
            const back = backOf(order, l.productId);
            return (
              <tr key={l.productId} className="border-b border-line align-top">
                <td className="py-1.5">{p?.name}{back > 0 && <span className="block text-xs text-warn">Trả lại {qty(back, p?.unit ?? "")}</span>}</td>
                <td className="py-1.5 text-right tabular-nums">{qty(l.qty, p?.unit ?? "")} × {money(l.price)}</td>
                <td className="py-1.5 text-right tabular-nums">{money(lineValue(l.qty, l.price))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="space-y-1">
        <Line label="Tiền hàng">{money(order.subtotal)}</Line>
        {returned > 0 && <Line label="Trả hàng">−{money(returned)}</Line>}
        {order.discount > 0 && <Line label="Giảm giá">−{money(order.discount)}</Line>}
        {order.shipping > 0 && <Line label="Phí giao hàng">+{money(order.shipping)}</Line>}
        <Line label={<b className="text-ink">Tổng cộng</b>} className="border-t border-line pt-1 text-base">{money(order.total)}</Line>
        <Line label="Đã trả">{money(paid)}</Line>
        {debt > 0 && <Line label="Còn nợ" className="text-warn">{money(debt)}</Line>}
      </div>
      {debt > 0 && <PayQr amount={debt} info={order.code} />}
      <p className="text-center text-xs text-muted">Cảm ơn quý khách!</p>
    </div>
  );
}

/** Hóa đơn của một đơn: xem, in, chia sẻ. */
export default function Invoice({ order }: { order: OrderDetail }) {
  const { data } = useStore();
  const [mounted, setMounted] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => setMounted(true), []);

  const share = async () => {
    const text = [
      `${data.settings.shopName || "Hóa đơn"} - Đơn ${order.code} (${day(order.date)})`,
      `Khách: ${order.customerName}`,
      ...order.lines.map((l) => {
        const p = data.products.find((x) => x.id === l.productId);
        return `- ${p?.name}: ${qty(l.qty, p?.unit ?? "")} × ${money(l.price)} = ${money(lineValue(l.qty, l.price))}`;
      }),
      order.discount > 0 ? `Giảm giá: -${money(order.discount)}` : "",
      order.shipping > 0 ? `Phí giao: +${money(order.shipping)}` : "",
      order.returned > 0 ? `Trả hàng: -${money(order.returned)}` : "",
      `Tổng: ${money(order.total)}`,
      `Đã trả: ${money(order.paid)}`,
      order.debt > 0 ? `Còn nợ: ${money(order.debt)}` : "",
    ].filter(Boolean).join("\n");
    try {
      if (navigator.share) return await navigator.share({ title: `Đơn ${order.code}`, text });
    } catch { return; } // người dùng bấm hủy
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  };

  return (
    <>
      <div className="rounded-2xl border border-line bg-card p-4"><Body order={order} /></div>
      <div className="flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={() => window.print()}>In hóa đơn</Button>
        <Button variant="ghost" className="flex-1" onClick={share}>{copied ? "Đã sao chép" : "Chia sẻ"}</Button>
      </div>
      {/* Bản dùng khi in: nằm ngoài hộp thoại để không bị cắt. */}
      {mounted && createPortal(<div className="print-root"><Body order={order} /></div>, document.body)}
    </>
  );
}
