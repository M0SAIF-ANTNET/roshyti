'use client';

import { Share2, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatCode } from '@/lib/prescriptions/verification';
import { usePrescriptionVerification } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import type { Prescription } from '@/lib/api/types';
import { formatDate } from '@/lib/format/date';

/**
 * How a prescription says where it came from.
 *
 * Only an ELECTRONIC prescription carries a signature, so only it gets the
 * word "verified". A manual or scanned one is shown as what it is: a document
 * the pharmacist checks by hand. A signature that does not verify is stated
 * outright, never hidden.
 */
export function ElectronicPrescriptionPanel({ prescription }: { prescription: Prescription }) {
  const { t, locale } = useI18n();
  const code = prescription.verificationCode ? formatCode(prescription.verificationCode) : null;
  const electronic = prescription.origin === 'ELECTRONIC';
  const verification = usePrescriptionVerification(electronic ? code : null);

  const share = async () => {
    if (!code) return;
    const text = `${t('rx.verificationCode')}: ${code}`;
    // A typed alias: the Web Share API is not in every lib.dom, and narrowing
    // `navigator` itself makes the clipboard call below unreachable for the compiler.
    const nav = navigator as Navigator & {
      share?: (data: { title?: string; text?: string }) => Promise<void>;
    };
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ title: t('rx.electronic'), text });
        return;
      } catch {
        return;
      }
    }
    try {
      await nav.clipboard.writeText(code);
    } catch {
      /* The code is on screen; copying is only a convenience. */
    }
  };

  if (!electronic) {
    return (
      <section aria-labelledby="rx-origin-heading" className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="rx-origin-heading" className="text-[13px] font-semibold">
            {t('prescriptions.details')}
          </h2>
          <Badge variant="secondary">{prescription.origin === 'SCANNED' ? t('rx.scanned') : t('rx.manual')}</Badge>
        </div>
        <p className="mt-2 max-w-[64ch] text-[12px] leading-relaxed text-muted-foreground">{t('rx.manualNote')}</p>
      </section>
    );
  }

  const status = verification.data?.status;
  const verdict = verification.isLoading
    ? 'pending'
    : status === 'VALID'
      ? 'valid'
      : status === 'INVALID_SIGNATURE'
        ? 'invalid'
        : 'unknown';

  return (
    <section aria-labelledby="rx-electronic-heading" className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="rx-electronic-heading" className="text-[13px] font-semibold">
          {t('rx.electronic')}
        </h2>
        <Badge variant="success">
          <ShieldCheck className="size-3" aria-hidden />
          {t('rx.signed')}
        </Badge>
      </div>

      <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-[12.5px] sm:grid-cols-2">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">{t('rx.issuedBy')}</dt>
          <dd className="font-medium">{prescription.doctorName ?? t('misc.unknown')}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">{t('rx.license')}</dt>
          <dd dir="ltr" className="font-mono text-[12px]">
            {verification.data?.doctor?.licenseNumber ?? '—'}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">{t('doctor.issuedAt')}</dt>
          <dd>{prescription.issuedAt ? formatDate(prescription.issuedAt, locale) : '—'}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">{t('rx.verificationCode')}</dt>
          <dd dir="ltr" className="font-mono text-[12px] tracking-[0.08em]">
            {code ?? '—'}
          </dd>
        </div>
      </dl>

      <div
        className={
          verdict === 'invalid'
            ? 'mt-4 rounded-md border border-destructive/35 bg-destructive-soft p-3.5'
            : verdict === 'valid'
              ? 'mt-4 rounded-md border border-success/30 bg-success-soft p-3.5'
              : 'mt-4 rounded-md border border-border bg-muted p-3.5'
        }
        role="status"
      >
        <p className="flex items-center gap-2 text-[13px] font-semibold">
          {verdict === 'invalid' ? (
            <ShieldAlert className="size-4 text-destructive" aria-hidden />
          ) : verdict === 'valid' ? (
            <ShieldCheck className="size-4 text-success" aria-hidden />
          ) : (
            <ShieldQuestion className="size-4 text-muted-foreground" aria-hidden />
          )}
          {verdict === 'invalid'
            ? t('rx.verifyCannotUse')
            : verdict === 'valid'
              ? t('rx.verifyValid')
              : verdict === 'pending'
                ? t('rx.verifying')
                : t('rx.verifyUnknown')}
        </p>
        {verdict === 'invalid' && <p className="mt-1.5 text-[12px] leading-relaxed text-foreground/80">{t('rx.verifyInvalid')}</p>}
        {verdict === 'valid' && <p className="mt-1.5 text-[12px] leading-relaxed text-foreground/80">{t('rx.electronicNote')}</p>}
      </div>

      {code && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void share()}>
            <Share2 />
            {t('rx.share')}
          </Button>
          {verification.data?.pharmacistChecked && (
            <span className="text-[11.5px] text-muted-foreground">{t('rx.verifyChecked')}</span>
          )}
        </div>
      )}
    </section>
  );
}
