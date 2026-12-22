'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FieldError, Labeled } from '@/components/common/states';
import { LeafletMap } from '@/components/map/leaflet-map';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ApiError } from '@/lib/api/base';
import { authApi } from '@/lib/api/endpoints';
import { setSession } from '@/lib/auth/token-store';
import { GOVERNORATES } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import { pharmacyRegisterSchema, type PharmacyRegisterInput } from '@/lib/validation/schemas';

export default function RegisterPharmacyPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<PharmacyRegisterInput>({
    resolver: zodResolver(pharmacyRegisterSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      pharmacyName: '',
      licenseNumber: '',
      addressLine: '',
      district: '',
      city: 'الجيزة',
      governorate: 'الجيزة',
      latitude: 30.0381,
      longitude: 31.2122,
      deliveryFee: 25,
      deliveryRadiusKm: 8,
    },
  });

  const message = (key?: string) => {
    if (!key) return undefined;
    const translated = t(key as DictKey);
    return translated === key ? key : translated;
  };

  const latitude = form.watch('latitude');
  const longitude = form.watch('longitude');

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const result = await authApi.registerPharmacy(values);
      setSession(result);
      toast.success(t('auth.pharmacy.pendingNote'));
      router.replace('/portal');
    } catch (error) {
      setServerError(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  });

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <p className="eyebrow">{t('nav.portal')}</p>
        <h1 className="title-1">{t('auth.pharmacy.title')}</h1>
        <p className="max-w-[46ch] text-[13.5px] leading-relaxed text-muted-foreground">{t('auth.pharmacy.subtitle')}</p>
      </div>

      <form className="space-y-8" onSubmit={onSubmit} noValidate>
        <section aria-labelledby="pharmacy-heading">
          <h2 id="pharmacy-heading" className="title-3 border-b border-border pb-3">
            {t('portal.profile')}
          </h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Labeled label={t('auth.pharmacy.name')} htmlFor="pharmacyName">
              <Input id="pharmacyName" {...form.register('pharmacyName')} aria-invalid={Boolean(form.formState.errors.pharmacyName)} />
              <FieldError message={message(form.formState.errors.pharmacyName?.message)} />
            </Labeled>
            <Labeled label={t('auth.pharmacy.license')} htmlFor="licenseNumber">
              <Input id="licenseNumber" dir="ltr" {...form.register('licenseNumber')} aria-invalid={Boolean(form.formState.errors.licenseNumber)} />
              <FieldError message={message(form.formState.errors.licenseNumber?.message)} />
            </Labeled>
            <div className="sm:col-span-2">
              <Labeled label={t('auth.pharmacy.address')} htmlFor="addressLine">
                <Input id="addressLine" {...form.register('addressLine')} aria-invalid={Boolean(form.formState.errors.addressLine)} />
                <FieldError message={message(form.formState.errors.addressLine?.message)} />
              </Labeled>
            </div>
            <Labeled label={t('auth.pharmacy.district')} htmlFor="district">
              <Input id="district" {...form.register('district')} />
              <FieldError message={message(form.formState.errors.district?.message)} />
            </Labeled>
            <Labeled label={t('auth.pharmacy.city')} htmlFor="city">
              <Input id="city" {...form.register('city')} />
              <FieldError message={message(form.formState.errors.city?.message)} />
            </Labeled>
            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium" htmlFor="governorate">
                {t('auth.pharmacy.governorate')}
              </label>
              <Controller
                control={form.control}
                name="governorate"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="governorate" className="h-10">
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
            <Labeled label={t('portal.deliveryFee')} htmlFor="deliveryFee">
              <Input id="deliveryFee" type="number" min={0} step="0.5" dir="ltr" className="numeric" {...form.register('deliveryFee')} />
            </Labeled>
            <Labeled label={t('portal.radius')} htmlFor="deliveryRadiusKm">
              <Input id="deliveryRadiusKm" type="number" min={0.5} max={100} step="0.5" dir="ltr" className="numeric" {...form.register('deliveryRadiusKm')} />
            </Labeled>
          </div>
        </section>

        <section aria-labelledby="location-heading">
          <div className="flex items-end justify-between gap-4 border-b border-border pb-3">
            <h2 id="location-heading" className="title-3">
              {t('auth.pharmacy.location')}
            </h2>
            <p className="numeric text-[11.5px] text-muted-foreground" dir="ltr">
              {latitude.toFixed(4)}, {longitude.toFixed(4)}
            </p>
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">{t('auth.pharmacy.locationHint')}</p>
          <div className="mt-3 overflow-hidden rounded-lg border border-border">
            <LeafletMap
              height={260}
              center={{ lat: latitude, lng: longitude }}
              selected={{ lat: latitude, lng: longitude }}
              markers={[]}
              className="rounded-none border-0"
              onPick={(lat, lng) => {
                form.setValue('latitude', lat, { shouldValidate: true });
                form.setValue('longitude', lng, { shouldValidate: true });
              }}
            />
          </div>
        </section>

        <section aria-labelledby="account-heading">
          <h2 id="account-heading" className="title-3 border-b border-border pb-3">
            {t('settings.identity')}
          </h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Labeled label={t('auth.register.fullName')} htmlFor="fullName">
              <Input id="fullName" autoComplete="name" {...form.register('fullName')} aria-invalid={Boolean(form.formState.errors.fullName)} />
              <FieldError message={message(form.formState.errors.fullName?.message)} />
            </Labeled>
            <Labeled label={t('auth.register.phone')} htmlFor="phone">
              <Input id="phone" inputMode="tel" dir="ltr" {...form.register('phone')} aria-invalid={Boolean(form.formState.errors.phone)} />
              <FieldError message={message(form.formState.errors.phone?.message)} />
            </Labeled>
            <Labeled label={t('auth.register.email')} htmlFor="email">
              <Input id="email" type="email" dir="ltr" {...form.register('email')} aria-invalid={Boolean(form.formState.errors.email)} />
              <FieldError message={message(form.formState.errors.email?.message)} />
            </Labeled>
            <Labeled label={t('auth.register.password')} htmlFor="password" hint={t('errors.passwordRule')}>
              <Input id="password" type="password" dir="ltr" {...form.register('password')} aria-invalid={Boolean(form.formState.errors.password)} />
              <FieldError message={message(form.formState.errors.password?.message)} />
            </Labeled>
          </div>
        </section>

        {serverError && (
          <p className="rounded-md border border-destructive/30 bg-destructive-soft p-3 text-[13px] leading-relaxed text-destructive" role="alert">
            {serverError}
          </p>
        )}

        <p className="rounded-md bg-info-soft px-4 py-3 text-[12px] leading-relaxed text-info">{t('auth.pharmacy.pendingNote')}</p>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
            {t('auth.pharmacy.submit')}
          </Button>
          <Link href="/login" className="text-[13px] text-muted-foreground transition-colors hover:text-foreground">
            {t('auth.register.haveAccount')} {t('nav.login')}
          </Link>
        </div>
      </form>
    </div>
  );
}
