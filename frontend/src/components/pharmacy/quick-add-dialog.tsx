'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api/base';
import type { Medicine } from '@/lib/api/types';
import { useMedicines } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatPackSize } from '@/lib/format/pack';
import { cn } from '@/lib/utils';

export interface QuickAddLine {
  medicineId: string;
  quantity: number;
  price: number;
}

interface StagedLine {
  medicine: Medicine;
  quantity: string;
  price: string;
}

/**
 * Fast stock entry for a pharmacy counter.
 *
 * The pharmacist types a few letters, taps a suggestion, and the medicine lands
 * in a staging list where quantity and price are set once for everything. Group
 * chips (tablets, syrups, drops...) narrow the same list, so a whole shelf can be
 * added without leaving the dialog. Everything is written through the same
 * single-item endpoint the inventory table uses, one line at a time, so a line
 * that fails is reported on its own instead of losing the batch.
 */
export function QuickAddDialog({
  open,
  onOpenChange,
  onCreate,
  onFinished,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (line: QuickAddLine) => Promise<unknown>;
  onFinished?: () => void;
}) {
  const { t, locale } = useI18n();
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [form, setForm] = useState('');
  const [otcOnly, setOtcOnly] = useState(false);
  const [staged, setStaged] = useState<StagedLine[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(term.trim()), 250);
    return () => clearTimeout(timer);
  }, [term]);

  useEffect(() => {
    if (!open) {
      setTerm('');
      setDebounced('');
      setStaged([]);
      setForm('');
      setOtcOnly(false);
    }
  }, [open]);

  const params = useMemo(
    () => ({
      q: debounced || undefined,
      dosageForm: form || undefined,
      requiresPrescription: otcOnly ? false : undefined,
      page: 1,
      limit: 8,
    }),
    [debounced, form, otcOnly],
  );
  const search = useMedicines(params);

  const groups = [
    { value: '', label: t('portal.groupAll') },
    { value: 'TABLET', label: t('form.TABLET') },
    { value: 'CAPSULE', label: t('form.CAPSULE') },
    { value: 'SYRUP', label: t('form.SYRUP') },
    { value: 'INJECTION', label: t('form.INJECTION') },
    { value: 'CREAM', label: t('form.CREAM') },
    { value: 'DROPS', label: t('form.DROPS') },
  ];

  const stage = (medicine: Medicine) => {
    setStaged((previous) => {
      if (previous.some((line) => line.medicine.id === medicine.id)) return previous;
      return [...previous, { medicine, quantity: '10', price: '' }];
    });
  };

  const unstage = (medicineId: string) => {
    setStaged((previous) => previous.filter((line) => line.medicine.id !== medicineId));
  };

  const update = (medicineId: string, field: 'quantity' | 'price', value: string) => {
    setStaged((previous) =>
      previous.map((line) => (line.medicine.id === medicineId ? { ...line, [field]: value } : line)),
    );
  };

  const incomplete = staged.filter((line) => !(Number(line.price) > 0) || !(Number(line.quantity) >= 0));
  const canSave = staged.length > 0 && incomplete.length === 0 && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    let added = 0;
    const failures: string[] = [];
    const failedIds = new Set<string>();
    for (const line of staged) {
      try {
        await onCreate({
          medicineId: line.medicine.id,
          quantity: Number(line.quantity) || 0,
          price: Number(line.price) || 0,
        });
        added += 1;
      } catch (error) {
        const message = error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown');
        failures.push(`${line.medicine.brandName}: ${message}`);
        failedIds.add(line.medicine.id);
      }
    }
    setSaving(false);
    if (added > 0) {
      toast.success(t('portal.quickAdded', { count: added }));
      onFinished?.();
    }
    if (failures.length > 0) {
      toast.error(t('portal.quickFailed', { count: failures.length, message: failures[0] ?? '' }));
    }
    if (added > 0 && failures.length === 0) {
      setStaged([]);
      setTerm('');
      onOpenChange(false);
    } else {
      setStaged((previous) => previous.filter((line) => failedIds.has(line.medicine.id)));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('portal.quickAdd')}</DialogTitle>
          <DialogDescription>{t('portal.quickAddHint')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-4 text-muted-foreground" aria-hidden />
            <Input
              autoFocus
              type="search"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder={t('portal.quickSearchPlaceholder')}
              aria-label={t('portal.quickSearchPlaceholder')}
              className="h-11 rounded-pill ps-10"
            />
          </div>

          <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
            {groups.map((group) => (
              <button
                key={group.value || 'all'}
                type="button"
                aria-pressed={form === group.value}
                onClick={() => setForm(group.value)}
                className={cn(
                  'shrink-0 rounded-pill border px-3 py-1.5 text-[12px] transition-colors',
                  form === group.value
                    ? 'border-primary bg-primary-soft font-medium text-primary'
                    : 'border-border text-muted-foreground hover:border-foreground/25 hover:text-foreground',
                )}
              >
                {group.label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={otcOnly}
              onClick={() => setOtcOnly((value) => !value)}
              className={cn(
                'shrink-0 rounded-pill border px-3 py-1.5 text-[12px] transition-colors',
                otcOnly
                  ? 'border-primary bg-primary-soft font-medium text-primary'
                  : 'border-border text-muted-foreground hover:border-foreground/25 hover:text-foreground',
              )}
            >
              {t('portal.groupOtc')}
            </button>
          </div>

          <div className="max-h-56 overflow-y-auto rounded-lg border border-border">
            {search.isLoading && (
              <div className="space-y-2 p-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-9 w-full" />
                ))}
              </div>
            )}

            {search.data && search.data.data.length === 0 && (
              <p className="p-4 text-center text-[12.5px] text-muted-foreground">{t('portal.quickNoResults')}</p>
            )}

            {search.data && search.data.data.length > 0 && (
              <ul className="divide-y divide-border">
                {search.data.data.map((medicine) => {
                  const already = staged.some((line) => line.medicine.id === medicine.id);
                  return (
                    <li key={medicine.id}>
                      <button
                        type="button"
                        onClick={() => (already ? unstage(medicine.id) : stage(medicine))}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-start transition-colors hover:bg-accent"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium" dir="auto">
                            {medicine.brandName}
                            <span className="ms-1.5 font-normal text-muted-foreground">{medicine.strength}</span>
                          </span>
                          <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground" dir="auto">
                            {medicine.genericName} · {formatPackSize(medicine.packSize, locale)}
                          </span>
                        </span>
                        {medicine.requiresPrescription && <Badge variant="warning">{t('medicines.requiresRx')}</Badge>}
                        <span
                          className={cn(
                            'flex size-7 shrink-0 items-center justify-center rounded-pill border',
                            already ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground',
                          )}
                          aria-hidden
                        >
                          {already ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div>
            <p className="micro-label">{t('portal.quickStaged', { count: staged.length })}</p>
            {staged.length === 0 ? (
              <p className="mt-2 rounded-lg border border-dashed border-border px-4 py-5 text-center text-[12px] text-muted-foreground">
                {t('portal.quickEmpty')}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                {staged.map((line) => (
                  <li key={line.medicine.id} className="flex items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium" dir="auto">
                        {line.medicine.brandName} {line.medicine.strength}
                      </span>
                    </span>
                    <Input
                      type="number"
                      min={0}
                      dir="ltr"
                      value={line.quantity}
                      onChange={(event) => update(line.medicine.id, 'quantity', event.target.value)}
                      aria-label={`${t('portal.quantity')} ${line.medicine.brandName}`}
                      className="h-8 w-16 text-[12.5px]"
                    />
                    <Input
                      type="number"
                      min={0}
                      step="0.25"
                      dir="ltr"
                      value={line.price}
                      onChange={(event) => update(line.medicine.id, 'price', event.target.value)}
                      placeholder={t('portal.priceShort')}
                      aria-label={`${t('portal.price')} ${line.medicine.brandName}`}
                      className="h-8 w-20 text-[12.5px]"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('actions.remove')}
                      onClick={() => unstage(line.medicine.id)}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {staged.length > 0 && incomplete.length > 0 && (
              <p className="mt-2 text-[11.5px] text-warning">{t('portal.quickPriceRequired')}</p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={() => void save()} loading={saving} disabled={!canSave}>
            {saving ? t('actions.saving') : t('portal.quickAddAll', { count: staged.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
