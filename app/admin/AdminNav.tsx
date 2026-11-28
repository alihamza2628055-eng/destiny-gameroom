"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  CreditCard,
  Flag,
  Gamepad2,
  LayoutDashboard,
  Megaphone,
  MessagesSquare,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui";

const LINKS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/players", label: "Players", icon: Users, exact: false },
  { href: "/admin/messages", label: "Messaging", icon: MessagesSquare, exact: false },
  { href: "/admin/games", label: "Games", icon: Gamepad2, exact: false },
  { href: "/admin/promotions", label: "Promotions", icon: Megaphone, exact: false },
  { href: "/admin/notifications", label: "Notifications", icon: Bell, exact: false },
  { href: "/admin/payments", label: "Payments", icon: CreditCard, exact: false },
  { href: "/admin/reports", label: "Reports", icon: Flag, exact: false },
  { href: "/admin/settings", label: "Settings", icon: Settings, exact: false },
];

export default function AdminNav({
  name,
  roleLabel,
  isSuper,
}: {
  name: string;
  roleLabel: string;
  isSuper: boolean;
}) {
  const pathname = usePathname();

  return (
    <header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-gold">
            Destiny Gameroom
          </p>
          <h1 className="font-display text-2xl font-bold text-cream">
            Admin dashboard
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-sm font-semibold text-cream">{name}</p>
            <Badge variant={isSuper ? "gold" : "muted"}>{roleLabel}</Badge>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 px-3 py-2 text-sm text-gold transition hover:bg-gold/10"
          >
            <ArrowLeft size={15} />
            Main site
          </Link>
        </div>
      </div>

      <nav
        aria-label="Admin sections"
        className="mt-5 flex gap-1 overflow-x-auto rounded-lg border border-gold/20 bg-panel p-1"
      >
        {LINKS.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition ${
                active
                  ? "bg-gold/20 text-gold"
                  : "text-muted hover:bg-white/5 hover:text-cream"
              }`}
            >
              <Icon size={15} />
              {label}
            </Link>
          );
        })}
        {isSuper && (
          <Link
            href="/admin/settings#admin-accounts"
            className="flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap text-muted transition hover:bg-white/5 hover:text-cream"
          >
            <ShieldCheck size={15} />
            Admin accounts
          </Link>
        )}
      </nav>
    </header>
  );
}
