'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ErrorState, Labeled, PageHeader } from '@/components/common/states';
import { LeafletMap } from '@/components/map/leaflet-map';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { ApiError } from '@/lib/api/base';
import type { OperatingHour } from '@/lib/api/types';
import { GOVERNORATES } from '@/lib/constants';
import { useMyPharmacy, usePharmacyProfileMutations } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { clockToMinutes, formatDate, minutesToClock, WEEK_DAYS } from '@/lib/format/date';
import { formatEgyptianPhone } from '@/lib/format/phone';

interface ProfileForm {
  name: string;
  phone: string;
  email: string;
  addressLine: string;
  district: string;
  city: string;
  governorate: string;
  latitude: number;
  longitude: number;
  deliveryFee: number;
  deliveryRadiusKm: number;
  avgPreparationMinutes: number;
  supportsDelivery: boolean;
  supportsPickup: boolean;
}

interface HourRow {
  dayOfWeek: number;
  open: string;
  close: string;
  isClosed: boolean;
}

export default function PharmacyProfilePage() {
  const { t, locale } = useI18n();
  const pharmacy = useMyPharmacy();
  const mutations = usePharmacyProfileMutations();
  const form = useForm<ProfileForm>();
  const [hours, setHours] = useState<HourRow[]>([]);

  useEffect(() => {
    if (!pharmacy.data) return;
    const data = pharmacy.data;
    form.reset({
      name: data.name,
      phone: formatEgyptianPhone(data.phone),
      email: data.email ?? '',
      addressLine: data.addressLine,
      district: data.district ?? '',
      city: data.city,
      governorate: data.governorate,
      latitude: Number(data.latitude),
      longitude: Number(data.longitude),
      deliveryFee: Number(data.deliveryFee),
      deliveryRadiusKm: Number(data.deliveryRadiusKm),
      avgPreparationMinutes: data.avgPreparationMinutes,
      supportsDelivery: data.supportsDelivery,
      supportsPickup: data.supportsPickup,
    });

    const byDay = new Map<number, OperatingHour>();
    for (const hour of data.operatingHours ?? []) if (!byDay.has(hour.dayOfWeek)) byDay.set(hour.dayOfWeek, hour);
    setHours(
      WEEK_DAYS.map((day) => {
        const hour = byDay.get(day.index);
        return {
          dayOfWeek: day.index,
          open: minutesToClock(hour?.openMinute ?? 9 * 60),
          close: minutesToClock(hour?.closeMinute ?? 23 * 60),
          isClosed: hour?.isClosed ?? false,
        };
      }),
    );
  }, [pharmacy.data, form]);

  if (pharmacy.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-1/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (pharmacy.isError) return <ErrorState error={pharmacy.error} onRetry={() => void pharmacy.refetch()} />;
  if (!pharmacy.data) return <p className="text-sm text-muted-foreground">{t('portal.noPharmacy')}</p>;

  const latitude = form.watch('latitude') ?? Number(pharmacy.data.latitude);
  const longitude = form.watch('longitude') ?? Number(pharmacy.data.longitude);

  const saveProfile = form.handleSubmit(async (values) => {
    try {
      await mutations.update.mutateAsync({
        name: values.name,
        phone: values.phone,
        email: values.email || undefined,
        addressLine: values.addressLine,
        district: values.district,
        city: values.city,
        governorate: values.governorate,
        latitude: Number(values.latitude),
        longitude: Number(values.longitude),
        deliveryFee: Number(values.deliveryFee),
        deliveryRadiusKm: Number(values.deliveryRadiusKm),
        avgPreparationMinutes: Number(values.avgPreparationMinutes),
        supportsDelivery: values.supportsDelivery,
        supportsPickup: values.supportsPickup,
      });
      toast.success(t('portal.profileSaved'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  });

  const saveHours = async () => {
    const payload = hours
      .map((row) => ({
        dayOfWeek: row.dayOfWeek,
        openMinute: clockToMinutes(row.open) ?? 540,
        closeMinute: clockToMinutes(row.close) ?? 1380,
        isClosed: row.isClosed,
      }))
      .filter((row) => row.isClosed || row.closeMinute !== row.openMinute);
    try {
      await mutations.replaceHours.mutateAsync(payload);
      toast.success(t('portal.hoursSaved'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('portal.title')}
        title={t('portal.profile')}
        subtitle={`${t('portal.license')}: ${pharmacy.data.licenseNumber} · ${formatDate(pharmacy.data.createdAt, locale)}`}
      />

      <form onSubmit={saveProfile} className="space-y-6 rounded-lg border border-border bg-card p-5 sm:p-6" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled label={t('auth.pharmacy.name')} htmlFor="name">
            <Input id="name" {...form.register('name')} />
          </Labeled>
          <Labeled label={t('auth.register.phone')} htmlFor="phone">
            <Input id="phone" dir="ltr" {...form.register('phone')} />
          </Labeled>
          <Labeled label={t('auth.register.email')} htmlFor="email">
            <Input id="email" type="email" dir="ltr" {...form.register('email')} />
          </Labeled>
          <Labeled label={t('portal.address')} htmlFor="addressLine">
            <Input id="addressLine" {...form.register('addressLine')} />
          </Labeled>
          <Labeled label={t('auth.pharmacy.district')} htmlFor="district">
            <Input id="district" {...form.register('district')} />
          </Labeled>
          <Labeled label={t('auth.pharmacy.city')} htmlFor="city">
            <Input id="city" {...form.register('city')} />
          </Labeled>
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="governorate">
              {t('auth.pharmacy.governorate')}
            </label>
            <Select value={form.watch('governorate') ?? pharmacy.data.governorate} onValueChange={(value) => form.setValue('governorate', value)}>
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
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Labeled label={t('portal.deliveryFee')} htmlFor="deliveryFee">
            <Input id="deliveryFee" type="number" min={0} step="0.5" dir="ltr" {...form.register('deliveryFee', { valueAsNumber: true })} />
          </Labeled>
          <Labeled label={t('portal.radius')} htmlFor="deliveryRadiusKm">
            <Input id="deliveryRadiusKm" type="number" min={0.5} step="0.5" dir="ltr" {...form.register('deliveryRadiusKm', { valueAsNumber: true })} />
          </Labeled>
          <Labeled label={t('portal.prepTime')} htmlFor="avgPreparationMinutes">
            <Input id="avgPreparationMinutes" type="number" min={5} max={240} dir="ltr" {...form.register('avgPreparationMinutes', { valueAsNumber: true })} />
          </Labeled>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-3 border-t border-border pt-5">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={form.watch('supportsDelivery') ?? true} onCheckedChange={(value) => form.setValue('supportsDelivery', value)} />
            {t('portal.supportsDelivery')}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={form.watch('supportsPickup') ?? true} onCheckedChange={(value) => form.setValue('supportsPickup', value)} />
            {t('portal.supportsPickup')}
          </label>
        </div>

        <div className="space-y-2.5 border-t border-border pt-5">
          <p className="micro-label">{t('auth.pharmacy.location')}</p>
          <LeafletMap
            height={220}
            markers={[]}
            center={{ lat: latitude, lng: longitude }}
            selected={{ lat: latitude, lng: longitude }}
            onPick={(lat, lng) => {
              form.setValue('latitude', lat);
              form.setValue('longitude', lng);
            }}
          />
        </div>

        <div className="border-t border-border pt-5">
          <Button type="submit" loading={mutations.update.isPending}>
            {t('actions.save')}
          </Button>
        </div>
      </form>

      <section className="space-y-3 rounded-lg border border-border bg-card p-5 sm:p-6">
        <h2 className="border-b border-border pb-2.5 text-[13px] font-semibold">{t('portal.hours')}</h2>
        <p className="text-xs text-muted-foreground">{t('portal.hoursHint')}</p>
        <ul className="divide-y divide-border">
          {hours.map((row, index) => {
            const day = WEEK_DAYS[index] ?? { index: row.dayOfWeek, ar: '', en: '' };
            return (
              <li key={row.dayOfWeek} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className="w-16 shrink-0 text-[13px] font-medium">{locale === 'ar' ? day.ar : day.en}</span>
                <Input
                  type="time"
                  dir="ltr"
                  className="w-[7.5rem]"
                  value={row.open}
                  disabled={row.isClosed}
                  aria-label={`${locale === 'ar' ? day.ar : day.en} ${t('portal.open')}`}
                  onChange={(event) =>
                    setHours((current) => current.map((item, i) => (i === index ? { ...item, open: event.target.value } : item)))
                  }
                />
                <span className="text-muted-foreground">—</span>
                <Input
                  type="time"
                  dir="ltr"
                  className="w-[7.5rem]"
                  value={row.close}
                  disabled={row.isClosed}
                  aria-label={`${locale === 'ar' ? day.ar : day.en} ${t('portal.close')}`}
                  onChange={(event) =>
                    setHours((current) => current.map((item, i) => (i === index ? { ...item, close: event.target.value } : item)))
                  }
                />
                <label className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
                  <Switch
                    checked={row.isClosed}
                    onCheckedChange={(value) =>
                      setHours((current) => current.map((item, i) => (i === index ? { ...item, isClosed: value } : item)))
                    }
                  />
                  {t('portal.closedDay')}
                </label>
              </li>
            );
          })}
        </ul>
        <Button onClick={() => void saveHours()} loading={mutations.replaceHours.isPending}>
          {t('portal.applyHours')}
        </Button>
      </section>
    </div>
  );
}
