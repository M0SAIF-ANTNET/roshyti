'use client';

import Link from 'next/link';
import { ArrowRight, Plus } from 'lucide-react';
import { ErrorState } from '@/components/common/states';
import { StatusBadge } from '@/components/common/status-badge';
import { DoctorStateNotice } from '@/components/doctor/doctor-state-notice';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCode } from '@/lib/prescriptions/verification';
import { useDoctorPrescriptions, useDoctorProfile } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format/date';

export default function DoctorDashboardPage() {
  const { t, locale } = useI18n();
  const profile = useDoctorProfile();
  const approved = profile.data?.canIssuePrescriptions === true;
  const list = useDoctorPrescriptions({ page: 1 });

  if (profile.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (profile.isError) return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />;
  if (!profile.data) return null;

  const me = profile.data;
  const counts = me.prescriptionsByStatus;
  const prescriptions = list.data?.data ?? [];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0">
          <p className="micro-label">{t('doctor.profile')}</p>
          <h1 className="mt-1 text-[1.35rem] font-semibold tracking-tight">{me.fullName}</h1>
          <p className="mt-1 text-[12px] text-muted-foreground">
            {me.specialty} · <span dir="ltr">{me.licenseNumber}</span> · {me.clinicName}
          </p>
        </div>
        {approved && (
          <Button asChild size="sm" variant="outline">
            <Link href="/doctor/prescriptions/new">
              <Plus />
              {t('doctor.newPrescription')}
            </Link>
          </Button>
        )}
      </header>

      {!approved && <DoctorStateNotice profile={me} />}

      {approved && (
        <>
          <dl className="grid grid-cols-2 gap-px border border-border bg-border sm:grid-cols-4">
            {(['DRAFT', 'CONFIRMED', 'ORDERED', 'FULFILLED'] as const).map((status) => {
              const row = counts.find((entry) => entry.status === status);
              return (
                <div key={status} className="bg-paper-raised px-3.5 py-3">
                  <dt className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    {t(`status.PRESCRIPTION.${status}` as const)}
                  </dt>
                  <dd className="numeric mt-1 text-[1.1rem] font-semibold leading-none">{row?.count ?? 0}</dd>
                </div>
              );
            })}
          </dl>

          <section aria-labelledby="my-rx-heading">
            <div className="flex items-end justify-between gap-3 border-b border-border pb-2">
              <h2 id="my-rx-heading" className="text-[13px] font-semibold">
                {t('doctor.prescriptions')}
              </h2>
              <p className="text-[11.5px] text-muted-foreground">{t('doctor.prescriptionsSubtitle')}</p>
            </div>

            {list.isLoading && <Skeleton className="mt-3 h-40 w-full" />}
            {list.isError && <ErrorState className="mt-3" error={list.error} onRetry={() => void list.refetch()} />}

            {list.data && prescriptions.length === 0 && (
              <div className="mt-3 border border-dashed border-border px-5 py-10 text-center">
                <p className="text-[13px] font-medium">{t('doctor.emptyPrescriptions')}</p>
                <p className="mx-auto mt-1.5 max-w-[46ch] text-[12px] leading-relaxed text-muted-foreground">
                  {t('doctor.emptyPrescriptionsHint')}
                </p>
                <Button asChild size="sm" className="mt-4">
                  <Link href="/doctor/prescriptions/new">{t('doctor.newPrescription')}</Link>
                </Button>
              </div>
            )}

            {prescriptions.length > 0 && (
              <div className="mt-3 overflow-x-auto border-y border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('doctor.code')}</TableHead>
                      <TableHead>{t('doctor.patient')}</TableHead>
                      <TableHead className="hidden sm:table-cell">{t('doctor.issuedAt')}</TableHead>
                      <TableHead className="hidden md:table-cell">{t('doctor.items')}</TableHead>
                      <TableHead>{t('doctor.status')}</TableHead>
                      <TableHead className="text-end">
                        <span className="sr-only">{t('actions.view')}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {prescriptions.map((prescription) => (
                      <TableRow key={prescription.id}>
                        <TableCell>
                          <code dir="ltr" className="whitespace-nowrap font-mono text-[12px] tracking-[0.08em]">
                            {formatCode(prescription.verificationCode)}
                          </code>
                        </TableCell>
                        <TableCell className="text-[12.5px]">
                          {prescription.patient?.fullName ?? (
                            <span className="text-muted-foreground">{t('doctor.awaitingClaim')}</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden text-[12px] text-muted-foreground sm:table-cell">
                          {prescription.issuedAt ? formatDate(prescription.issuedAt, locale) : '—'}
                        </TableCell>
                        <TableCell className="numeric hidden text-[12px] md:table-cell">{prescription.items.length}</TableCell>
                        <TableCell>
                          <StatusBadge kind="PRESCRIPTION" status={prescription.status} />
                        </TableCell>
                        <TableCell className="text-end">
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/doctor/prescriptions/${prescription.id}`}>
                              {t('actions.view')}
                              <ArrowRight className="rtl:rotate-180" aria-hidden />
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>

          <p className="border-s-2 border-s-border ps-3 text-[11.5px] leading-relaxed text-muted-foreground">
            {t('doctor.verifyNote')}
          </p>
        </>
      )}
    </div>
  );
}
