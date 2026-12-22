'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, ErrorState, FieldError, Labeled, PageHeader } from '@/components/common/states';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api/base';
import type { Medicine } from '@/lib/api/types';
import { DOSAGE_FORMS } from '@/lib/constants';
import { useAdminMutations, useMedicines } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';

const EMPTY = {
  brandName: '',
  genericName: '',
  activeIngredient: '',
  strength: '',
  dosageForm: 'TABLET',
  packSize: '',
  manufacturer: '',
  requiresPrescription: true,
  isControlled: false,
  description: '',
};

export default function CataloguePage() {
  const { t } = useI18n();
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const query = useMedicines({ q: term.trim(), page, limit: 10 });
  const mutations = useAdminMutations();
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [open, setOpen] = useState(false);
  const form = useForm<typeof EMPTY>({ defaultValues: EMPTY });

  const openForm = (medicine?: Medicine) => {
    setEditing(medicine ?? null);
    form.reset(
      medicine
        ? {
            brandName: medicine.brandName,
            genericName: medicine.genericName,
            activeIngredient: medicine.activeIngredient,
            strength: medicine.strength,
            dosageForm: medicine.dosageForm,
            packSize: medicine.packSize,
            manufacturer: medicine.manufacturer,
            requiresPrescription: medicine.requiresPrescription,
            isControlled: medicine.isControlled,
            description: medicine.description ?? '',
          }
        : EMPTY,
    );
    setOpen(true);
  };

  const submit = form.handleSubmit(async (values) => {
    try {
      if (editing) await mutations.updateMedicine.mutateAsync({ id: editing.id, input: values });
      else await mutations.createMedicine.mutateAsync(values);
      toast.success(t('admin.medicineSaved'));
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('nav.admin')}
        title={t('admin.catalogue')}
        subtitle={t('admin.subtitle')}
        actions={
          <Button onClick={() => openForm()}>
            <Plus />
            {t('admin.addMedicine')}
          </Button>
        }
      />

      <Input
        value={term}
        onChange={(event) => { setTerm(event.target.value); setPage(1); }}
        placeholder={t('admin.searchMedicines')}
        aria-label={t('admin.searchMedicines')}
        className="max-w-sm rounded-pill"
      />

      {query.isLoading && <Skeleton className="h-64 w-full" />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && query.data.data.length === 0 && <EmptyState title={t('states.empty')} body={t('admin.noData')} />}
      {query.data && query.data.data.length > 0 && (
        <>
          <div className="overflow-x-auto border-y border-border [&_thead_tr]:border-b [&_thead_tr]:border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('admin.brand')}</TableHead>
                  <TableHead className="hidden md:table-cell">{t('admin.generic')}</TableHead>
                  <TableHead>{t('medicines.form')}</TableHead>
                  <TableHead className="hidden lg:table-cell">{t('admin.manufacturer')}</TableHead>
                  <TableHead>{t('admin.status')}</TableHead>
                  <TableHead className="text-end">{t('actions.edit')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.data.map((medicine) => (
                  <TableRow key={medicine.id}>
                    <TableCell>
                      <p className="text-sm font-medium">{medicine.brandName}</p>
                      <p className="text-xs text-muted-foreground">{medicine.strength} · {medicine.packSize}</p>
                    </TableCell>
                    <TableCell className="hidden text-xs md:table-cell">{medicine.genericName}</TableCell>
                    <TableCell className="text-xs">{medicine.dosageForm}</TableCell>
                    <TableCell className="hidden text-xs lg:table-cell">{medicine.manufacturer}</TableCell>
                    <TableCell>
                      <Badge variant={medicine.isActive ? 'success' : 'secondary'}>
                        {medicine.isActive ? t('admin.active') : t('admin.inactive')}
                      </Badge>
                      {medicine.requiresPrescription && <Badge variant="warning" className="ms-1">{t('medicines.requiresRx')}</Badge>}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => openForm(medicine)}>
                          {t('actions.edit')}
                        </Button>
                        {medicine.isActive && (
                          <ConfirmDialog
                            trigger={<Button variant="ghost" size="sm" className="text-destructive">{t('admin.deactivate')}</Button>}
                            title={t('admin.deactivateConfirm')}
                            confirmLabel={t('admin.deactivate')}
                            onConfirm={async () => {
                              try {
                                await mutations.deactivateMedicine.mutateAsync(medicine.id);
                              } catch (error) {
                                toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                              }
                            }}
                          />
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{t('pagination.showing')} <span className="numeric">{query.data.meta.total}</span></span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={!query.data.meta.hasPreviousPage} onClick={() => setPage((value) => value - 1)}>
                {t('pagination.previous')}
              </Button>
              <Button variant="outline" size="sm" disabled={!query.data.meta.hasNextPage} onClick={() => setPage((value) => value + 1)}>
                {t('pagination.next')}
              </Button>
            </div>
          </div>
        </>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? t('admin.editMedicine') : t('admin.addMedicine')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Labeled label={t('admin.brand')} htmlFor="brandName">
                <Input id="brandName" {...form.register('brandName')} />
                <FieldError message={form.formState.errors.brandName ? t('errors.required') : undefined} />
              </Labeled>
              <Labeled label={t('admin.generic')} htmlFor="genericName">
                <Input id="genericName" {...form.register('genericName')} />
              </Labeled>
              <Labeled label={t('medicines.ingredient')} htmlFor="activeIngredient">
                <Input id="activeIngredient" {...form.register('activeIngredient')} />
              </Labeled>
              <Labeled label={t('medicines.strength')} htmlFor="strength">
                <Input id="strength" dir="ltr" {...form.register('strength')} />
              </Labeled>
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="dosageForm">{t('medicines.form')}</label>
                <Controller
                  control={form.control}
                  name="dosageForm"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="dosageForm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {DOSAGE_FORMS.map((value) => (
                          <SelectItem key={value} value={value}>{value}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <Labeled label={t('medicines.packSize')} htmlFor="packSize">
                <Input id="packSize" dir="ltr" {...form.register('packSize')} />
              </Labeled>
              <Labeled label={t('admin.manufacturer')} htmlFor="manufacturer">
                <Input id="manufacturer" {...form.register('manufacturer')} />
              </Labeled>
            </div>
            <Labeled label={t('prescriptions.notes')} htmlFor="description">
              <Textarea id="description" rows={2} {...form.register('description')} />
            </Labeled>
            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={form.watch('requiresPrescription')} onCheckedChange={(value) => form.setValue('requiresPrescription', value)} />
                {t('medicines.requiresRx')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={form.watch('isControlled')} onCheckedChange={(value) => form.setValue('isControlled', value)} />
                {t('medicines.controlled')}
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t('actions.cancel')}
              </Button>
              <Button type="submit" loading={mutations.createMedicine.isPending || mutations.updateMedicine.isPending}>
                {t('admin.saveMedicine')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
