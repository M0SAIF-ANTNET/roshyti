'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';

/**
 * The last line of defence: if a screen throws, the patient gets an Arabic
 * explanation and a retry instead of a blank page. The error itself stays in the
 * console - nothing about the failure is dressed up as success.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();

  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-16">
      <div className="w-full max-w-md text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-pill bg-destructive-soft text-destructive">
          <AlertTriangle className="size-5" aria-hidden />
        </span>
        <h1 className="title-2 mt-5">{t('error.title')}</h1>
        <p className="mt-3 text-[13.5px] leading-relaxed text-muted-foreground">{t('error.body')}</p>
        {error.digest && (
          <p className="mt-2 text-[11px] text-muted-foreground/70" dir="ltr">
            {error.digest}
          </p>
        )}
        <div className="mt-6">
          <Button onClick={reset}>{t('actions.retry')}</Button>
        </div>
      </div>
    </div>
  );
}
