'use client';

import { Check, Copy, Lock, ShieldAlert, ShieldX } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import type { DoctorProfile } from '@/lib/api/types';
import { cn } from '@/lib/utils';

/**
 * The approval state, stated once and plainly.
 *
 * A pending doctor is told what is missing and what they cannot do yet; nothing
 * on this panel pretends to be a prescription they could issue.
 */
export function DoctorStateNotice({ profile }: { profile: DoctorProfile }) {
  const { t } = useI18n();
  const { status, rejectionReason } = profile;

  const copy: Record<string, { title: DictKey; body: DictKey; tone: 'warning' | 'destructive'; icon: typeof Lock }> = {
    PENDING: { title: 'doctor.pendingTitle', body: 'doctor.pendingBody', tone: 'warning', icon: Lock },
    REJECTED: { title: 'doctor.rejectedTitle', body: 'doctor.rejectedBody', tone: 'destructive', icon: ShieldX },
    SUSPENDED: { title: 'doctor.suspendedTitle', body: 'doctor.suspendedBody', tone: 'destructive', icon: ShieldAlert },
  };

  const entry = copy[status];
  if (!entry) return null;
  const Icon = entry.icon;

  return (
    <section
      aria-labelledby="doctor-state-heading"
      className={cn(
        'border-s-2 bg-paper-raised px-4 py-3.5',
        entry.tone === 'warning' ? 'border-s-warning' : 'border-s-destructive',
      )}
    >
      <div className="flex items-start gap-2.5">
        <Icon className={cn('mt-0.5 size-4 shrink-0', entry.tone === 'warning' ? 'text-warning' : 'text-destructive')} aria-hidden />
        <div className="min-w-0">
          <h2 id="doctor-state-heading" className="text-[13px] font-semibold">
            {t(entry.title)}
          </h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{t(entry.body)}</p>
          {rejectionReason && (
            <p className="mt-2 text-[12px] leading-relaxed">
              <span className="text-muted-foreground">{t('doctor.reason')}: </span>
              {rejectionReason}
            </p>
          )}
          <p className="mt-2 text-[12px] font-medium">{t('doctor.cannotIssue')}</p>
        </div>
      </div>
    </section>
  );
}

/** A code a person reads aloud or types: monospaced, spaced, copyable. */
export function CodeBlock({
  code,
  label,
  size = 'sm',
}: {
  code: string;
  label?: string;
  size?: 'sm' | 'lg';
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="min-w-0">
      {label && <p className="micro-label mb-1.5">{label}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <code
          dir="ltr"
          className={cn(
            'inline-block select-all rounded-sm border border-border bg-paper px-2.5 font-mono tabular-nums tracking-[0.12em] text-ink-900',
            size === 'lg' ? 'py-2 text-[1.35rem] font-semibold' : 'py-1 text-[13px]',
          )}
        >
          {code}
        </code>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex items-center gap-1 rounded-sm border border-border px-2 py-1 text-[11.5px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
        >
          {copied ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
          {copied ? t('doctor.copied') : t('doctor.copy')}
        </button>
      </div>
    </div>
  );
}
