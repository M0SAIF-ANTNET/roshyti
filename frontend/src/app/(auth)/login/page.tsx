'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { FieldError, Labeled } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/base';
import { homeForRole, useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import { loginSchema, type LoginInput } from '@/lib/validation/schemas';

function LoginForm() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { identifier: '', password: '' } });

  const message = (key: string) => {
    const translated = t(key as DictKey);
    return translated === key ? key : translated;
  };

  /**
   * The API answers in English. On an Arabic-first screen that reads as a
   * different product, so the four sign-in outcomes it can return are mapped
   * here and anything unexpected keeps its own words.
   */
  const loginErrorText = (detail: string) => {
    const text = detail.toLowerCase();
    if (text.includes('invalid credentials')) return t('auth.error.invalid');
    if (text.includes('too many failed attempts')) return t('auth.error.locked');
    if (text.includes('suspended')) return t('auth.error.suspended');
    if (text.includes('pending approval')) return t('auth.error.pending');
    return detail || t('auth.error.generic');
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const user = await login(values.identifier, values.password);
      const next = params.get('next');
      router.replace(next && next.startsWith('/') ? next : homeForRole(user.role));
    } catch (error) {
      const detail = error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown');
      setServerError(loginErrorText(detail));
    }
  });

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <p className="eyebrow">{t('nav.login')}</p>
        <h1 className="title-1">{t('auth.login.title')}</h1>
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">{t('auth.login.subtitle')}</p>
      </div>

      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <Labeled label={t('auth.login.identifier')} htmlFor="identifier">
          <Input
            id="identifier"
            autoComplete="username"
            dir="ltr"
            {...form.register('identifier')}
            aria-invalid={Boolean(form.formState.errors.identifier)}
          />
          <FieldError message={form.formState.errors.identifier && message(form.formState.errors.identifier.message ?? '')} />
        </Labeled>

        <Labeled label={t('auth.login.password')} htmlFor="password">
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            dir="ltr"
            {...form.register('password')}
            aria-invalid={Boolean(form.formState.errors.password)}
          />
          <FieldError message={form.formState.errors.password && message(form.formState.errors.password.message ?? '')} />
        </Labeled>

        {serverError && (
          <p className="rounded-md border border-destructive/30 bg-destructive-soft p-3 text-[13px] leading-relaxed text-destructive" role="alert">
            {serverError}
          </p>
        )}

        <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          {t('auth.login.submit')}
        </Button>
      </form>

      <div className="flex items-center justify-between gap-3 text-[13px]">
        <span className="text-muted-foreground">
          {t('auth.login.noAccount')}{' '}
          <Link href="/register" className="font-medium text-primary hover:underline">
            {t('nav.register')}
          </Link>
        </span>
        <Link href="/forgot-password" className="text-muted-foreground transition-colors hover:text-foreground">
          {t('auth.login.forgot')}
        </Link>
      </div>

      <p className="text-[12.5px] text-muted-foreground">
        <Link href="/register/doctor" className="transition-colors hover:text-foreground">
          {t('doctor.registerLink')}
        </Link>
      </p>

    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
