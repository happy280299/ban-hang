"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export const usePath = () => usePathname();
export function NavLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return <Link href={href} className={className}>{children}</Link>;
}
