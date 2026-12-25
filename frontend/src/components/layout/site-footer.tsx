'use client';

import Link from 'next/link';
import { Logo } from '@/components/layout/logo';
import { useI18n } from '@/lib/i18n';

/** Footer: one ink band, four columns, hairline rules, the honest disclaimer last. */
export function SiteFooter() {
  const { t } = useI18n();
  const year = new Date().getFullYear();

  const columns = [
    {
      title: t('footer.product'),
      items: [
        { label: t('footer.how'), href: '/#how' },
        { label: t('footer.medicines'), href: '/medicines' },
        { label: t('footer.faq'), href: '/#faq' },
      ],
    },
    {
      title: t('footer.account'),
      items: [
        { label: t('footer.login'), href: '/login' },
        { label: t('footer.register'), href: '/register' },
        { label: t('footer.pharmacy'), href: '/register/pharmacy' },
      ],
    },
  ];

  return (
    <footer className="on-dark mt-auto">
      <div className="shell grid gap-12 py-16 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo inverse />
          <p className="max-w-[34ch] text-[13px] leading-relaxed text-muted-foreground">{t('app.description')}</p>
        </div>

        {columns.map((column) => (
          <div key={column.title} className="space-y-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-paper/45">{column.title}</h2>
            <ul className="space-y-2.5 text-[13px]">
              {column.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="text-paper/75 transition-colors hover:text-paper">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-border">
        <div className="shell flex flex-col gap-3 py-6 text-[11.5px] leading-relaxed text-paper/45 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <p className="max-w-[70ch]">{t('footer.disclaimer')}</p>
            <p className="max-w-[70ch]">{t('footer.protoNote')}</p>
          </div>
          <p className="numeric shrink-0">
            © {year} {t('app.name')} · {t('footer.rights')}
          </p>
        </div>
      </div>
    </footer>
  );
}
