"use client";
import { useEffect, useId, useRef, useState, type Key, type ReactNode } from "react";
import { Empty, cx } from "./ui";

type Props<T> = {
  label: string;
  placeholder: string;
  query: string;
  onQuery: (q: string) => void;
  items: T[];
  getKey: (item: T) => Key;
  renderItem: (item: T) => ReactNode;
  onPick: (item: T) => void;
  isDisabled?: (item: T) => boolean;
  isSelected?: (item: T) => boolean;
  emptyText?: string;
  emptyAction?: ReactNode;
};

export default function SearchSelect<T>({ label, placeholder, query, onQuery, items, getKey, renderItem, onPick, isDisabled, isSelected, emptyText = "Không có kết quả.", emptyAction }: Props<T>) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const pick = (item: T) => { onPick(item); onQuery(""); setOpen(false); };

  return (
    <div ref={root} className="relative">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} onClick={() => setOpen((o) => !o)} className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-line bg-card px-3 text-left text-base">
        <span>{label}</span>
        <svg viewBox="0 0 24 24" className={cx("size-5 shrink-0 text-muted transition-transform", open && "rotate-180")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="absolute inset-x-0 top-full z-10 mt-1 space-y-2 rounded-xl border border-line bg-card p-2 shadow-lg">
          <input type="search" autoFocus aria-label={placeholder} placeholder={placeholder} value={query} onChange={(e) => onQuery(e.target.value)} className="min-h-11 w-full rounded-xl border border-line bg-page px-3 text-base text-ink placeholder:text-muted" />
          {items.length ? (
            <div id={listId} role="listbox" aria-label={label} className="max-h-72 divide-y divide-line overflow-y-auto">
              {items.map((item) => {
                const disabled = isDisabled?.(item) ?? false;
                const selected = isSelected?.(item) ?? false;
                return (
                  <button key={getKey(item)} type="button" role="option" aria-selected={selected} aria-disabled={disabled} disabled={disabled} onClick={() => pick(item)} className={cx("flex min-h-12 w-full items-center gap-3 px-1 py-1 text-left disabled:opacity-40", selected && "text-brand")}>
                    {renderItem(item)}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <Empty>{emptyText}</Empty>
              {emptyAction && <div onClick={() => setOpen(false)}>{emptyAction}</div>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
