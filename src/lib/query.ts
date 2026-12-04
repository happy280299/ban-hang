"use client";
import { useEffect, useState } from "react";
import type { Api, Page } from "./api";
import { useStore } from "./store";

type State<T> = { data?: T; loading: boolean; error: string };

/**
 * Gọi một truy vấn và tự gọi lại khi `deps` đổi hoặc sau mỗi lần lưu dữ liệu.
 * Giữ kết quả cũ trong lúc tải lại để màn hình không bị nháy.
 */
export function useQuery<T>(fn: (api: Api) => Promise<T>, deps: unknown[], enabled = true): State<T> {
  const { api, version } = useStore();
  const [state, setState] = useState<State<T>>({ loading: enabled, error: "" });
  useEffect(() => {
    if (!enabled) return;
    let alive = true; // bỏ kết quả của lần gọi cũ nếu đã có lần gọi mới
    setState((s) => ({ ...s, loading: true }));
    fn(api)
      .then((data) => alive && setState({ data, loading: false, error: "" }))
      .catch((e) => alive && setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : "Không tải được dữ liệu." })));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, version, enabled, ...deps]);
  return state;
}

/** Danh sách theo trang: mỗi lần "Xem thêm" lấy thêm `step` dòng. Đổi bộ lọc thì quay về trang đầu. */
export function usePaged<T>(fn: (api: Api, limit: number) => Promise<Page<T>>, deps: unknown[], step = 30) {
  const key = JSON.stringify(deps);
  const [limit, setLimit] = useState(step);
  const [lastKey, setLastKey] = useState(key);
  if (lastKey !== key) { setLastKey(key); setLimit(step); }
  const q = useQuery((api) => fn(api, limit), [key, limit]);
  const items = q.data?.items ?? [];
  const count = q.data?.count ?? 0;
  return { ...q, items, count, sum: q.data?.sum ?? 0, hasMore: items.length < count, loadMore: () => setLimit((l) => l + step) };
}
