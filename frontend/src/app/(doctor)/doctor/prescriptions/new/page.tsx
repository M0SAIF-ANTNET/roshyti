'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ErrorState, Labeled } from '@/components/common/states';
import { DateField } from '@/components/common/date-field';
import { CodeBlock, DoctorStateNotice } from '@/components/doctor/doctor-state-notice';
import { MedicinePicker } from '@/components/prescriptions/medicine-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api/base';
import type { Medicine } from '@/lib/api/types';
import { useDoctorProfile, useIssuePrescription } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';

type Target = 'phone' | 'email' | 'code';

interface Row {
  key: number;
  medicine: Medicine | null;
  quantity: number;
  dosage: string;
  instructions: string;
}

let nextKey = 2;

function today(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export default function NewDoctorPrescriptionPage() {
  const { t } = useI18n();
  const router = useRouter();
  const profile = useDoctorProfile();
  const issue = useIssuePrescription();

  const [rows, setRows] = useState<Row[]>([{ key: 1, medicine: null, quantity: 1, dosage: '', instructions: '' }]);
  const [target, setTarget] = useState<Target>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [issuedAt, setIssuedAt] = useState(today());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<{
    id: string;
    code: string;
    claimCode: string | null;
    claimExpiresAt: string | null;
    note: string;
  } | null>(null);

  if (profile.isLoading) return <Skeleton className="h-64 w-full" />;
  if (profile.isError) return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />;
  if (!profile.data) return null;

  if (!profile.data.canIssuePrescriptions) {
    return (
      <div className="space-y-4">
        <h1 className="text-[1.25rem] font-semibold tracking-tight">{t('doctor.createTitle')}</h1>
        <DoctorStateNotice profile={profile.data} />
      </div>
    );
  }

  const update = (key: number, patch: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const submit = async () => {
    setError(null);
    const items = rows.filter((row) => row.medicine);
    if (items.length === 0) {
      setError(t('doctor.createNoItems'));
      return;
    }
    if (target === 'phone' && phone.trim().length < 10) {
      setError(t('errors.invalidPhone'));
      return;
    }
    if (target === 'email' && !email.includes('@')) {
      setError(t('errors.invalidEmail'));
      return;
    }
    try {
      const result = await issue.mutateAsync({
        ...(target === 'phone' ? { patientPhone: phone.trim() } : {}),
        ...(target === 'email' ? { patientEmail: email.trim() } : {}),
        ...(target === 'code' ? { issueClaimCode: true } : {}),
        issuedAt,
        notes: notes.trim() || undefined,
        items: items.map((row) => ({
          medicineId: row.medicine!.id,
          quantity: Number(row.quantity) || 1,
          dosage: row.dosage.trim() || undefined,
          instructions: row.instructions.trim() || undefined,
        })),
      });
      toast.success(t('doctor.createSuccess'));
      setIssued({
        id: result.prescription.id,
        code: result.verification.code,
        claimCode: result.claimCode?.code ?? null,
        claimExpiresAt: result.claimCode?.expiresAt ?? null,
        note: result.claimCode?.note ?? result.verification.note,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.messages.join(' · ') : t('errors.unknown'));
    }
  };

  if (issued) {
    return (
      <div className="space-y-5">
        <header className="border-b border-border pb-3">
          <p className="micro-label">{t('doctor.createTitle')}</p>
          <h1 className="mt-1 text-[1.25rem] font-semibold tracking-tight">{t('doctor.createSuccess')}</h1>
        </header>

        <section className="border border-border bg-paper-raised p-4">
          <CodeBlock code={issued.code} label={t('rx.verificationCode')} size="lg" />
          <p className="mt-3 max-w-[62ch] text-[12px] leading-relaxed text-muted-foreground">{t('doctor.verifyNote')}</p>
        </section>

        {issued.claimCode && (
          <section className="border border-border bg-paper-raised p-4">
            <CodeBlock code={issued.claimCode} label={t('doctor.claimCode')} />
            <p className="mt-3 max-w-[62ch] text-[12px] leading-relaxed text-muted-foreground">{issued.note}</p>
            <p className="mt-1 text-[11.5px] text-muted-foreground">{t('doctor.createDraftHint')}</p>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => router.push(`/doctor/prescriptions/${issued.id}`)}>
            {t('actions.view')}
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/doctor/prescriptions/new">{t('doctor.newPrescription')}</Link>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/doctor">{t('doctor.backToList')}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="border-b border-border pb-3">
        <p className="micro-label">{t('doctor.newPrescription')}</p>
        <h1 className="mt-1 text-[1.25rem] font-semibold tracking-tight">{t('doctor.createTitle')}</h1>
        <p className="mt-1 text-[12px] text-muted-foreground">{t('doctor.createSubtitle')}</p>
      </header>

      <section aria-labelledby="items-heading">
        <div className="flex items-end justify-between gap-3 border-b border-border pb-2">
          <h2 id="items-heading" className="text-[13px] font-semibold">
            {t('doctor.createItems')}
          </h2>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setRows((current) => [...current, { key: nextKey++, medicine: null, quantity: 1, dosage: '', instructions: '' }]);
            }}
          >
            <Plus />
            {t('doctor.createAddItem')}
          </Button>
        </div>

        <ul className="divide-y divide-border">
          {rows.map((row, index) => (
            <li key={row.key} className="py-4">
              <div className="grid gap-3 md:grid-cols-[minmax(0,1.6fr)_5rem_minmax(0,1fr)_minmax(0,1.2fr)_auto]">
                <Labeled label={`${t('doctor.items')} ${index + 1}`}>
                  <MedicinePicker
                    value={row.medicine?.id ?? ''}
                    selectedName={row.medicine ? `${row.medicine.brandName} ${row.medicine.strength}` : null}
                    onSelect={(medicine) => update(row.key, { medicine })}
                    onClear={() => update(row.key, { medicine: null })}
                  />
                </Labeled>
                <Labeled label={t('doctor.createQuantity')}>
                  <Input
                    type="number"
                    min={1}
                    max={99}
                    dir="ltr"
                    className="numeric"
                    value={row.quantity}
                    onChange={(event) => update(row.key, { quantity: Number(event.target.value) })}
                  />
                </Labeled>
                <Labeled label={t('doctor.createDosage')}>
                  <Input
                    placeholder={t('doctor.createDosagePlaceholder')}
                    value={row.dosage}
                    onChange={(event) => update(row.key, { dosage: event.target.value })}
                  />
                </Labeled>
                <Labeled label={t('doctor.createInstructions')}>
                  <Input
                    placeholder={t('doctor.createInstructionsPlaceholder')}
                    value={row.instructions}
                    onChange={(event) => update(row.key, { instructions: event.target.value })}
                  />
                </Labeled>
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t('prescriptions.removeItem')}
                    onClick={() => setRows((current) => (current.length === 1 ? current : current.filter((entry) => entry.key !== row.key)))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="patient-heading">
        <h2 id="patient-heading" className="border-b border-border pb-2 text-[13px] font-semibold">
          {t('doctor.createPatient')}
        </h2>
        <p className="mt-2 max-w-[70ch] text-[12px] leading-relaxed text-muted-foreground">{t('doctor.createPatientHint')}</p>

        <RadioGroup value={target} onValueChange={(value) => setTarget(value as Target)} className="mt-3 grid gap-2 sm:grid-cols-3">
          {(
            [
              { value: 'phone' as const, label: 'doctor.createByPhone' },
              { value: 'email' as const, label: 'doctor.createByEmail' },
              { value: 'code' as const, label: 'doctor.createByCode' },
            ] satisfies { value: Target; label: 'doctor.createByPhone' | 'doctor.createByEmail' | 'doctor.createByCode' }[]
          ).map((option) => (
            <label
              key={option.value}
              htmlFor={`target-${option.value}`}
              className="flex cursor-pointer items-center gap-2 border border-border bg-paper-raised px-3 py-2 text-[12.5px] has-[:checked]:border-primary has-[:checked]:bg-primary-soft/40"
            >
              <RadioGroupItem value={option.value} id={`target-${option.value}`} />
              {t(option.label)}
            </label>
          ))}
        </RadioGroup>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {target === 'phone' && (
            <Labeled label={t('doctor.createPhone')} htmlFor="patientPhone">
              <Input id="patientPhone" dir="ltr" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
            </Labeled>
          )}
          {target === 'email' && (
            <Labeled label={t('doctor.createEmail')} htmlFor="patientEmail">
              <Input id="patientEmail" dir="ltr" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
            </Labeled>
          )}
          {target === 'code' && (
            <p className="text-[12px] leading-relaxed text-muted-foreground sm:col-span-2">{t('doctor.createCodeHint')}</p>
          )}
          <Labeled label={t('doctor.issuedAt')} htmlFor="issuedAt">
            <DateField id="issuedAt" value={issuedAt} onChange={setIssuedAt} />
          </Labeled>
          <div className="sm:col-span-2">
            <Labeled label={t('doctor.createNotes')} htmlFor="notes">
              <Textarea id="notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={600} />
            </Labeled>
          </div>
        </div>
      </section>

      {error && (
        <p className="border-s-2 border-s-destructive bg-destructive-soft px-3 py-2 text-[12.5px] text-destructive" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Button size="sm" loading={issue.isPending} onClick={() => void submit()}>
          {t('doctor.createSubmit')}
        </Button>
        <Button asChild size="sm" variant="ghost">
          <Link href="/doctor">{t('actions.cancel')}</Link>
        </Button>
      </div>
    </div>
  );
}
