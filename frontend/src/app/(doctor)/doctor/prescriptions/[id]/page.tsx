'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Share2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ErrorState } from '@/components/common/states';
import { StatusBadge } from '@/components/common/status-badge';
import { CodeBlock } from '@/components/doctor/doctor-state-notice';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCode } from '@/lib/prescriptions/verification';
import { useDoctorPrescription, usePrescriptionVerification } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate, formatDateTime } from '@/lib/format/date';
import { formatEgyptianPhone } from '@/lib/format/phone';

export default function DoctorPrescriptionPage() {
  const params = useParams<{ id: string }>();
  const { t, locale } = useI18n();
  const query = useDoctorPrescription(params.id);
  const code = query.data?.verificationCode ? formatCode(query.data.verificationCode) : null;
  const verification = usePrescriptionVerification(code);

  if (query.isLoading) return <Skeleton className="h-72 w-full" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return null;

  const prescription = query.data;
  const status = verification.data?.status;
  const verdict = verification.isLoading
    ? 'pending'
    : status === 'VALID'
      ? 'valid'
      : status === 'INVALID_SIGNATURE'
        ? 'invalid'
        : 'unknown';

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
        await nav.share({ title: t('doctor.detailTitle'), text });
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

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0">
          <p className="micro-label">{t('doctor.detailTitle')}</p>
          <h1 className="mt-1 text-[1.25rem] font-semibold tracking-tight">{prescription.doctorName ?? t('doctor.detailTitle')}</h1>
          <p className="mt-1 text-[12px] text-muted-foreground">
            {prescription.issuedAt ? formatDate(prescription.issuedAt, locale) : '—'} ·{' '}
            <span className="numeric">{prescription.items.length}</span> {t('doctor.items')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge kind="PRESCRIPTION" status={prescription.status} />
          <Button asChild size="sm" variant="ghost">
            <Link href="/doctor">
              <ArrowLeft className="rtl:rotate-180" />
              {t('doctor.backToList')}
            </Link>
          </Button>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <section aria-labelledby="code-heading" className="border border-border bg-paper-raised p-4">
          <h2 id="code-heading" className="micro-label">
            {t('rx.verificationCode')}
          </h2>
          <div className="mt-2">
            {code ? <CodeBlock code={code} size="lg" /> : <p className="text-[12.5px] text-muted-foreground">{t('states.empty')}</p>}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span
              className={
                verdict === 'valid'
                  ? 'inline-flex items-center gap-1.5 text-[12.5px] font-medium text-success'
                  : verdict === 'invalid'
                    ? 'inline-flex items-center gap-1.5 text-[12.5px] font-medium text-destructive'
                    : 'inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground'
              }
            >
              {verdict === 'invalid' ? <ShieldAlert className="size-4" aria-hidden /> : <ShieldCheck className="size-4" aria-hidden />}
              {verdict === 'valid'
                ? t('doctor.signatureValid')
                : verdict === 'invalid'
                  ? t('doctor.signatureInvalid')
                  : verdict === 'pending'
                    ? t('rx.verifying')
                    : t('rx.verifyUnknown')}
            </span>
            {code && (
              <Button size="sm" variant="outline" onClick={() => void share()}>
                <Share2 />
                {t('doctor.share')}
              </Button>
            )}
          </div>

          <dl className="mt-3 grid gap-x-6 gap-y-1.5 border-t border-border pt-3 text-[12px] sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">{t('doctor.algorithm')}</dt>
              <dd dir="ltr">HMAC-SHA256</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">{t('doctor.signedAt')}</dt>
              <dd>{prescription.signedAt ? formatDateTime(prescription.signedAt, locale) : '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">{t('rx.verifyItemCount')}</dt>
              <dd className="numeric">{verification.data?.itemCount ?? prescription.items.length}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">{t('rx.verifyDispensed')}</dt>
              <dd>{verification.data?.dispensed ? t('actions.yes') : t('actions.no')}</dd>
            </div>
          </dl>
          <p className="mt-3 max-w-[68ch] text-[11.5px] leading-relaxed text-muted-foreground">{t('doctor.verifyNote')}</p>
        </section>

        <aside className="space-y-4">
          <section className="border border-border bg-paper-raised p-4">
            <h2 className="micro-label">{t('doctor.patient')}</h2>
            {prescription.patient ? (
              <div className="mt-2 space-y-1 text-[12.5px]">
                <p className="font-medium">{prescription.patient.fullName}</p>
                <p dir="ltr" className="text-muted-foreground">
                  {formatEgyptianPhone(prescription.patient.phone)}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{t('doctor.notClaimed')}</p>
            )}

            {prescription.claimCode && (
              <div className="mt-3 border-t border-border pt-3">
                <CodeBlock code={formatCode(prescription.claimCode)} label={t('doctor.claimCode')} />
                {prescription.claimCodeExpiresAt && (
                  <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                    {t('doctor.claimExpires')} {formatDate(prescription.claimCodeExpiresAt, locale)}
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="border border-border bg-paper-raised p-4">
            <h2 className="micro-label">{t('doctor.checks')}</h2>
            {prescription.dispensingChecks && prescription.dispensingChecks.length > 0 ? (
              <ul className="mt-2 space-y-2 text-[12px]">
                {prescription.dispensingChecks.map((check) => (
                  <li key={check.id} className="flex items-baseline justify-between gap-2 border-b border-border pb-1.5 last:border-0">
                    <span className="min-w-0 truncate">{check.pharmacy?.name ?? t('doctor.checkedAt')}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{formatDateTime(check.checkedAt, locale)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[12px] text-muted-foreground">{t('doctor.noChecks')}</p>
            )}
          </section>
        </aside>
      </div>

      <section aria-labelledby="signed-items-heading">
        <h2 id="signed-items-heading" className="border-b border-border pb-2 text-[13px] font-semibold">
          {t('doctor.itemsAsSigned')}
        </h2>
        <div className="mt-2 overflow-x-auto border-b border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">#</TableHead>
                <TableHead>{t('prescriptions.itemName')}</TableHead>
                <TableHead>{t('doctor.createDosage')}</TableHead>
                <TableHead className="hidden sm:table-cell">{t('doctor.createInstructions')}</TableHead>
                <TableHead className="text-end">{t('doctor.createQuantity')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {prescription.items.map((item, index) => (
                <TableRow key={item.id}>
                  <TableCell className="numeric text-[11px] text-muted-foreground">{String(index + 1).padStart(2, '0')}</TableCell>
                  <TableCell className="text-[12.5px] font-medium">{item.rawName}</TableCell>
                  <TableCell className="text-[12px] text-muted-foreground">{item.dosage || '—'}</TableCell>
                  <TableCell className="hidden text-[12px] text-muted-foreground sm:table-cell">{item.instructions || '—'}</TableCell>
                  <TableCell className="numeric text-end text-[12.5px]">{item.quantity}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
