"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, Field, Loading, Spinner } from "@/components/ui";
import { localActions, type Actions } from "./actions";
import { demoApi, type Api } from "./api";
import { emptySettings, load, remoteApi, supabase, trackedActions } from "./remote";
import { seed, upgrade } from "./seed";
import type { Catalog, Data, Part } from "./types";

type Store = {
  /** Danh mục luôn có sẵn: sản phẩm, nhà cung cấp, cài đặt. Khách, đơn... thì hỏi qua `api`. */
  data: Catalog;
  /** Truy vấn theo trang (khách, đơn, phiếu nhập...). */
  api: Api;
  /** Tăng sau mỗi lần lưu / tải lại: các truy vấn dựa vào số này để tự hỏi lại. */
  version: number;
  demo: boolean;
  /** Chữ hiện trên màn hình chờ khi đang gọi API; rỗng là không bận. */
  busy: string;
  /** Đang tải lại dữ liệu ngầm (khi quay lại tab). */
  syncing: boolean;
  error: string;
  run: (fn: (a: Actions) => Promise<void>, label?: string) => Promise<boolean>;
  reset: () => void;
  signOut: () => void;
};
const Ctx = createContext<Store | null>(null);
const KEY = "kho-nha-v1";
const emptyCatalog: Catalog = { products: [], suppliers: [], settings: emptySettings };
const message = (e: unknown) => (e instanceof Error ? e.message : "Có lỗi xảy ra.");

export function StoreProvider({ children }: { children: ReactNode }) {
  const demo = !supabase;
  // Dữ liệu giả: toàn bộ dữ liệu nằm trong trình duyệt. Supabase: chỉ giữ danh mục.
  const [local, setLocal] = useState<Data>(seed);
  const [catalog, setCatalog] = useState<Catalog>(emptyCatalog);
  const [version, setVersion] = useState(0);
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const current = useRef(local);
  current.current = local;
  const api = useMemo(() => (demo ? demoApi(() => current.current) : remoteApi), [demo]);
  const bump = () => setVersion((v) => v + 1);

  // Dữ liệu giả: đọc và lưu trong trình duyệt.
  useEffect(() => {
    if (!demo) return;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setLocal(upgrade(JSON.parse(raw)));
    } catch {}
    setReady(true);
  }, [demo]);
  useEffect(() => {
    if (!demo || !ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(local));
    } catch {}
  }, [demo, local, ready]);

  // Supabase: theo dõi đăng nhập rồi tải danh mục.
  useEffect(() => {
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUserId(session?.user.id ?? null);
      if (!session) { setCatalog(emptyCatalog); setReady(true); }
    });
    return () => sub.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!userId) return;
    setReady(false);
    load()
      .then((c) => { setCatalog(c); setError(""); })
      .catch((e) => setError(message(e)))
      .finally(() => setReady(true));
    // Quay lại tab: tải lại danh mục và hỏi lại các danh sách đang mở.
    const onFocus = () => {
      setSyncing(true);
      load().then(setCatalog).catch(() => {}).finally(() => { setSyncing(false); bump(); });
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [userId]);

  const run: Store["run"] = async (fn, label = "Đang lưu…") => {
    if (lock.current) return false; // chặn bấm hai lần
    lock.current = true;
    setBusy(label);
    setError("");
    let ok = true;
    const used = new Set<Part>();
    const set = (d: Data) => { current.current = d; setLocal(d); };
    try {
      await fn(demo ? localActions(() => current.current, set) : trackedActions(used));
    } catch (e) {
      ok = false;
      setError(demo ? message(e) : `${message(e)} Kiểm tra lại danh sách trước khi lưu lần nữa.`);
    }
    // Chỉ tải lại phần danh mục thao tác vừa làm thay đổi; các danh sách theo trang tự hỏi lại nhờ `version`.
    if (!demo && used.size) {
      try {
        const part = await load([...used]);
        setCatalog((c) => ({ ...c, ...part }));
      } catch { setError((x) => x || "Không tải lại được dữ liệu. Hãy mở lại trang."); }
    }
    bump();
    lock.current = false;
    setBusy("");
    return ok;
  };

  const signOut = async () => {
    if (!supabase || lock.current) return;
    lock.current = true;
    setBusy("Đang đăng xuất…");
    try { await supabase.auth.signOut(); } catch (e) { setError(message(e)); }
    lock.current = false;
    setBusy("");
  };
  const reset = () => { current.current = seed; setLocal(seed); bump(); };

  const data: Catalog = demo ? { products: local.products, suppliers: local.suppliers, settings: local.settings } : catalog;
  if (!ready) return <Loading label="Đang tải dữ liệu…" />;
  if (!demo && !userId) return <Login />;
  return (
    <Ctx.Provider value={{ data, api, version, demo, busy, syncing, error, run, reset, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await supabase!.auth.signInWithPassword({ email, password });
      if (r.error) setError("Không đăng nhập được. Kiểm tra email, mật khẩu và mạng.");
    } catch {
      setError("Không đăng nhập được. Kiểm tra email, mật khẩu và mạng.");
    }
    setBusy(false);
  };
  return (
    <form onSubmit={submit} aria-busy={busy} className="mx-auto max-w-sm space-y-3 p-6 pt-20">
      <h1 className="text-2xl font-bold">Kho nhà</h1>
      <Field label="Email" type="email" autoComplete="username" required disabled={busy} value={email} onChange={(e) => setEmail(e.target.value)} />
      <Field label="Mật khẩu" type="password" autoComplete="current-password" required disabled={busy} value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <p role="alert" className="text-sm text-warn">{error}</p>}
      <Button type="submit" className="flex w-full items-center justify-center gap-2" disabled={busy}>
        {busy && <Spinner />}
        {busy ? "Đang đăng nhập…" : "Đăng nhập"}
      </Button>
    </form>
  );
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("Thiếu StoreProvider");
  return s;
}
