'use client';

import Link from 'next/link';
import { AlertTriangle, Inbox, RefreshCw, ServerCrash } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/base';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import { localizeApiMessage } from '@/lib/format/api-message';
import { cn } from '@/lib/utils';

/** Turns any API/network failure into a localized title and detail. */
export function useErrorText(error: unknown): { title: string; detail: string | null; isNetwork: boolean } {
  const { t, locale } = useI18n();
  /** API refusals are English; the person reading them is not. */
  const detailOf = (messages: string[]) => messages.map((message) => localizeApiMessage(message, locale)).join(' · ');
  if (!(error instanceof ApiError)) {
    return { title: t('errors.unknown'), detail: error instanceof Error ? error.message : null, isNetwork: false };
  }
  if (error.isNetworkError) {
    return { title: t('errors.network'), detail: t('errors.networkHint'), isNetwork: true };
  }
  switch (error.status) {
    case 400:
    case 422:
      return { title: t('errors.validation'), detail: detailOf(error.messages), isNetwork: false };
    case 401:
      return { title: t('errors.unauthorized'), detail: null, isNetwork: false };
    case 403:
      return { title: t('errors.forbidden'), detail: null, isNetwork: false };
    case 404:
      return { title: t('errors.notFound'), detail: null, isNetwork: false };
    case 409:
      return { title: t('errors.conflict'), detail: detailOf(error.messages), isNetwork: false };
    case 429:
      return { title: t('errors.rateLimited'), detail: null, isNetwork: false };
    default:
      return { title: t('errors.server'), detail: detailOf(error.messages), isNetwork: false };
  }
}

/**
 * Errors state the fact, then the next move. The tone is calm: an outline mark,
 * a short title, one line of detail, one retry.
 */
export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const { t } = useI18n();
  const { title, detail, isNetwork } = useErrorText(error);
  return (
    <div
      className={cn('flex flex-col items-start gap-4 rounded-lg border border-border bg-card p-6 sm:flex-row sm:items-center sm:gap-5', className)}
      role="alert"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-pill bg-destructive-soft text-destructive">
        {isNetwork ? <ServerCrash className="size-[18px]" aria-hidden /> : <AlertTriangle className="size-[18px]" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium">{title}</p>
        {detail && <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{detail}</p>}
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="shrink-0">
          <RefreshCw />
          {t('states.retry')}
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
  icon,
  className,
}: {
  title: string;
  body?: string;
  action?: { label: string; href: string };
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-4 rounded-lg border border-dashed border-border px-6 py-14 text-center',
        className,
      )}
    >
      <span className="grid size-11 place-items-center rounded-pill bg-muted text-muted-foreground">
        {icon ?? <Inbox className="size-5" aria-hidden />}
      </span>
      <div className="max-w-[38ch]">
        <p className="text-[15px] font-medium">{title}</p>
        {body && <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{body}</p>}
      </div>
      {action && (
        <Button asChild size="sm">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      )}
    </div>
  );
}

/**
 * Page header: eyebrow, title, one line of context, actions on the far side.
 * The only element allowed to be large inside the app shell.
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
  className,
  titleClassName = 'title-1',
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  eyebrow?: string;
  className?: string;
  /** A greeting is not a page title; screens choose which one they need. */
  titleClassName?: string;
}) {
  return (
    <header className={cn('flex flex-col gap-5 pb-2 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0 space-y-2">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className={titleClassName}>{title}</h1>
        {subtitle && <p className="max-w-[58ch] text-[13.5px] leading-relaxed text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-[12px] leading-relaxed text-destructive" role="alert">
      {message}
    </p>
  );
}

export function Labeled({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-foreground">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11.5px] leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** A number that carries weight, with its label above and its qualifier below. */
export function InlineStat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="numeric mt-2.5 text-[1.6rem] font-semibold leading-none tracking-tight">{value}</p>
      {hint && <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function tKey(key: string): DictKey {
  return key as DictKey;
}
