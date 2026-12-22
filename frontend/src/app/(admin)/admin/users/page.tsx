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
import { useAdminMutations, useAdminUsers } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate, formatDateTime } from '@/lib/format/date';
import { formatEgyptianPhone } from '@/lib/format/phone';

export default function AdminUsersPage() {
  const { t, locale } = useI18n();
  const [page, setPage] = useState(1);
  const [role, setRole] = useState(ANY_VALUE);
  const [status, setStatus] = useState(ANY_VALUE);
  const [term, setTerm] = useState('');
  const query = useAdminUsers({
    page,
    role: role === ANY_VALUE ? undefined : role,
    status: status === ANY_VALUE ? undefined : (status as 'ACTIVE' | 'SUSPENDED' | 'PENDING'),
    q: term.trim() || undefined,
  });
  const mutations = useAdminMutations();
  const [reason, setReason] = useState('');

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.users')} subtitle={t('admin.subtitle')} />

      <div className="flex flex-wrap items-center gap-2.5">
        <Input value={term} onChange={(event) => { setTerm(event.target.value); setPage(1); }} placeholder={t('admin.searchUsers')} aria-label={t('admin.searchUsers')} className="max-w-xs rounded-pill" />
        <Select value={role} onValueChange={(value) => { setRole(value); setPage(1); }}>
          <SelectTrigger className="w-40" aria-label={t('admin.role')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY_VALUE}>{t('actions.all')}</SelectItem>
            <SelectItem value="PATIENT">{t('role.PATIENT')}</SelectItem>
            <SelectItem value="PHARMACY">{t('role.PHARMACY')}</SelectItem>
            <SelectItem value="ADMIN">{t('role.ADMIN')}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}>
          <SelectTrigger className="w-40" aria-label={t('admin.role')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY_VALUE}>{t('actions.all')}</SelectItem>
            <SelectItem value="ACTIVE">{t('status.USER.ACTIVE')}</SelectItem>
            <SelectItem value="SUSPENDED">{t('status.USER.SUSPENDED')}</SelectItem>
            <SelectItem value="PENDING">{t('status.USER.PENDING')}</SelectItem>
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
                  <TableHead>{t('settings.fullName')}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t('admin.role')}</TableHead>
                  <TableHead>{t('admin.status')}</TableHead>
                  <TableHead className="hidden md:table-cell">{t('admin.createdAt')}</TableHead>
                  <TableHead className="hidden md:table-cell">{t('admin.lastLogin')}</TableHead>
                  <TableHead className="text-end">{t('actions.edit')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.data.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <p className="text-sm font-medium">{user.fullName}</p>
                      <p className="text-xs text-muted-foreground" dir="ltr">{user.email}</p>
                      <p className="text-xs text-muted-foreground" dir="ltr">{formatEgyptianPhone(user.phone)}</p>
                    </TableCell>
                    <TableCell className="hidden text-sm sm:table-cell">{t(`role.${user.role.name}` as const)}</TableCell>
                    <TableCell><StatusBadge kind="USER" status={user.status} /></TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground md:table-cell">{formatDate(user.createdAt, locale)}</TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                      {user.lastLoginAt ? formatDateTime(user.lastLoginAt, locale) : '—'}
                    </TableCell>
                    <TableCell className="text-end">
                      <Dialog onOpenChange={() => setReason('')}>
                        <DialogTrigger asChild>
                          <Button variant="outline" size="sm">
                            {user.status === 'ACTIVE' ? t('admin.suspend') : t('admin.activate')}
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>{user.status === 'ACTIVE' ? t('admin.suspend') : t('admin.activate')}</DialogTitle>
                          </DialogHeader>
                          <p className="text-sm text-muted-foreground">{user.fullName}</p>
                          {user.status === 'ACTIVE' && (
                            <Textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t('admin.reason')} rows={2} />
                          )}
                          <DialogFooter>
                            <Button
                              variant={user.status === 'ACTIVE' ? 'destructive' : 'default'}
                              loading={mutations.updateUser.isPending}
                              onClick={async () => {
                                try {
                                  await mutations.updateUser.mutateAsync({
                                    id: user.id,
                                    input: {
                                      status: user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                                      reason: reason || undefined,
                                    },
                                  });
                                  toast.success(t('admin.userUpdated'));
                                } catch (error) {
                                  toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                                }
                              }}
                            >
                              {t('actions.confirm')}
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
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
