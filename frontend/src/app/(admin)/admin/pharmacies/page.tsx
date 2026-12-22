'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api/base';
import { ANY_VALUE } from '@/lib/constants';
import { useAdminMutations, useAdminPharmacies } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format/date';
import { formatEgyptianPhone } from '@/lib/format/phone';

export default function AdminPharmaciesPage() {
  const { t, locale } = useI18n();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState(ANY_VALUE);
  const [term, setTerm] = useState('');
  const query = useAdminPharmacies({ page, status: status === ANY_VALUE ? undefined : status, q: term.trim() || undefined });
  const mutations = useAdminMutations();
  const [reason, setReason] = useState('');

  const fail = (error: unknown) =>
    toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.pharmacies')} subtitle={t('admin.subtitle')} />

      <div className="flex flex-wrap items-center gap-2.5">
        <Input value={term} onChange={(event) => { setTerm(event.target.value); setPage(1); }} placeholder={t('admin.searchPharmacies')} aria-label={t('admin.searchPharmacies')} className="max-w-xs rounded-pill" />
        <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}>
          <SelectTrigger className="w-44" aria-label={t('admin.status')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY_VALUE}>{t('actions.all')}</SelectItem>
            <SelectItem value="PENDING">{t('status.PHARMACY.PENDING')}</SelectItem>
            <SelectItem value="APPROVED">{t('status.PHARMACY.APPROVED')}</SelectItem>
            <SelectItem value="SUSPENDED">{t('status.PHARMACY.SUSPENDED')}</SelectItem>
            <SelectItem value="REJECTED">{t('status.PHARMACY.REJECTED')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {query.isLoading && <Skeleton className="h-64 w-full" />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && query.data.data.length === 0 && <EmptyState title={t('states.empty')} body={t('admin.noData')} />}
      {query.data && query.data.data.length > 0 && (
        <>
          <div className="overflow-x-auto border-y border-border [&_thead_tr]:border-b [&_thead_tr]:border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('auth.pharmacy.name')}</TableHead>
                  <TableHead className="hidden md:table-cell">{t('admin.pharmacyOwner')}</TableHead>
                  <TableHead>{t('admin.status')}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t('admin.inventoryRows')}</TableHead>
                  <TableHead className="hidden lg:table-cell">{t('admin.createdAt')}</TableHead>
                  <TableHead className="text-end">{t('actions.edit')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.data.map((pharmacy) => (
                  <TableRow key={pharmacy.id}>
                    <TableCell>
                      <p className="text-sm font-medium">{pharmacy.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {pharmacy.licenseNumber} · {[pharmacy.district, pharmacy.city].filter(Boolean).join(' · ')}
                      </p>
                      <p className="text-xs text-muted-foreground" dir="ltr">{formatEgyptianPhone(pharmacy.phone)}</p>
                    </TableCell>
                    <TableCell className="hidden text-xs md:table-cell">
                      <p>{pharmacy.owner.fullName}</p>
                      <p className="text-muted-foreground" dir="ltr">{pharmacy.owner.email}</p>
                    </TableCell>
                    <TableCell>
                      <StatusBadge kind="PHARMACY" status={pharmacy.status} />
                      {pharmacy.suspensionReason && (
                        <p className="mt-1 max-w-[16rem] text-xs text-destructive">{pharmacy.suspensionReason}</p>
                      )}
                    </TableCell>
                    <TableCell className="numeric hidden text-sm sm:table-cell">{pharmacy._count.inventory}</TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">{formatDate(pharmacy.createdAt, locale)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {pharmacy.status !== 'APPROVED' && (
                          <Button
                            size="sm"
                            variant="outline"
                            loading={mutations.approvePharmacy.isPending}
                            onClick={async () => {
                              try {
                                await mutations.approvePharmacy.mutateAsync(pharmacy.id);
                                toast.success(t('admin.approved'));
                              } catch (error) {
                                fail(error);
                              }
                            }}
                          >
                            {t('admin.approve')}
                          </Button>
                        )}
                        {pharmacy.status === 'APPROVED' && (
                          <Dialog onOpenChange={() => setReason('')}>
                            <DialogTrigger asChild>
                              <Button size="sm" variant="outline">{t('admin.suspend')}</Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>{t('admin.suspend')}</DialogTitle>
                              </DialogHeader>
                              <Textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t('admin.reason')} rows={3} />
                              <DialogFooter>
                                <Button
                                  variant="destructive"
                                  disabled={reason.trim().length < 3}
                                  loading={mutations.suspendPharmacy.isPending}
                                  onClick={async () => {
                                    try {
                                      await mutations.suspendPharmacy.mutateAsync({ id: pharmacy.id, reason: reason.trim() });
                                      toast.success(t('admin.suspended'));
                                    } catch (error) {
                                      fail(error);
                                    }
                                  }}
                                >
                                  {t('admin.suspend')}
                                </Button>
                              </DialogFooter>
                            </DialogContent>
                          </Dialog>
                        )}
                        {pharmacy.status === 'PENDING' && (
                          <Dialog onOpenChange={() => setReason('')}>
                            <DialogTrigger asChild>
                              <Button size="sm" variant="ghost" className="text-destructive">{t('admin.reject')}</Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>{t('admin.reject')}</DialogTitle>
                              </DialogHeader>
                              <Textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t('admin.reason')} rows={3} />
                              <DialogFooter>
                                <Button
                                  variant="destructive"
                                  disabled={reason.trim().length < 3}
                                  loading={mutations.rejectPharmacy.isPending}
                                  onClick={async () => {
                                    try {
                                      await mutations.rejectPharmacy.mutateAsync({ id: pharmacy.id, reason: reason.trim() });
                                      toast.success(t('admin.rejected'));
                                    } catch (error) {
                                      fail(error);
                                    }
                                  }}
                                >
                                  {t('admin.reject')}
                                </Button>
                              </DialogFooter>
                            </DialogContent>
                          </Dialog>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination meta={query.data.meta} onPage={setPage} />
        </>
      )}
    </div>
  );
}
