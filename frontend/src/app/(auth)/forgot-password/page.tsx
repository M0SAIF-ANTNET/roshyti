'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FieldError, Labeled } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/base';
import { authApi } from '@/lib/api/endpoints';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import { resetConfirmSchema, resetRequestSchema } from '@/lib/validation/schemas';
import type { z } from 'zod';

type RequestInput = z.infer<typeof resetRequestSchema>;
type ConfirmInput = z.infer<typeof resetConfirmSchema>;

export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const [step, setStep] = useState<'request' | 'confirm' | 'done'>('request');
  const [identifier, setIdentifier] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestForm = useForm<RequestInput>({ resolver: zodResolver(resetRequestSchema), defaultValues: { identifier: '' } });
  const confirmForm = useForm<ConfirmInput>({
    resolver: zodResolver(resetConfirmSchema),
    defaultValues: { identifier: '', code: '', newPassword: '' },
  });

  const message = (key?: string) => {
    if (!key) return undefined;
    const translated = t(key as DictKey);
    return translated === key ? key : translated;
  };

  const onRequest = requestForm.handleSubmit(async (values) => {
    setError(null);
    try {
      const result = await authApi.requestReset(values.identifier);
      setIdentifier(values.identifier);
      setDevCode(result.devOnlyOtp ?? null);
      confirmForm.setValue('identifier', values.identifier);
      setStep('confirm');
    } catch (err) {
      setError(err instanceof ApiError ? err.messages.join(' · ') : t('errors.unknown'));
    }
  });

  const onConfirm = confirmForm.handleSubmit(async (values) => {
    setError(null);
    try {
      await authApi.confirmReset(values.identifier, values.code, values.newPassword);
      toast.success(t('auth.forgot.success'));
      setStep('done');
    } catch (err) {
      setError(err instanceof ApiError ? err.messages.join(' · ') : t('errors.unknown'));
    }
  });

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <p className="eyebrow">{t('nav.login')}</p>
        <h1 className="title-1">{t('auth.forgot.title')}</h1>
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">{t('auth.forgot.subtitle')}</p>
      </div>

      {step === 'request' && (
        <form className="space-y-4" onSubmit={onRequest} noValidate>
          <Labeled label={t('auth.forgot.identifier')} htmlFor="identifier">
            <Input id="identifier" dir="ltr" autoComplete="username" {...requestForm.register('identifier')} />
            <FieldError message={message(requestForm.formState.errors.identifier?.message)} />
          </Labeled>
          <Button type="submit" size="lg" className="w-full" loading={requestForm.formState.isSubmitting}>
            {t('auth.forgot.send')}
          </Button>
        </form>
      )}

      {step === 'confirm' && (
        <form className="space-y-4" onSubmit={onConfirm} noValidate>
          <p className="rounded-md bg-info-soft px-3 py-2.5 text-[12px] leading-relaxed text-info">{t('auth.forgot.noDelivery')}</p>
          {devCode && (
            <p className="rounded-md bg-warning-soft px-3 py-2.5 text-[12.5px] text-warning">
              {t('auth.forgot.devCode')}: <span className="numeric font-semibold">{devCode}</span>
            </p>
          )}
          <Labeled label={t('auth.forgot.code')} htmlFor="code">
            <Input id="code" inputMode="numeric" dir="ltr" maxLength={6} className="numeric tracking-[0.4em]" {...confirmForm.register('code')} />
            <FieldError message={message(confirmForm.formState.errors.code?.message)} />
          </Labeled>
          <Labeled label={t('auth.forgot.newPassword')} htmlFor="newPassword" hint={t('errors.passwordRule')}>
            <Input id="newPassword" type="password" dir="ltr" autoComplete="new-password" {...confirmForm.register('newPassword')} />
            <FieldError message={message(confirmForm.formState.errors.newPassword?.message)} />
          </Labeled>
          <Button type="submit" size="lg" className="w-full" loading={confirmForm.formState.isSubmitting}>
            {t('auth.forgot.confirm')}
          </Button>
          <p className="text-center text-[11.5px] text-muted-foreground" dir="ltr">
            {identifier}
          </p>
        </form>
      )}

      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive-soft p-3 text-[13px] leading-relaxed text-destructive" role="alert">
          {error}
        </p>
      )}

      {step === 'done' && (
        <p className="rounded-md border border-success/25 bg-success-soft p-4 text-[13px] leading-relaxed">{t('auth.forgot.success')}</p>
      )}

      <p className="border-t border-border pt-5 text-[13px]">
        <Link href="/login" className="text-muted-foreground transition-colors hover:text-foreground">
          {t('auth.forgot.back')}
        </Link>
      </p>
    </div>
  );
}
