'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FieldError, Labeled } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/base';
import { authApi } from '@/lib/api/endpoints';
import { setSession } from '@/lib/auth/token-store';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import { patientRegisterSchema, type PatientRegisterInput } from '@/lib/validation/schemas';

export default function RegisterPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<PatientRegisterInput>({
    resolver: zodResolver(patientRegisterSchema),
    defaultValues: { fullName: '', email: '', phone: '', password: '' },
  });

  const message = (key?: string) => {
    if (!key) return undefined;
    const translated = t(key as DictKey);
    return translated === key ? key : translated;
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const result = await authApi.registerPatient(values);
      setSession(result);
      router.replace('/dashboard');
    } catch (error) {
      setServerError(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  });

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <p className="eyebrow">{t('nav.register')}</p>
        <h1 className="title-1">{t('auth.register.title')}</h1>
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">{t('auth.register.subtitle')}</p>
      </div>

      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <Labeled label={t('auth.register.fullName')} htmlFor="fullName">
          <Input id="fullName" autoComplete="name" {...form.register('fullName')} aria-invalid={Boolean(form.formState.errors.fullName)} />
          <FieldError message={message(form.formState.errors.fullName?.message)} />
        </Labeled>
        <Labeled label={t('auth.register.email')} htmlFor="email">
          <Input id="email" type="email" autoComplete="email" dir="ltr" {...form.register('email')} aria-invalid={Boolean(form.formState.errors.email)} />
          <FieldError message={message(form.formState.errors.email?.message)} />
        </Labeled>
        <Labeled label={t('auth.register.phone')} htmlFor="phone" hint="01012345678">
          <Input id="phone" inputMode="tel" autoComplete="tel" dir="ltr" {...form.register('phone')} aria-invalid={Boolean(form.formState.errors.phone)} />
          <FieldError message={message(form.formState.errors.phone?.message)} />
        </Labeled>
        <Labeled label={t('auth.register.password')} htmlFor="password" hint={t('errors.passwordRule')}>
          <Input id="password" type="password" autoComplete="new-password" dir="ltr" {...form.register('password')} aria-invalid={Boolean(form.formState.errors.password)} />
          <FieldError message={message(form.formState.errors.password?.message)} />
        </Labeled>

        {serverError && (
          <p className="rounded-md border border-destructive/30 bg-destructive-soft p-3 text-[13px] leading-relaxed text-destructive" role="alert">
            {serverError}
          </p>
        )}

        <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          {t('auth.register.submit')}
        </Button>
      </form>

      <div className="space-y-2 border-t border-border pt-5 text-[13px]">
        <p className="text-muted-foreground">
          {t('auth.register.haveAccount')}{' '}
          <Link href="/login" className="font-medium text-primary hover:underline">
            {t('nav.login')}
          </Link>
        </p>
        <p>
          <Link href="/register/pharmacy" className="text-muted-foreground transition-colors hover:text-foreground">
            {t('auth.register.pharmacyLink')}
          </Link>
        </p>
        <p>
          <Link href="/register/doctor" className="text-muted-foreground transition-colors hover:text-foreground">
            {t('doctor.registerLink')}
          </Link>
        </p>
      </div>
    </div>
  );
}
