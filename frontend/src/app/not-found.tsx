'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <main className="relative flex min-h-dvh flex-col justify-center overflow-hidden px-6 py-16">
      <div className="pointer-events-none absolute inset-0 grid-paper opacity-[0.35]" aria-hidden />
      <div className="relative mx-auto w-full max-w-lg">
        <p className="display mt-5 text-[clamp(3rem,12vw,5.5rem)] text-primary">404</p>
        <h1 className="title-2 mt-5">{t('misc.notFoundTitle')}</h1>
        <p className="mt-3 max-w-md text-[14px] leading-[1.85] text-muted-foreground">{t('misc.notFoundBody')}</p>
        <div className="mt-8">
          <Link href="/" className="link-brand text-[13px] font-medium">
            {t('misc.goHome')}
          </Link>
        </div>
      </div>
    </main>
  );
}
