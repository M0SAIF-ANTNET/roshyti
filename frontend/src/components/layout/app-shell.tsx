'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Bell,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Pill,
  Search,
  Settings,
  Truck,
  ShoppingBasket,
  ShieldCheck,
  Stethoscope,
  Store,
  Users,
  X,
} from 'lucide-react';
import { LocaleToggle } from '@/components/layout/locale-toggle';
import { PatientTabBar } from '@/components/layout/patient-tab-bar';
import { Logo } from '@/components/layout/logo';
import { useAuth } from '@/lib/auth/auth-context';
import { useBasketCount } from '@/lib/basket';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import type { Role } from '@/lib/api/types';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  labelKey: DictKey;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV: Record<Role, NavItem[]> = {
  PATIENT: [
    { href: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
    { href: '/prescriptions', labelKey: 'nav.prescriptions', icon: ClipboardList },
    { href: '/medicines', labelKey: 'nav.medicines', icon: Search },
    { href: '/basket', labelKey: 'nav.basket', icon: ShoppingBasket },
    { href: '/orders', labelKey: 'nav.orders', icon: Package },
    { href: '/addresses', labelKey: 'nav.addresses', icon: MapPin },
    { href: '/notifications', labelKey: 'nav.notifications', icon: Bell },
    { href: '/settings', labelKey: 'nav.settings', icon: Settings },
  ],
  PHARMACY: [
    { href: '/portal', labelKey: 'portal.overview', icon: LayoutDashboard },
    { href: '/portal/orders', labelKey: 'portal.orders', icon: Package },
    { href: '/portal/inventory', labelKey: 'portal.inventory', icon: Pill },
    { href: '/portal/profile', labelKey: 'portal.profile', icon: Store },
  ],
  DOCTOR: [
    { href: '/doctor', labelKey: 'doctor.title', icon: LayoutDashboard },
    { href: '/doctor/prescriptions/new', labelKey: 'doctor.newPrescription', icon: Stethoscope },
  ],
  DELIVERY: [{ href: '/delivery', labelKey: 'nav.deliveries', icon: Truck }],
  ADMIN: [
    { href: '/admin', labelKey: 'admin.analytics', icon: LayoutDashboard },
    { href: '/admin/users', labelKey: 'admin.users', icon: Users },
    { href: '/admin/doctors', labelKey: 'admin.doctors', icon: Stethoscope },
    { href: '/admin/pharmacies', labelKey: 'admin.pharmacies', icon: Store },
    { href: '/admin/catalogue', labelKey: 'admin.catalogue', icon: Pill },
    { href: '/admin/orders', labelKey: 'admin.orders', icon: Package },
    { href: '/admin/audit', labelKey: 'admin.audit', icon: ShieldCheck },
  ],
};

/**
 * The product shell.
 *
 * One 60px bar, one 240px rail, one content column. The rail is quiet: small
 * type, no icons shouting, and a single brand bar marking the current page.
 * On phones the rail folds into a sheet that closes on navigation and on Escape.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = user ? NAV[user.role] : [];
  const basketCount = useBasketCount();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const isActive = (item: NavItem) => {
    if (pathname === item.href) return true;
    if (item.href === '/dashboard') return false;
    return pathname.startsWith(`${item.href}/`);
  };

  const nav = (
    <nav aria-label={t('nav.section')} className="flex flex-col gap-0.5">
      {items.map((item) => {
        const active = isActive(item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'group relative flex items-center gap-2.5 rounded-md px-3 py-2 text-[13.5px] transition-colors duration-150',
              active
                ? 'bg-primary-soft font-medium text-primary'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            <item.icon className={cn('size-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground/80')} />
            {t(item.labelKey)}
            {item.href === '/basket' && basketCount > 0 && (
              <span className="numeric ms-auto rounded-pill bg-primary px-1.5 py-0.5 text-[10.5px] font-semibold text-primary-foreground">
                {basketCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-pill focus:bg-action focus:px-4 focus:py-2 focus:text-[13px] focus:text-action-foreground"
      >
        {t('nav.skip')}
      </a>

      <header className="sticky top-0 z-40 border-b border-border bg-background/92 backdrop-blur-md">
        <div className="flex h-[60px] items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="app-menu"
            aria-label={open ? t('actions.close') : t('actions.menu')}
            className="-ms-1 grid size-9 place-items-center rounded-pill text-foreground hover:bg-accent lg:hidden"
          >
            {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>

          <Logo
            href={
              user?.role === 'PHARMACY'
                ? '/portal'
                : user?.role === 'ADMIN'
                  ? '/admin'
                  : user?.role === 'DELIVERY'
                    ? '/delivery'
                    : '/dashboard'
            }
          />


          <div className="ms-auto flex items-center gap-1.5">
            <LocaleToggle />
            {user && (
              <span className="hidden items-center gap-2 ps-1 md:flex">
                <span className="grid size-7 place-items-center rounded-pill bg-primary-soft text-[11px] font-semibold text-primary">
                  {user.fullName.trim().charAt(0)}
                </span>
                <span className="max-w-[12rem] truncate text-[13px] text-foreground/80">{user.fullName}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex h-8 items-center gap-1.5 rounded-pill px-2.5 text-[12.5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <LogOut className="size-4" aria-hidden />
              <span className="hidden sm:inline">{t('actions.logout')}</span>
            </button>
          </div>
        </div>

        {open && (
          <div id="app-menu" className="border-t border-border bg-card p-3 lg:hidden">
            {nav}
          </div>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-[1320px] gap-10 px-4 sm:px-6">
        <aside className="hidden w-[212px] shrink-0 lg:block">
          <div className="sticky top-[84px] py-8">
            <p className="mb-3 px-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
              {user ? t(`role.${user.role}` as DictKey) : null}
            </p>
            {nav}
            <div className="mt-8 border-t border-border pt-4">
              <Link
                href="/"
                className="flex items-center gap-2 px-3 py-2 text-[12.5px] text-muted-foreground transition-colors hover:text-foreground"
              >
                <span aria-hidden className="rtl:rotate-180">←</span>
                {t('nav.home')}
              </Link>
            </div>
          </div>
        </aside>

        <main id="main" className="min-w-0 flex-1 py-8 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-8">
          <div className="mx-auto max-w-[1080px] space-y-6">{children}</div>
        </main>
      </div>

      {user?.role === 'PATIENT' && <PatientTabBar />}
    </div>
  );
}
