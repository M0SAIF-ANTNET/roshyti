'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FieldError, Labeled } from '@/components/common/states';
import { LeafletMap } from '@/components/map/leaflet-map';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/base';
import { authApi } from '@/lib/api/endpoints';
import { setSession } from '@/lib/auth/token-store';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import { doctorRegisterSchema, type DoctorRegisterInput } from '@/lib/validation/schemas';

/** Mirrors the pharmacy registration: the account is PENDING until an administrator approves it. */
export default function RegisterDoctorPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<DoctorRegisterInput>({
    resolver: zodResolver(doctorRegisterSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      licenseNumber: '',
      specialty: '',
      clinicName: '',
      clinicAddress: '',
      latitude: 30.0381,
      longitude: 31.2122,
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
      const result = await authApi.registerDoctor(values);
      setSession(result);
      toast.success(t('doctor.registerPending'));
      router.replace('/doctor');
    } catch (error) {
      setServerError(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  });

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <p className="eyebrow">{t('nav.doctor')}</p>
        <h1 className="title-1">{t('doctor.registerTitle')}</h1>
        <p className="max-w-[46ch] text-[13.5px] leading-relaxed text-muted-foreground">{t('doctor.registerSubtitle')}</p>
      </div>

      <form className="space-y-8" onSubmit={onSubmit} noValidate>
        <section aria-labelledby="doctor-heading">
          <h2 id="doctor-heading" className="title-3 border-b border-border pb-3">
            {t('doctor.profile')}
          </h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Labeled label={t('doctor.registerLicense')} htmlFor="licenseNumber" hint={t('doctor.registerLicenseHint')}>
              <Input id="licenseNumber" dir="ltr" {...form.register('licenseNumber')} aria-invalid={Boolean(form.formState.errors.licenseNumber)} />
              <FieldError message={message(form.formState.errors.licenseNumber?.message)} />
            </Labeled>
            <Labeled label={t('doctor.registerSpecialty')} htmlFor="specialty">
              <Input id="specialty" {...form.register('specialty')} aria-invalid={Boolean(form.formState.errors.specialty)} />
              <FieldError message={message(form.formState.errors.specialty?.message)} />
            </Labeled>
            <Labeled label={t('doctor.registerClinic')} htmlFor="clinicName">
              <Input id="clinicName" {...form.register('clinicName')} aria-invalid={Boolean(form.formState.errors.clinicName)} />
              <FieldError message={message(form.formState.errors.clinicName?.message)} />
            </Labeled>
            <Labeled label={t('doctor.registerAddress')} htmlFor="clinicAddress">
              <Input id="clinicAddress" {...form.register('clinicAddress')} aria-invalid={Boolean(form.formState.errors.clinicAddress)} />
              <FieldError message={message(form.formState.errors.clinicAddress?.message)} />
            </Labeled>
          </div>
        </section>

        <section aria-labelledby="clinic-location-heading">
          <div className="flex items-end justify-between gap-4 border-b border-border pb-3">
            <h2 id="clinic-location-heading" className="title-3">
              {t('doctor.registerLocation')}
            </h2>
            <p className="numeric text-[11.5px] text-muted-foreground" dir="ltr">
              {latitude.toFixed(4)}, {longitude.toFixed(4)}
            </p>
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">{t('doctor.registerLocationHint')}</p>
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

        <section aria-labelledby="doctor-account-heading">
          <h2 id="doctor-account-heading" className="title-3 border-b border-border pb-3">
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

        <p className="rounded-md bg-info-soft px-4 py-3 text-[12px] leading-relaxed text-info">{t('doctor.registerPending')}</p>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
            {t('doctor.registerSubmit')}
          </Button>
          <Link href="/login" className="text-[13px] text-muted-foreground transition-colors hover:text-foreground">
            {t('auth.register.haveAccount')} {t('nav.login')}
          </Link>
        </div>
      </form>
    </div>
  );
}
