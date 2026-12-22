'use client';

import { Languages } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

export function LocaleToggle({ className }: { className?: string }) {
  const { toggleLocale, t } = useI18n();
  return (
    <Button variant="ghost" size="sm" className={className} onClick={toggleLocale} aria-label={t('lang.label')}>
      <Languages aria-hidden />
      <span className="hidden sm:inline">{t('lang.switch')}</span>
    </Button>
  );
}
