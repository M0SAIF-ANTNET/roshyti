'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, ShieldCheck } from 'lucide-react';
import { LocaleToggle } from '@/components/layout/locale-toggle';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const NAV: { href: string; labelKey: DictKey; exact?: boolean }[] = [
  { href: '/doctor', labelKey: 'doctor.title', exact: true },
  { href: '/doctor/prescriptions/new', labelKey: 'doctor.newPrescription' },
];

/**
 * The doctor area is a clinical tool, not a shop front.
 *
 * It deliberately shares nothing with the patient or pharmacy shell: a 52px
 * bar, a 176px index rail, hairline rules instead of cards, small type at a
 * tight rhythm, and one accent reserved for the current page. No display type,
 * no illustration, no marketing furniture.
 */
export function DoctorShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const pathname = usePathname();

  const isActive = (item: (typeof NAV)[number]) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

  return (
    <div className="min-h-dvh bg-paper-sunk">
      <a
        href="#doctor-main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-3 focus:z-50 focus:rounded-sm focus:bg-ink-900 focus:px-3 focus:py-1.5 focus:text-[12px] focus:text-paper"
      >
        {t('nav.skip')}
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-paper-raised">
        <div className="mx-auto flex h-[52px] max-w-[1320px] items-center gap-3 px-4 sm:px-6">
          <Link href="/doctor" className="flex items-center gap-2">
            <span aria-hidden className="grid size-6 place-items-center rounded-xs bg-ink-900 text-[11px] font-semibold text-paper">
              ر
            </span>
            <span className="text-[13px] font-semibold tracking-tight">{t('nav.doctor')}</span>
          </Link>

          <span aria-hidden className="mx-1 hidden h-4 w-px bg-border sm:block" />
          <span className="hidden items-center gap-1.5 text-[11.5px] text-muted-foreground sm:flex">
            <ShieldCheck className="size-3.5" aria-hidden />
            {user?.fullName ?? ''}
          </span>

          <div className="ms-auto flex items-center gap-1">
            <LocaleToggle />
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex h-8 items-center gap-1.5 rounded-sm px-2 text-[12px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <LogOut className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">{t('actions.logout')}</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1320px] gap-8 px-4 sm:px-6">
        <aside className="hidden w-[176px] shrink-0 md:block">
          <nav aria-label={t('nav.section')} className="sticky top-[76px] space-y-px py-6">
            {NAV.map((item) => {
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'block border-s-2 px-3 py-1.5 text-[12.5px] transition-colors',
                    active
                      ? 'border-s-ink-900 font-medium text-foreground'
                      : 'border-s-transparent text-muted-foreground hover:border-s-border hover:text-foreground',
                  )}
                >
                  {t(item.labelKey)}
                </Link>
              );
            })}
            <div className="pt-4">
              <Link
                href="/"
                className="block px-3 py-1.5 text-[11.5px] text-muted-foreground/80 transition-colors hover:text-foreground"
              >
                {t('nav.home')}
              </Link>
            </div>
          </nav>
        </aside>

        <main id="doctor-main" className="min-w-0 flex-1 py-6 pb-16">
          <div className="max-w-[1080px] space-y-5">{children}</div>
        </main>
      </div>
    </div>
  );
}
