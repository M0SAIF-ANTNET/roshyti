'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { LocaleToggle } from '@/components/layout/locale-toggle';
import { Logo } from '@/components/layout/logo';
import { homeForRole, useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * Marketing header: a wordmark, four quiet links, one dark pill.
 * No dropdowns, no mega-menu, no search field. The page is the product.
 */
export function SiteHeader() {
  const { t } = useI18n();
  const { status, user } = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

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

  const links = [
    { href: '/#how', label: t('nav.howItWorks') },
    { href: '/medicines', label: t('nav.medicines') },
    { href: '/#network', label: t('nav.pharmacies') },
    { href: '/#faq', label: t('nav.faqs') },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/92 backdrop-blur-md">
      <div className="shell flex h-[60px] items-center justify-between gap-6">
        <Logo />

        <nav aria-label={t('nav.main')} className="hidden items-center gap-7 md:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="link-quiet text-[13px] text-muted-foreground hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1.5">
          <LocaleToggle />
          {status === 'authenticated' && user ? (
            <Link
              href={homeForRole(user.role)}
              className="inline-flex h-9 items-center rounded-pill bg-action px-4 text-[13px] font-medium text-action-foreground transition-colors hover:bg-action-hover"
            >
              {t('nav.dashboard')}
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden h-9 items-center rounded-pill px-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
              >
                {t('nav.login')}
              </Link>
              <Link
                href="/register"
                className="inline-flex h-9 items-center rounded-pill bg-action px-4 text-[13px] font-medium text-action-foreground transition-colors hover:bg-action-hover"
              >
                {t('nav.register')}
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? t('actions.close') : t('actions.menu')}
            className="-me-1 grid size-9 place-items-center rounded-pill text-foreground md:hidden"
          >
            {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </div>
      </div>

      <div
        id="site-menu"
        hidden={!open}
        className={cn('border-t border-border bg-background md:hidden', open ? 'block' : 'hidden')}
      >
        <nav aria-label={t('nav.mobile')} className="shell flex flex-col py-3">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-sm px-1 py-3 text-sm text-foreground/85 hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
          <Link href="/login" className="rounded-sm px-1 py-3 text-sm text-foreground/85 hover:text-foreground">
            {t('nav.login')}
          </Link>
        </nav>
      </div>
    </header>
  );
}
