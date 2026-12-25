'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Package, Search, ShoppingBasket, UserRound } from 'lucide-react';
import { useBasketCount } from '@/lib/basket';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * The patient's four doors, always one thumb away. The header keeps identity
 * and language; this keeps the things people actually come back for out of a
 * menu. Every target is at least 56px tall including its label, and the bar
 * sits above the safe area on phones with a home indicator.
 *
 * Signed-out visitors see it too: the catalogue and the home page are the
 * front door, and tapping orders or the basket simply asks them to sign in.
 */
const TABS: Array<{ href: string; labelKey: DictKey; icon: React.ComponentType<{ className?: string }> }> = [
  { href: '/medicines', labelKey: 'nav.tabSearch', icon: Search },
  { href: '/orders', labelKey: 'nav.orders', icon: Package },
  { href: '/basket', labelKey: 'nav.basket', icon: ShoppingBasket },
  { href: '/dashboard', labelKey: 'nav.tabAccount', icon: UserRound },
];

export function PatientTabBar() {
  const { t } = useI18n();
  const pathname = usePathname();
  const basketCount = useBasketCount();

  const isActive = (href: string) =>
    href === '/medicines' ? pathname === '/medicines' || pathname.startsWith('/medicines/') : pathname === href;

  return (
    <nav
      aria-label={t('nav.tabbar')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto grid max-w-[560px] grid-cols-4">
        {TABS.map((tab) => {
          const active = isActive(tab.href);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-[3.5rem] flex-col items-center justify-center gap-1 px-1 pb-1.5 pt-2 text-[11px] transition-colors',
                  active ? 'font-medium text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span
                  className={cn(
                    'grid size-9 place-items-center rounded-pill transition-colors',
                    active ? 'bg-primary-soft' : 'bg-transparent',
                  )}
                >
                  <tab.icon className="size-[18px]" aria-hidden />
                </span>
                {t(tab.labelKey)}
                {tab.href === '/basket' && basketCount > 0 && (
                  <span className="numeric absolute end-[calc(50%-1.35rem)] top-1.5 grid min-w-[1.1rem] place-items-center rounded-pill bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                    {basketCount}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
