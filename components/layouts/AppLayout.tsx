"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck,
  Clock,
  Factory,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  ShieldCheck,
  ShoppingBag,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuthSession } from "@/components/providers/AuthSessionProvider";
import { AppShellSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useStockAlertsQuery } from "@/lib/api/scm";
import { ModuleCode } from "@/lib/types/domain";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  moduleCode?: ModuleCode;
  ownerOnly?: boolean;
  badgeCount?: number;
}

function RealtimeClock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const initTimer = window.setTimeout(() => setNow(new Date()), 0);
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  if (!now) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Clock className="h-4 w-4 shrink-0" />
        <span className="tabular-nums">--:--:-- WIB</span>
      </div>
    );
  }

  const timeText = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(now)
    .replaceAll(".", ":");

  const dateText = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(now);

  return (
    <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
      <Clock className="h-4 w-4 shrink-0 text-emerald-800" />
      <span className="font-semibold text-slate-900 tabular-nums">{timeText} WIB</span>
      <span className="hidden text-slate-300 sm:inline">|</span>
      <span className="hidden text-slate-500 sm:inline">{dateText}</span>
    </div>
  );
}

function SidebarNav({
  items,
  pathname,
  onNavigate,
}: {
  items: NavItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "bg-emerald-900 text-white"
                : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Icon className={`h-4 w-4 shrink-0 ${active ? "text-emerald-200" : "text-slate-500"}`} />
              <span>{item.label}</span>
            </span>
            {item.badgeCount !== undefined && item.badgeCount > 0 && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  active ? "bg-amber-400 text-slate-950" : "bg-amber-100 text-amber-800"
                }`}
                title={`${item.badgeCount} produk mendekati/di bawah stok minimum`}
              >
                <AlertTriangle className="h-3 w-3" />
                {item.badgeCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { sessionUser, isAuthLoading, isOwner, can, logoutSession } = useAuthSession();
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);
  const mobileMenuOpen = mobileMenuPath === pathname;

  const canViewScm = can("SCM", "view");
  const stockAlertsQuery = useStockAlertsQuery(Boolean(sessionUser) && canViewScm);
  const stockAlertCount = stockAlertsQuery.data?.count ?? 0;

  useEffect(() => {
    if (!isAuthLoading && !sessionUser) {
      router.replace("/login");
    }
  }, [isAuthLoading, sessionUser, router]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuPath(null);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  if (isAuthLoading) {
    return <AppShellSkeleton />;
  }

  if (!sessionUser) {
    return null;
  }

  const navItems: NavItem[] = [
    { href: "/", label: "Dasbor Utama", icon: LayoutDashboard },
    { href: "/absensi", label: "Absensi", icon: CalendarCheck },
    { href: "/sales", label: "Sales & Marketing", icon: ShoppingBag, moduleCode: "SALES" },
    {
      href: "/scm",
      label: "Supply Chain (SCM)",
      icon: Factory,
      moduleCode: "SCM",
      badgeCount: stockAlertCount,
    },
    { href: "/finance", label: "Finance & Accounting", icon: Wallet, moduleCode: "FINANCE" },
    { href: "/hr", label: "Human Resources", icon: Users, moduleCode: "HR" },
    {
      href: "/users",
      label: "Pengguna & Hak Akses",
      icon: ShieldCheck,
      ownerOnly: true,
    },
    { href: "/panduan", label: "Panduan Input PO", icon: BookOpen },
  ];

  const visibleNav = navItems.filter((item) => {
    if (item.ownerOnly) return isOwner;
    if (item.moduleCode) return can(item.moduleCode, "view");
    return true;
  });

  const handleLogout = async () => {
    await logoutSession();
    router.replace("/login");
  };

  return (
    <div className="flex min-h-screen bg-[#f6f8f7] text-slate-900">
      {/* Sidebar Desktop */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-900 text-white">
            <Leaf className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-slate-900">
              Kelo-ERP
            </span>
            <span className="block text-[11px] font-medium text-slate-500">UMKM Keloria</span>
          </div>
        </div>
        <SidebarNav items={visibleNav} pathname={pathname} />
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden animate-fade-in">
          <div
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
            onClick={() => setMobileMenuPath(null)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r border-slate-200 bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-900 text-white">
                  <Leaf className="h-5 w-5" />
                </div>
                <div className="leading-tight">
                  <span className="block text-base font-bold tracking-tight text-slate-900">
                    Kelo-ERP
                  </span>
                  <span className="block text-[11px] font-medium text-slate-500">UMKM Keloria</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuPath(null)}
                aria-label="Tutup menu navigasi"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarNav
              items={visibleNav}
              pathname={pathname}
              onNavigate={() => setMobileMenuPath(null)}
            />
          </aside>
        </div>
      )}

      {/* Area Utama */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuPath(pathname)}
              aria-label="Buka menu navigasi"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <RealtimeClock />
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="max-w-[120px] text-right leading-tight sm:max-w-[200px]">
              <p className="truncate text-xs font-semibold text-slate-900 sm:text-sm">
                {sessionUser.full_name}
              </p>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                @{sessionUser.username}
              </p>
            </div>
            <StatusBadge status={sessionUser.role_name} />
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar dari akun"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        {/* Konten Halaman */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
