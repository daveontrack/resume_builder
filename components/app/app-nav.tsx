"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/landing/logo";
import { credits, Sparkle } from "@/components/ui";
import { usage, useAppState } from "@/lib/store";

const links = [
  { href: "/dashboard", label: "Resumes" },
  { href: "/billing", label: "Billing" },
  { href: "/account", label: "Account" },
  { href: "/contact-us", label: "Contact" },
];

export function AppNav() {
  const pathname = usePathname();
  const state = useAppState();

  return (
    <header className="sticky top-0 z-30 border-b border-[#e8e9ef] bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-[1440px] items-center gap-3 px-4 sm:gap-8 sm:px-8 lg:px-12">
        <Logo href="/dashboard" className="text-xl" />
        <nav className="ml-auto flex gap-1 rounded-full bg-[#f5f6fa] p-1 text-sm sm:ml-4">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname.startsWith(link.href) ? "page" : undefined}
              className="rounded-full px-4 py-2 text-slate-500 transition hover:text-slate-900 aria-[current=page]:bg-white aria-[current=page]:font-medium aria-[current=page]:text-slate-900 aria-[current=page]:shadow-sm"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        {state && (
          <div className="ml-auto hidden items-center gap-3 sm:flex">
            <Link
              href="/billing"
              className="flex items-center gap-1.5 rounded-full bg-[#eeedff] px-3 py-2 text-sm font-medium text-indigo-700 transition hover:bg-[#e4e2ff]"
            >
              <Sparkle /> {credits(usage(state).credits)}
            </Link>
            <Link
              href="/account"
              aria-label="Account"
              className="grid size-10 place-items-center rounded-full bg-[#292754] text-sm font-medium text-white ring-4 ring-[#f0efff]"
            >
              {state.user.name.charAt(0)}
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
