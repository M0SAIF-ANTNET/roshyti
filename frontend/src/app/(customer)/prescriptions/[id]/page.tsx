'use client';

import { useParams, useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Download, FileText, Sparkles, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ErrorState, Labeled, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { ElectronicPrescriptionPanel } from '@/components/prescriptions/electronic-prescription-panel';
import { OcrPanel } from '@/components/prescriptions/ocr-panel';
import { StatusBadge } from '@/components/common/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, resolveApiBase } from '@/lib/api/base';
import { getAccessToken } from '@/lib/auth/token-store';
import { useAddresses, useCreateOptimization, usePrescription, usePrescriptionActions } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format/date';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'application/pdf'];

export default function PrescriptionDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { t, locale } = useI18n();
  const router = useRouter();
  const query = usePrescription(id);
  const actions = usePrescriptionActions(id);
  const addresses = useAddresses();
  const createOptimization = useCreateOptimization();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [fulfillment, setFulfillment] = useState<'DELIVERY' | 'PICKUP'>('DELIVERY');
  const [addressId, setAddressId] = useState<string>('');
  const [priority, setPriority] = useState('LOWEST_COST');
  const [dialogOpen, setDialogOpen] = useState(false);

  if (query.isLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-1/3" />
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_19rem]">
          <Skeleton className="h-64" />
          <Skeleton className="h-40" />
        </div>
      </div>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return null;

  const prescription = query.data;
  const editable = prescription.status === 'DRAFT';
  const canOptimize = prescription.status === 'CONFIRMED' || prescription.status === 'OPTIMIZED';
  const matched = prescription.items.filter((item) => Boolean(item.medicineId)).length;

  const onUpload = async (file: File) => {
    if (!ALLOWED.includes(file.type)) {
      toast.error(t('errors.fileType'));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error(t('errors.fileSize'));
      return;
    }
    try {
      await actions.upload.mutateAsync(file);
      toast.success(t('prescriptions.uploadTitle'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  };

  const downloadFile = async (fileId: string, name: string) => {
    const token = await getAccessToken();
    const response = await fetch(`${resolveApiBase()}/prescriptions/${id}/files/${fileId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      toast.error(t('errors.notFound'));
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const requestPlans = async () => {
    setPlanError(null);
    try {
      const result = await createOptimization.mutateAsync({
        prescriptionId: id,
        addressId: addressId || undefined,
        fulfillmentMethod: fulfillment,
        priority,
      });
      setDialogOpen(false);
      if (result.status === 'INFEASIBLE') {
        toast.warning(result.reason ?? t('optimization.infeasibleTitle'));
      }
      router.push(`/optimization/${result.requestId}`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 503) setPlanError(t('optimization.solverDown'));
      else setPlanError(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('nav.prescriptions')}
        title={prescription.doctorName || t('prescriptions.details')}
        subtitle={`${formatDate(prescription.createdAt, locale)} · ${prescription.items.length} ${t('units.items')}`}
        actions={<StatusBadge kind="PRESCRIPTION" status={prescription.status} />}
      />

      <ElectronicPrescriptionPanel prescription={prescription} />

      {/* A draft with no items is the photo-first case: the camera leads, and the
          manual list sits underneath it. */}
      {prescription.items.length === 0 &&
        prescription.status !== 'CANCELLED' &&
        prescription.status !== 'FULFILLED' && <OcrPanel prescriptionId={prescription.id} />}

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
        <div className="space-y-10">
          <section aria-labelledby="items-heading">
            <div className="flex items-end justify-between gap-4 border-b border-border pb-3">
              <h2 id="items-heading" className="title-3">
                {t('prescriptions.items')}
              </h2>
              <p className="text-[11.5px] text-muted-foreground">
                <span className="numeric">{matched}</span> {t('prescriptions.matchedFrom')}{' '}
                <span className="numeric">{prescription.items.length}</span> {t('prescriptions.matched')}
              </p>
            </div>

            <ul className="divide-y divide-border">
              {prescription.items.map((item, index) => (
                <li key={item.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-start gap-3 py-4">
                  <span className="numeric pt-0.5 text-[11px] text-muted-foreground">{String(index + 1).padStart(2, '0')}</span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium">{item.rawName}</p>
                    <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                      {item.strength ? `${item.strength} · ` : ''}
                      <span className="numeric">{item.quantity}</span> ×
                      {item.notes ? ` · ${item.notes}` : ''}
                    </p>
                  </div>
                  {item.medicineId ? (
                    <Badge variant="success">{t('prescriptions.matched')}</Badge>
                  ) : (
                    <Badge variant="warning">{t('prescriptions.unmatched')}</Badge>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="files-heading">
            <div className="flex items-end justify-between gap-4 border-b border-border pb-3">
              <h2 id="files-heading" className="title-3">
                {t('prescriptions.files')}
              </h2>
              <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()} loading={actions.upload.isPending}>
                <Upload />
                {actions.upload.isPending ? t('prescriptions.uploading') : t('actions.upload')}
              </Button>
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void onUpload(file);
                  event.target.value = '';
                }}
              />
            </div>

            <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">{t('prescriptions.uploadHint')}</p>

            {prescription.files.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-border px-4 py-8 text-center text-[12.5px] text-muted-foreground">
                {t('states.empty')}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {prescription.files.map((file) => (
                  <li key={file.id} className="flex items-center justify-between gap-3 py-3">
                    <span className="flex min-w-0 items-center gap-2.5 text-[13px]">
                      <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="truncate">{file.originalName}</span>
                      <span className="numeric shrink-0 text-[11px] text-muted-foreground">
                        {(file.sizeBytes / 1024).toFixed(0)} KB
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <Button variant="ghost" size="icon" aria-label={t('actions.download')} onClick={() => void downloadFile(file.id, file.originalName)}>
                        <Download />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('prescriptions.deleteFile')}
                        onClick={async () => {
                          try {
                            await actions.removeFile.mutateAsync(file.id);
                          } catch (error) {
                            toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                          }
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {prescription.items.length > 0 &&
            prescription.status !== 'CANCELLED' &&
            prescription.status !== 'FULFILLED' && <OcrPanel prescriptionId={prescription.id} />}

          {prescription.optimizationRequests && prescription.optimizationRequests.length > 0 && (
            <section aria-labelledby="requests-heading">
              <h2 id="requests-heading" className="title-3 border-b border-border pb-3">
                {t('prescriptions.requests')}
              </h2>
              <ul className="divide-y divide-border">
                {prescription.optimizationRequests.map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="text-[13px]">
                      {formatDate(request.createdAt, locale)} · {t(`optimization.priority.${request.priority}` as const)}
                    </span>
                    <span className="flex items-center gap-2">
                      <StatusBadge kind="OPTIMIZATION" status={request.status} />
                      <Button asChild variant="ghost" size="sm">
                        <a href={`/optimization/${request.id}`}>{t('actions.view')}</a>
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {prescription.orders && prescription.orders.length > 0 && (
            <section aria-labelledby="orders-heading">
              <h2 id="orders-heading" className="title-3 border-b border-border pb-3">
                {t('prescriptions.orders')}
              </h2>
              <ul className="divide-y divide-border">
                {prescription.orders.map((order) => (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="text-[13px] font-medium" dir="ltr">
                      {order.orderNumber}
                    </span>
                    <span className="flex items-center gap-3">
                      <Money value={order.totalAmount} />
                      <StatusBadge kind="ORDER" status={order.status} />
                      <Button asChild variant="ghost" size="sm">
                        <a href={`/orders/${order.id}`}>{t('actions.view')}</a>
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="h-fit lg:sticky lg:top-[84px]">
          <div className="rounded-lg border border-border bg-card p-5">
            {canOptimize ? (
              <>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  {t('optimization.title')}
                </p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{t('optimization.subtitle')}</p>

                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                  <DialogTrigger asChild>
                    <Button className="mt-4 w-full" size="lg">
                      <Sparkles />
                      {t('prescriptions.requestPlans')}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{t('prescriptions.requestPlans')}</DialogTitle>
                      <DialogDescription>{t('optimization.requestHint')}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                      <Labeled label={t('optimization.fulfillment')} htmlFor="fulfillment">
                        <Select value={fulfillment} onValueChange={(value) => setFulfillment(value as 'DELIVERY' | 'PICKUP')}>
                          <SelectTrigger id="fulfillment">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="DELIVERY">{t('status.FULFILLMENT.DELIVERY')}</SelectItem>
                            <SelectItem value="PICKUP">{t('status.FULFILLMENT.PICKUP')}</SelectItem>
                          </SelectContent>
                        </Select>
                      </Labeled>

                      {fulfillment === 'DELIVERY' && (
                        <Labeled label={t('optimization.address')} htmlFor="address">
                          <Select value={addressId} onValueChange={setAddressId}>
                            <SelectTrigger id="address">
                              <SelectValue placeholder={t('checkout.addressRequired')} />
                            </SelectTrigger>
                            <SelectContent>
                              {(addresses.data ?? []).map((address) => (
                                <SelectItem key={address.id} value={address.id}>
                                  {address.label} — {address.line1}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {addresses.data && addresses.data.length === 0 && (
                            <p className="text-[12px] text-destructive">{t('checkout.needAddress')}</p>
                          )}
                        </Labeled>
                      )}

                      <Labeled label={t('optimization.priority')} htmlFor="priority">
                        <Select value={priority} onValueChange={setPriority}>
                          <SelectTrigger id="priority">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="LOWEST_COST">{t('optimization.priority.LOWEST_COST')}</SelectItem>
                            <SelectItem value="FASTEST">{t('optimization.priority.FASTEST')}</SelectItem>
                            <SelectItem value="MINIMUM_PHARMACIES">{t('optimization.priority.MINIMUM_PHARMACIES')}</SelectItem>
                            <SelectItem value="BALANCED">{t('optimization.priority.BALANCED')}</SelectItem>
                          </SelectContent>
                        </Select>
                      </Labeled>

                      {planError && (
                        <p className="rounded-md border border-destructive/30 bg-destructive-soft p-3 text-[12.5px] text-destructive" role="alert">
                          {planError}
                        </p>
                      )}
                    </div>
                    <DialogFooter>
                      <Button variant="ghost" onClick={() => setDialogOpen(false)}>
                        {t('actions.cancel')}
                      </Button>
                      <Button onClick={() => void requestPlans()} loading={createOptimization.isPending}>
                        {t('optimization.request')}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </>
            ) : editable ? (
              <>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  {t('prescriptions.confirm')}
                </p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{t('prescriptions.confirmHint')}</p>
                <ConfirmDialog
                  trigger={
                    <Button className="mt-4 w-full" size="lg">
                      {t('prescriptions.confirm')}
                    </Button>
                  }
                  title={t('prescriptions.confirm')}
                  description={t('prescriptions.confirmHint')}
                  confirmLabel={t('actions.confirm')}
                  destructive={false}
                  pending={actions.confirm.isPending}
                  onConfirm={async () => {
                    try {
                      const result = await actions.confirm.mutateAsync();
                      toast.success(t('prescriptions.confirmed'));
                      if (result.unmatchedItems.length > 0) toast.warning(result.note);
                    } catch (error) {
                      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                    }
                  }}
                />
              </>
            ) : (
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">{t('optimization.subtitle')}</p>
            )}

            <dl className="mt-5 space-y-2 border-t border-border pt-4 text-[12px]">
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">{t('units.items')}</dt>
                <dd className="numeric">{prescription.items.length}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">{t('prescriptions.matched')}</dt>
                <dd className="numeric">{matched}</dd>
              </div>
            </dl>

            {prescription.status !== 'CANCELLED' && prescription.status !== 'FULFILLED' && (
              <ConfirmDialog
                trigger={
                  <Button variant="ghost" size="sm" className="mt-3 w-full">
                    {t('prescriptions.cancel')}
                  </Button>
                }
                title={t('prescriptions.cancelConfirm')}
                confirmLabel={t('prescriptions.cancel')}
                pending={actions.cancel.isPending}
                onConfirm={async () => {
                  try {
                    await actions.cancel.mutateAsync();
                    toast.success(t('prescriptions.cancel'));
                  } catch (error) {
                    toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                  }
                }}
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
