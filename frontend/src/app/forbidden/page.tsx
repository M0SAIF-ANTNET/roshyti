'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n';

export default function ForbiddenPage() {
  const { t } = useI18n();
  return (
    <main className="relative flex min-h-dvh flex-col justify-center overflow-hidden px-6 py-16">
      <div className="pointer-events-none absolute inset-0 grid-paper opacity-[0.35]" aria-hidden />
      <div className="relative mx-auto w-full max-w-lg">
        <p className="eyebrow">{t('misc.forbiddenTitle')}</p>
        <h1 className="display mt-5 text-[clamp(2.5rem,9vw,4rem)]">403</h1>
        <p className="mt-4 max-w-md text-[14px] leading-[1.85] text-muted-foreground">{t('misc.forbiddenBody')}</p>
        <div className="mt-8 flex items-center gap-5">
          <Link href="/" className="link-brand text-[13px] font-medium">
            {t('misc.goHome')}
          </Link>
        </div>
      </div>
    </main>
  );
}
