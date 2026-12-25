'use client';

import { Camera, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FieldError, Labeled, PageHeader } from '@/components/common/states';
import { DateField } from '@/components/common/date-field';
import { MedicinePicker } from '@/components/prescriptions/medicine-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api/base';
import type { Medicine } from '@/lib/api/types';
import { useCreatePrescription } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';

interface ItemRow {
  rawName: string;
  medicineId?: string;
  strength?: string;
  quantity: number;
  notes?: string;
  displayName?: string;
}

interface FormValues {
  doctorName?: string;
  issuedAt?: string;
  notes?: string;
  items: ItemRow[];
}

export default function NewPrescriptionPage() {
  const { t } = useI18n();
  const router = useRouter();
  const create = useCreatePrescription();
  const [serverError, setServerError] = useState<string | null>(null);
  const [startingPhoto, setStartingPhoto] = useState(false);
  const form = useForm<FormValues>({
    defaultValues: { doctorName: '', issuedAt: '', notes: '', items: [{ rawName: '', quantity: 1 }] },
  });
  const items = useFieldArray({ control: form.control, name: 'items' });
  const watched = form.watch('items');
  const matched = watched.filter((item) => Boolean(item.medicineId)).length;

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    const cleaned = values.items.filter((item) => item.rawName.trim().length >= 2);
    if (cleaned.length === 0) {
      setServerError(t('prescriptions.noItems'));
      return;
    }
    try {
      const prescription = await create.mutateAsync({
        doctorName: values.doctorName?.trim() || undefined,
        issuedAt: values.issuedAt || undefined,
        notes: values.notes?.trim() || undefined,
        items: cleaned.map((item) => ({
          rawName: item.rawName.trim(),
          medicineId: item.medicineId,
          strength: item.strength?.trim() || undefined,
          quantity: Number(item.quantity) || 1,
          notes: item.notes?.trim() || undefined,
        })),
      });
      toast.success(t('prescriptions.created'));
      router.push(`/prescriptions/${prescription.id}`);
    } catch (error) {
      setServerError(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  });

  /**
   * Photo-first entry: a draft prescription is the container the photo and its
   * suggestions live in, so opening the camera means creating one first and
   * landing on it. The camera itself is one tap away there, with a real user
   * gesture, which is what browsers require before they open a file input.
   */
  const startFromPhoto = async () => {
    setServerError(null);
    setStartingPhoto(true);
    try {
      const prescription = await create.mutateAsync({ items: [] });
      router.push(`/prescriptions/${prescription.id}`);
    } catch (error) {
      setServerError(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    } finally {
      setStartingPhoto(false);
    }
  };

  const onPick = (index: number, medicine: Medicine) => {
    form.setValue(`items.${index}.medicineId`, medicine.id);
    form.setValue(`items.${index}.displayName`, `${medicine.brandName} ${medicine.strength}`);
    if (!form.getValues(`items.${index}.rawName`)) {
      form.setValue(`items.${index}.rawName`, `${medicine.brandName} ${medicine.strength}`);
    }
    form.setValue(`items.${index}.strength`, medicine.strength);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('nav.prescriptions')}
        title={t('prescriptions.new')}
        subtitle={t('prescriptions.ocrNote')}
      />

      <section
        aria-labelledby="photo-heading"
        className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 sm:flex-row sm:items-center"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-pill bg-primary-soft text-primary">
          <Camera className="size-[18px]" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="photo-heading" className="text-[13.5px] font-medium">
            {t('prescriptions.photoFirstTitle')}
          </h2>
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{t('prescriptions.photoFirstBody')}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="w-full sm:w-auto"
          loading={startingPhoto}
          onClick={() => void startFromPhoto()}
        >
          <Camera />
          {t('ocr.action')}
        </Button>
      </section>

      <form onSubmit={onSubmit} noValidate>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
          <div className="space-y-10">
            <section aria-labelledby="details-heading">
              <h2 id="details-heading" className="title-3 border-b border-border pb-3">
                {t('prescriptions.details')}
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Labeled label={t('prescriptions.doctor')} htmlFor="doctorName">
                  <Input id="doctorName" {...form.register('doctorName')} />
                </Labeled>
                <Labeled label={t('prescriptions.issuedAt')} htmlFor="issuedAt">
                  <DateField id="issuedAt" value={form.watch('issuedAt')} onChange={(iso) => form.setValue('issuedAt', iso, { shouldDirty: true })} />
                </Labeled>
              </div>
              <div className="mt-4">
                <Labeled label={t('prescriptions.notes')} htmlFor="notes">
                  <Textarea id="notes" rows={2} {...form.register('notes')} />
                </Labeled>
              </div>
            </section>

            <section aria-labelledby="items-heading">
              <div className="flex items-end justify-between gap-4 border-b border-border pb-3">
                <h2 id="items-heading" className="title-3">
                  {t('prescriptions.items')}
                </h2>
                <Button type="button" variant="outline" size="sm" onClick={() => items.append({ rawName: '', quantity: 1 })}>
                  <Plus />
                  {t('prescriptions.addItem')}
                </Button>
              </div>

              <ul className="divide-y divide-border">
                {items.fields.map((field, index) => {
                  const medicineId = form.watch(`items.${index}.medicineId`);
                  const displayName = form.watch(`items.${index}.displayName`);
                  return (
                    <li key={field.id} className="py-5">
                      <div className="grid gap-4 sm:grid-cols-[1.7fr_0.5fr_auto]">
                        <Labeled label={`${t('prescriptions.itemName')} ${index + 1}`} htmlFor={`item-${index}`}>
                          <Input
                            id={`item-${index}`}
                            placeholder={t('prescriptions.itemNamePlaceholder')}
                            {...form.register(`items.${index}.rawName`)}
                          />
                          <FieldError message={form.formState.errors.items?.[index]?.rawName ? t('errors.required') : undefined} />
                        </Labeled>
                        <Labeled label={t('prescriptions.quantity')} htmlFor={`qty-${index}`}>
                          <Input
                            id={`qty-${index}`}
                            type="number"
                            min={1}
                            max={99}
                            dir="ltr"
                            className="numeric"
                            {...form.register(`items.${index}.quantity`, { valueAsNumber: true })}
                          />
                        </Labeled>
                        <div className="flex items-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t('prescriptions.removeItem')}
                            onClick={() => (items.fields.length === 1 ? items.update(0, { rawName: '', quantity: 1 }) : items.remove(index))}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </div>

                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <p className="text-[13px] font-medium text-foreground">{t('prescriptions.match')}</p>
                          <MedicinePicker
                            value={medicineId ?? ''}
                            selectedName={displayName}
                            onSelect={(medicine) => onPick(index, medicine)}
                            onClear={() => {
                              form.setValue(`items.${index}.medicineId`, undefined);
                              form.setValue(`items.${index}.displayName`, undefined);
                            }}
                          />
                        </div>
                        <Labeled label={`${t('prescriptions.notes')} (${t('states.optional')})`} htmlFor={`note-${index}`}>
                          <Input id={`note-${index}`} {...form.register(`items.${index}.notes`)} />
                        </Labeled>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <p className="mt-4 text-[11.5px] leading-relaxed text-muted-foreground">{t('prescriptions.unmatchedWarning')}</p>
            </section>
          </div>

          <aside className="h-fit lg:sticky lg:top-[84px]">
            <div className="rounded-lg border border-border bg-card p-5">
              <h2 className="title-3">{t('checkout.summary')}</h2>
              <dl className="mt-4 space-y-2 border-t border-border pt-4 text-[12.5px]">
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">{t('units.items')}</dt>
                  <dd className="numeric">{watched.length}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">{t('prescriptions.match')}</dt>
                  <dd className="numeric">{matched}</dd>
                </div>
              </dl>

              {serverError && (
                <p className="mt-4 rounded-md border border-destructive/30 bg-destructive-soft p-3 text-[12.5px] leading-relaxed text-destructive" role="alert">
                  {serverError}
                </p>
              )}

              <Button type="submit" className="mt-5 w-full" size="lg" loading={create.isPending}>
                {t('prescriptions.create')}
              </Button>
              <Button type="button" variant="ghost" className="mt-2 w-full" onClick={() => router.push('/prescriptions')}>
                {t('actions.cancel')}
              </Button>
            </div>
          </aside>
        </div>
      </form>
    </div>
  );
}
