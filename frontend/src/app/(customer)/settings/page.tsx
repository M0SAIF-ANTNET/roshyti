'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { DateField } from '@/components/common/date-field';
import { Labeled, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api/base';
import { useAuth } from '@/lib/auth/auth-context';
import { useUpdateProfile } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatEgyptianPhone } from '@/lib/format/phone';

interface ProfileForm {
  fullName: string;
  dateOfBirth: string;
  gender: string;
}

export default function SettingsPage() {
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const update = useUpdateProfile();
  const [saving, setSaving] = useState(false);
  const form = useForm<ProfileForm>({
    defaultValues: { fullName: user?.fullName ?? '', dateOfBirth: '', gender: 'unspecified' },
  });

  if (!user) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setSaving(true);
    try {
      await update.mutateAsync({
        fullName: values.fullName.trim(),
        dateOfBirth: values.dateOfBirth || undefined,
        gender: values.gender,
      });
      toast.success(t('settings.saved'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    } finally {
      setSaving(false);
    }
  });

  return (
    <div className="space-y-10">
      <PageHeader eyebrow={t('nav.settings')} title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]">
        <section aria-labelledby="profile-heading">
          <h2 id="profile-heading" className="title-3 border-b border-border pb-3">
            {t('settings.profile')}
          </h2>

          <form onSubmit={onSubmit} className="mt-6 space-y-5" noValidate>
            <div className="grid gap-5 sm:grid-cols-2">
              <Labeled label={t('settings.fullName')} htmlFor="fullName">
                <Input id="fullName" autoComplete="name" {...form.register('fullName')} />
              </Labeled>
              <Labeled label={t('settings.dateOfBirth')} htmlFor="dateOfBirth">
                <DateField id="dateOfBirth" value={form.watch('dateOfBirth')} onChange={(iso) => form.setValue('dateOfBirth', iso, { shouldDirty: true })} />
              </Labeled>
              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium" htmlFor="gender">
                  {t('settings.gender')}
                </label>
                <Select value={form.watch('gender')} onValueChange={(value) => form.setValue('gender', value)}>
                  <SelectTrigger id="gender" className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">{t('settings.male')}</SelectItem>
                    <SelectItem value="female">{t('settings.female')}</SelectItem>
                    <SelectItem value="unspecified">{t('settings.unspecified')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Labeled label={t('settings.role')} htmlFor="role">
                <Input id="role" value={t(`role.${user.role}` as const)} readOnly className="bg-muted/40" />
              </Labeled>
            </div>

            <div className="border-t border-border pt-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                {t('settings.identity')}
              </p>
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <Labeled label={t('settings.email')} htmlFor="email" hint={t('settings.emailLocked')}>
                  <Input id="email" value={user.email} readOnly dir="ltr" className="bg-muted/40" />
                </Labeled>
                <Labeled label={t('settings.phone')} htmlFor="phone">
                  <Input id="phone" value={formatEgyptianPhone(user.phone)} readOnly dir="ltr" className="bg-muted/40" />
                </Labeled>
              </div>
            </div>

            <div className="border-t border-border pt-5">
              <Button type="submit" loading={saving}>
                {t('settings.save')}
              </Button>
            </div>
          </form>
        </section>

        <aside className="space-y-6">
          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="title-3">{t('settings.password')}</h2>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{t('settings.passwordHint')}</p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link href="/forgot-password">{t('settings.changePassword')}</Link>
            </Button>
          </div>

          <div className="rounded-lg border border-border p-5">
            <h2 className="title-3">{t('settings.signOut')}</h2>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{t('settings.signOutHint')}</p>
            <Button variant="ghost" size="sm" className="mt-4 text-destructive" onClick={() => void logout()}>
              {t('settings.signOut')}
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
