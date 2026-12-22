'use client';

import { useState } from 'react';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ANY_VALUE, ORDER_STATUSES } from '@/lib/constants';
import { useAdminOrders } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDateTime } from '@/lib/format/date';
import { formatEgyptianPhone } from '@/lib/format/phone';

export default function AdminOrdersPage() {
  const { t, locale } = useI18n();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState(ANY_VALUE);
  const [term, setTerm] = useState('');
  const query = useAdminOrders({ page, status: status === ANY_VALUE ? undefined : status, q: term.trim() || undefined });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.orders')} subtitle={t('admin.subtitle')} />

      <div className="flex flex-wrap items-center gap-2.5">
        <Input value={term} onChange={(event) => { setTerm(event.target.value); setPage(1); }} placeholder={t('admin.searchOrders')} aria-label={t('admin.searchOrders')} className="max-w-xs rounded-pill" dir="ltr" />
        <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}>
          <SelectTrigger className="w-52" aria-label={t('admin.status')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY_VALUE}>{t('actions.all')}</SelectItem>
            {ORDER_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>{t(`status.ORDER.${value}` as const)}</SelectItem>
            ))}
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
                  <TableHead>{t('admin.orderNumber')}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t('admin.patient')}</TableHead>
                  <TableHead>{t('admin.status')}</TableHead>
                  <TableHead>{t('admin.total')}</TableHead>
                  <TableHead className="hidden md:table-cell">{t('admin.when')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.data.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="text-sm font-medium" dir="ltr">{order.orderNumber}</TableCell>
                    <TableCell className="hidden text-xs sm:table-cell">
                      <p>{order.patient?.fullName}</p>
                      <p className="text-muted-foreground" dir="ltr">{formatEgyptianPhone(order.patient?.phone)}</p>
                    </TableCell>
                    <TableCell><StatusBadge kind="ORDER" status={order.status} /></TableCell>
                    <TableCell><Money value={order.totalAmount} /></TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground md:table-cell">{formatDateTime(order.placedAt, locale)}</TableCell>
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
