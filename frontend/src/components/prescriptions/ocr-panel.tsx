'use client';

import { Camera, Check, FileWarning, Info, Loader2, ScanLine, ShieldAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/base';
import type { PrescriptionOcrResult } from '@/lib/api/types';
import { confidenceBand, confidencePercent, isRejected, problemKeys } from '@/lib/prescriptions/ocr';
import { usePrescriptionActions, usePrescriptionOcr } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDateTime } from '@/lib/format/date';
import { cn } from '@/lib/utils';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'application/pdf'];

/**
 * The photo path onto a prescription.
 *
 * Three rules are visible in the markup: nothing is added until the patient
 * accepts a suggestion one at a time; a rejected image explains itself in plain
 * Arabic and leaves the photo on screen for manual entry; and nothing here ever
 * calls the document authentic or verified. That word belongs to the signed
 * electronic prescription and its verification code.
 */
export function OcrPanel({ prescriptionId }: { prescriptionId: string }) {
  const { t, locale } = useI18n();
  const input = useRef<HTMLInputElement | null>(null);
  const ocr = usePrescriptionOcr(prescriptionId);
  const actions = usePrescriptionActions(prescriptionId);
  const [result, setResult] = useState<PrescriptionOcrResult | null>(null);
  const [preview, setPreview] = useState<{ url: string; name: string; isImage: boolean } | null>(null);
  const [accepted, setAccepted] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    setError(null);
    if (!ALLOWED.includes(file.type)) {
      setError(t('errors.fileType'));
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(t('errors.fileSize'));
      return;
    }
    setPreview({ url: URL.createObjectURL(file), name: file.name, isImage: file.type.startsWith('image/') });
    setAccepted([]);
    try {
      const response = await ocr.mutateAsync(file);
      setResult(response);
    } catch (err) {
      setResult(null);
      if (err instanceof ApiError && err.status === 413) setError(t('errors.fileSize'));
      else if (err instanceof ApiError && err.status === 503) setError(t('ocr.busy'));
      else setError(err instanceof ApiError ? err.messages.join(' · ') : t('errors.unknown'));
    }
  };

  const accept = async (suggestion: PrescriptionOcrResult['suggestions'][number]) => {
    if (!suggestion.medicine) return;
    try {
      await actions.addItem.mutateAsync({
        rawName: `${suggestion.medicine.brandName} ${suggestion.medicine.strength}`.trim(),
        medicineId: suggestion.medicine.id,
        strength: suggestion.medicine.strength,
        quantity: quantities[suggestion.catalogueId] ?? 1,
      });
      setAccepted((current) => [...current, suggestion.catalogueId]);
      toast.success(t('ocr.accepted'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.messages.join(' · ') : t('errors.unknown'));
    }
  };

  const rejected = result ? isRejected(result.usable, result.problems) : false;
  const problems = result ? problemKeys(result.problems) : [];

  return (
    <section aria-labelledby="ocr-heading" className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="ocr-heading" className="flex items-center gap-2 text-[13px] font-semibold">
            <ScanLine className="size-4 text-primary" aria-hidden />
            {t('ocr.title')}
          </h2>
          <p className="mt-1.5 max-w-[62ch] text-[12px] leading-relaxed text-muted-foreground">{t('ocr.hint')}</p>
        </div>
        <Button variant="outline" size="sm" loading={ocr.isPending} onClick={() => input.current?.click()}>
          {ocr.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Camera />}
          {ocr.isPending ? t('ocr.uploading') : t('ocr.action')}
        </Button>
        <input
          ref={input}
          type="file"
          data-ocr-input="true"
          accept="image/jpeg,image/png,application/pdf"
          /* On a phone this opens the camera app directly instead of the gallery,
             which is the whole point of the button: photograph the paper. */
          capture="environment"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
            event.target.value = '';
          }}
        />
      </div>

      {error && (
        <p className="mt-3 rounded-md border border-destructive/30 bg-destructive-soft p-3 text-[12.5px] text-destructive" role="alert">
          {error}
        </p>
      )}

      {(preview || result) && (
        <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
          {preview && (
            <figure className="min-w-0">
              <div className="overflow-hidden rounded-md border border-border bg-muted">
                {preview.isImage ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={preview.url} alt={preview.name} className="max-h-64 w-full object-contain" />
                ) : (
                  <p className="px-3 py-8 text-center text-[12px] text-muted-foreground" dir="ltr">
                    {preview.name}
                  </p>
                )}
              </div>
              <figcaption className="mt-1.5 text-[11px] text-muted-foreground">{t('ocr.photoKept')}</figcaption>
            </figure>
          )}

          <div className="min-w-0 space-y-3">
            {result?.duplicate.seenBefore && (
              <div className="rounded-md border border-info/30 bg-info-soft p-3">
                <p className="flex items-center gap-1.5 text-[12.5px] font-medium">
                  <Info className="size-3.5 text-info" aria-hidden />
                  {t('ocr.duplicateTitle')}
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-foreground/75">
                  {t('ocr.duplicateBody')}
                  {result.duplicate.firstSeenAt ? ` · ${formatDateTime(result.duplicate.firstSeenAt, locale)}` : ''}
                </p>
              </div>
            )}

            {rejected && (
              <div className="rounded-md border border-destructive/30 bg-destructive-soft p-3.5">
                <p className="flex items-center gap-1.5 text-[13px] font-semibold">
                  <FileWarning className="size-4 text-destructive" aria-hidden />
                  {t('ocr.rejectedTitle')}
                </p>
                <ul className="mt-2 space-y-1 text-[12.5px] leading-relaxed">
                  {problems.map((key) => (
                    <li key={key} className="flex items-start gap-1.5">
                      <span aria-hidden className="mt-1.5 size-1 shrink-0 rounded-pill bg-destructive" />
                      {t(key)}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11.5px] leading-relaxed text-foreground/75">{t('ocr.rejectedBody')}</p>
                <Button asChild variant="outline" size="sm" className="mt-2.5">
                  <a href="#items-heading">{t('ocr.manual')}</a>
                </Button>
              </div>
            )}

            {result && !rejected && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className="micro-label">{t('ocr.suggestions')}</p>
                  <span className="numeric text-[11px] text-muted-foreground">{result.suggestionCount}</span>
                </div>

                {result.suggestions.length === 0 && (
                  <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-[12.5px] text-muted-foreground">
                    {t('ocr.none')}
                  </p>
                )}

                <ul className="divide-y divide-border">
                  {result.suggestions.map((suggestion) => {
                    const band = confidenceBand(suggestion.confidence);
                    const done = accepted.includes(suggestion.catalogueId);
                    return (
                      <li key={suggestion.catalogueId} className="flex flex-wrap items-center gap-3 py-2.5">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium">
                            {suggestion.medicine
                              ? `${suggestion.medicine.brandName} ${suggestion.medicine.strength}`
                              : suggestion.text}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span className="numeric" dir="ltr">
                              {suggestion.text}
                            </span>
                            {suggestion.medicine?.requiresPrescription && <Badge variant="warning">{t('ocr.needsRx')}</Badge>}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'numeric shrink-0 rounded-pill px-2 py-0.5 text-[11px] font-medium',
                            band === 'high'
                              ? 'bg-success-soft text-success'
                              : band === 'medium'
                                ? 'bg-warning-soft text-warning'
                                : 'bg-muted text-muted-foreground',
                          )}
                          title={t('ocr.confidence')}
                        >
                          {confidencePercent(suggestion.confidence)}%
                        </span>
                        <Input
                          type="number"
                          min={1}
                          max={99}
                          dir="ltr"
                          aria-label={t('basket.quantity')}
                          className="numeric h-8 w-16"
                          value={quantities[suggestion.catalogueId] ?? 1}
                          disabled={done}
                          onChange={(event) =>
                            setQuantities((current) => ({
                              ...current,
                              [suggestion.catalogueId]: Math.max(1, Math.min(99, Number(event.target.value) || 1)),
                            }))
                          }
                        />
                        <Button
                          size="sm"
                          variant={done ? 'ghost' : 'outline'}
                          disabled={done || !suggestion.medicine}
                          loading={actions.addItem.isPending && !done}
                          onClick={() => void accept(suggestion)}
                        >
                          {done ? <Check /> : null}
                          {done ? t('ocr.added') : t('ocr.accept')}
                        </Button>
                      </li>
                    );
                  })}
                </ul>

                <p className="text-[11px] leading-relaxed text-muted-foreground">{t('ocr.acceptHint')}</p>
                {result.manualEntryRecommended && <p className="text-[11.5px] text-warning">{t('ocr.manualRecommended')}</p>}
              </>
            )}

            <p className="flex items-start gap-1.5 border-t border-border pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
              <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {t('ocr.authenticity')}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
