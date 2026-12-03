"use client";
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, Field, Loading, Spinner } from "@/components/ui";
import { localActions, type Actions } from "./actions";
import { load, remoteActions, supabase } from "./remote";
import { seed } from "./seed";
import type { Data } from "./types";

type Store = {
  data: Data;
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
const empty: Data = { products: [], receipts: [], customers: [], orders: [], payments: [] };
const message = (e: unknown) => (e instanceof Error ? e.message : "Có lỗi xảy ra.");

export function StoreProvider({ children }: { children: ReactNode }) {
  const demo = !supabase;
  const [data, setData] = useState<Data>(demo ? seed : empty);
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  // Dữ liệu giả: đọc và lưu trong trình duyệt.
  useEffect(() => {
    if (!demo) return;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setData(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, [demo]);
  useEffect(() => {
    if (!demo || !ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {}
  }, [demo, data, ready]);

  // Supabase: theo dõi đăng nhập rồi tải dữ liệu.
  useEffect(() => {
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUserId(session?.user.id ?? null);
      if (!session) { setData(empty); setReady(true); }
    });
    return () => sub.subscription.unsubscribe();
  }, []);
  const refresh = async () => {
    try {
      setData(await load());
      setError("");
    } catch (e) {
      setError(message(e));
    }
    setReady(true);
  };
  useEffect(() => {
    if (!userId) return;
    setReady(false);
    refresh();
    const onFocus = () => {
      setSyncing(true);
      load().then(setData).catch(() => {}).finally(() => setSyncing(false));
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
    try {
      await fn(demo ? localActions(setData) : remoteActions);
    } catch (e) {
      ok = false;
      setError(`${message(e)} Kiểm tra lại danh sách trước khi lưu lần nữa.`);
    }
    if (!demo) {
      try { setData(await load()); } catch { setError((x) => x || "Không tải lại được dữ liệu. Hãy mở lại trang."); }
    }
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

  if (!ready) return <Loading label="Đang tải dữ liệu…" />;
  if (!demo && !userId) return <Login />;
  return (
    <Ctx.Provider value={{ data, demo, busy, syncing, error, run, reset: () => setData(seed), signOut }}>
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
