import { Spinner } from "@/components/ui";

// Hiện trong Shell khi chuyển trang mà trang mới chưa tải xong.
export default function RouteLoading() {
  return (
    <div role="status" aria-live="polite" className="flex items-center justify-center gap-3 py-20 text-sm font-semibold text-muted">
      <Spinner className="text-brand" />
      Đang mở trang…
    </div>
  );
}
