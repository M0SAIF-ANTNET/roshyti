'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { Labeled, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/base';
import { formatCode } from '@/lib/prescriptions/verification';
import { useClaimPrescription } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';

/** The server distinguishes the refusals by message; each gets its own sentence. */
function claimErrorKey(error: ApiError): 'rx.claimUnknown' | 'rx.claimExpired' | 'rx.claimAlready' | 'rx.claimBadSignature' {
  const text = error.messages.join(' ').toLowerCase();
  if (text.includes('expired')) return 'rx.claimExpired';
  if (text.includes('already')) return 'rx.claimAlready';
  if (text.includes('signature')) return 'rx.claimBadSignature';
  return 'rx.claimUnknown';
}

export default function ClaimPrescriptionPage() {
  const { t } = useI18n();
  const router = useRouter();
  const claim = useClaimPrescription();
  const [code, setCode] = useState('');
  const [error, setError] = useState<{ key: string; detail: string | null } | null>(null);

  const submit = async () => {
    setError(null);
    try {
      const result = await claim.mutateAsync(code.trim());
      toast.success(t('rx.claimSuccess'));
      router.push(`/prescriptions/${result.prescription.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setError({ key: 'rx.claimUnknown', detail: null });
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        setError({ key: claimErrorKey(err), detail: err.messages.join(' · ') });
        return;
      }
      setError({ key: 'errors.unknown', detail: err instanceof ApiError ? err.messages.join(' · ') : null });
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={t('nav.prescriptions')} title={t('rx.claimTitle')} subtitle={t('rx.claimSubtitle')} />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
        <form
          className="max-w-md space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          noValidate
        >
          <Labeled label={t('rx.claimCode')} htmlFor="code" hint={t('rx.claimHint')}>
            <Input
              id="code"
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              className="font-mono uppercase tracking-[0.12em]"
              placeholder="CLM-7K4P-9Q2M"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              aria-invalid={Boolean(error)}
            />
          </Labeled>

          {error && (
            <div className="rounded-md border border-destructive/30 bg-destructive-soft p-3" role="alert">
              <p className="text-[13px] font-medium text-destructive">{t(error.key as 'rx.claimUnknown')}</p>
              {error.detail && <p className="mt-1 text-[11.5px] leading-relaxed text-foreground/70">{error.detail}</p>}
            </div>
          )}

          <Button type="submit" size="lg" loading={claim.isPending} disabled={code.trim().length < 8}>
            <KeyRound />
            {t('rx.claimSubmit')}
          </Button>
        </form>

        <aside className="h-fit rounded-lg border border-border bg-card p-5">
          <p className="micro-label">{t('rx.electronic')}</p>
          <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">{t('rx.electronicNote')}</p>
          <p className="mt-3 border-t border-border pt-3 text-[11.5px] leading-relaxed text-muted-foreground">{t('rx.manualNote')}</p>
          {code.trim().length >= 8 && (
            <p className="mt-3 text-[11px] text-muted-foreground" dir="ltr">
              {formatCode(code)}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
