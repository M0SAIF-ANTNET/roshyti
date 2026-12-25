'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { MapPin, Plus, Star, Trash2, LocateFixed } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, ErrorState, FieldError, Labeled, PageHeader } from '@/components/common/states';
import { LeafletMap } from '@/components/map/leaflet-map';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useDeviceLocation } from '@/lib/geo';
import { useAuth } from '@/lib/auth/auth-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SkeletonList } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api/base';
import type { Address } from '@/lib/api/types';
import { GOVERNORATES } from '@/lib/constants';
import { useAddresses, useAddressMutations } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import { formatEgyptianPhone } from '@/lib/format/phone';
import { addressSchema, type AddressFormInput } from '@/lib/validation/schemas';

const EMPTY: AddressFormInput = {
  label: '',
  recipientName: '',
  phone: '',
  line1: '',
  line2: '',
  district: '',
  city: '',
  governorate: 'الجيزة',
  postalCode: '',
  latitude: 30.0381,
  longitude: 31.2122,
  isDefault: false,
};

export default function AddressesPage() {
  const { t } = useI18n();
  const query = useAddresses();
  const mutations = useAddressMutations();
  const [editing, setEditing] = useState<Address | null>(null);
  const [open, setOpen] = useState(false);

  const form = useForm<AddressFormInput>({ resolver: zodResolver(addressSchema), defaultValues: EMPTY });
  const { user } = useAuth();
  const location = useDeviceLocation();

  // The device fix lands after the tap, so it is applied here rather than in the
  // click handler, where the form values are not ready yet.
  useEffect(() => {
    if (!location.coords) return;
    form.setValue('latitude', location.coords.lat, { shouldValidate: true });
    form.setValue('longitude', location.coords.lng, { shouldValidate: true });
  }, [location.coords, form]);

  const message = (key?: string) => {
    if (!key) return undefined;
    const translated = t(key as DictKey);
    return translated === key ? key : translated;
  };

  const openForm = (address?: Address) => {
    setEditing(address ?? null);
    form.reset(
      address
        ? {
            label: address.label,
            recipientName: address.recipientName,
            phone: formatEgyptianPhone(address.phone),
            line1: address.line1,
            line2: address.line2 ?? '',
            district: address.district ?? '',
            city: address.city,
            governorate: address.governorate,
            postalCode: address.postalCode ?? '',
            latitude: Number(address.latitude),
            longitude: Number(address.longitude),
            isDefault: address.isDefault,
          }
        : { ...EMPTY, recipientName: user?.fullName ?? '' },
    );
    location.reset();
    setOpen(true);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (editing) await mutations.update.mutateAsync({ id: editing.id, input: values });
      else await mutations.create.mutateAsync(values);
      toast.success(t('addresses.saved'));
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  });

  const latitude = form.watch('latitude');
  const longitude = form.watch('longitude');

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('nav.addresses')}
        title={t('addresses.title')}
        subtitle={t('addresses.subtitle')}
        actions={
          <Button size="lg" onClick={() => openForm()}>
            <Plus />
            {t('addresses.add')}
          </Button>
        }
      />

      {query.isLoading && <SkeletonList rows={2} />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && query.data.length === 0 && (
        <EmptyState
          title={t('addresses.empty')}
          body={t('addresses.emptyHint')}
          action={{ label: t('addresses.add'), href: '/addresses' }}
        />
      )}

      {query.data && query.data.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2">
          {query.data.map((address) => (
            <li key={address.id} className="flex h-full flex-col rounded-lg border border-border bg-card">
              <div className="flex-1 p-5">
                <div className="flex items-start justify-between gap-3">
                  <p className="flex items-center gap-2 text-[14px] font-medium">
                    <MapPin className="size-4 shrink-0 text-primary" aria-hidden />
                    {address.label}
                  </p>
                  {address.isDefault && <Badge variant="success">{t('addresses.default')}</Badge>}
                </div>
                <p className="mt-3 text-[13px] leading-relaxed">{address.line1}</p>
                <p className="text-[11.5px] text-muted-foreground">
                  {[address.district, address.city, address.governorate].filter(Boolean).join(' · ')}
                </p>
                <p className="mt-2 text-[11.5px] text-muted-foreground">
                  {address.recipientName} · <span dir="ltr">{formatEgyptianPhone(address.phone)}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 border-t border-border px-3 py-2">
                <Button variant="ghost" size="sm" onClick={() => openForm(address)}>
                  {t('actions.edit')}
                </Button>
                {!address.isDefault && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      try {
                        await mutations.setDefault.mutateAsync(address.id);
                      } catch (error) {
                        toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                      }
                    }}
                  >
                    <Star />
                    {t('addresses.setDefault')}
                  </Button>
                )}
                <ConfirmDialog
                  trigger={
                    <Button variant="ghost" size="sm" className="ms-auto text-destructive">
                      <Trash2 />
                      <span className="sr-only">{t('actions.delete')}</span>
                    </Button>
                  }
                  title={t('addresses.deleteConfirm')}
                  confirmLabel={t('actions.delete')}
                  onConfirm={async () => {
                    try {
                      await mutations.remove.mutateAsync(address.id);
                      toast.success(t('addresses.deleted'));
                    } catch (error) {
                      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                    }
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? t('addresses.edit') : t('addresses.add')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Labeled label={t('addresses.label')} htmlFor="label">
                <Input id="label" {...form.register('label')} />
                <FieldError message={message(form.formState.errors.label?.message)} />
              </Labeled>
              <Labeled label={t('addresses.recipient')} htmlFor="recipientName">
                <Input id="recipientName" {...form.register('recipientName')} />
                <FieldError message={message(form.formState.errors.recipientName?.message)} />
              </Labeled>
              <Labeled label={t('addresses.phone')} htmlFor="phone">
                <Input id="phone" inputMode="tel" dir="ltr" {...form.register('phone')} />
                <FieldError message={message(form.formState.errors.phone?.message)} />
              </Labeled>
              <Labeled label={t('addresses.postalCode')} htmlFor="postalCode">
                <Input id="postalCode" dir="ltr" {...form.register('postalCode')} />
              </Labeled>
            </div>
            <Labeled label={t('addresses.line1')} htmlFor="line1">
              <Input id="line1" {...form.register('line1')} />
              <FieldError message={message(form.formState.errors.line1?.message)} />
            </Labeled>
            <div className="grid gap-4 sm:grid-cols-3">
              <Labeled label={t('addresses.district')} htmlFor="district">
                <Input id="district" {...form.register('district')} />
              </Labeled>
              <Labeled label={t('addresses.city')} htmlFor="city">
                <Input id="city" {...form.register('city')} />
                <FieldError message={message(form.formState.errors.city?.message)} />
              </Labeled>
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="governorate">
                  {t('addresses.governorate')}
                </label>
                <Controller
                  control={form.control}
                  name="governorate"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="governorate">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {GOVERNORATES.map((governorate) => (
                          <SelectItem key={governorate} value={governorate}>
                            {governorate}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={location.request}
                  loading={location.status === 'asking'}
                >
                  <LocateFixed />
                  {t('addresses.useMyLocation')}
                </Button>
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">{t('addresses.locationWhy')}</p>
              </div>

              {location.status === 'ready' && (
                <p className="rounded-md border border-primary/25 bg-primary-soft/60 px-3 py-2 text-[12px]">
                  {t('addresses.locationSet')}
                  {location.coords?.accuracy != null && (
                    <span className="numeric ms-1 text-muted-foreground" dir="ltr">
                      ±{Math.round(location.coords.accuracy)} m
                    </span>
                  )}
                </p>
              )}
              {location.status === 'denied' && (
                <p className="rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-[12px]">{t('addresses.locationBlocked')}</p>
              )}
              {(location.status === 'unavailable' || location.status === 'unsupported') && (
                <p className="rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-[12px]">{t('addresses.locationUnavailable')}</p>
              )}

              <details className="rounded-md border border-border px-3 py-2">
                <summary className="cursor-pointer text-[12.5px] text-muted-foreground">{t('addresses.pickOnMap')}</summary>
                <p className="mt-2 text-[11.5px] text-muted-foreground">{t('addresses.mapHint')}</p>
                <div className="mt-2">
                  <LeafletMap
                    height={200}
                    markers={[]}
                    selected={{ lat: latitude, lng: longitude }}
                    center={{ lat: latitude, lng: longitude }}
                    onPick={(lat, lng) => {
                      form.setValue('latitude', lat, { shouldValidate: true });
                      form.setValue('longitude', lng, { shouldValidate: true });
                    }}
                  />
                </div>
                <p className="numeric mt-2 text-xs text-muted-foreground" dir="ltr">
                  {latitude.toFixed(4)}, {longitude.toFixed(4)}
                </p>
              </details>
            </div>

            <DialogFooter className="sticky bottom-0 -mx-6 -mb-6 border-t border-border bg-card px-6 py-3">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t('actions.cancel')}
              </Button>
              <Button type="submit" loading={mutations.create.isPending || mutations.update.isPending}>
                {t('actions.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
