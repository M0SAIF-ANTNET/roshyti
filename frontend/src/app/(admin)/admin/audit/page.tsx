'use client';

import { useState } from 'react';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAdminAudit } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDateTime } from '@/lib/format/date';

export default function AdminAuditPage() {
  const { t, locale } = useI18n();
  const [page, setPage] = useState(1);
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const query = useAdminAudit({ page, entityType: entityType.trim() || undefined, action: action.trim() || undefined });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.audit')} subtitle={t('admin.subtitle')} />

      <div className="flex flex-wrap items-center gap-2.5">
        <Input value={entityType} onChange={(event) => { setEntityType(event.target.value); setPage(1); }} placeholder={t('admin.entity')} aria-label={t('admin.entity')} className="max-w-[12rem] rounded-pill" dir="ltr" />
        <Input value={action} onChange={(event) => { setAction(event.target.value); setPage(1); }} placeholder={t('admin.auditAction')} aria-label={t('admin.auditAction')} className="max-w-[14rem] rounded-pill" dir="ltr" />
      </div>

      {query.isLoading && <Skeleton className="h-64 w-full" />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && query.data.data.length === 0 && <p className="rounded-lg border border-dashed border-border px-5 py-8 text-center text-[12.5px] text-muted-foreground">{t('admin.noData')}</p>}
      {query.data && query.data.data.length > 0 && (
        <>
          <div className="overflow-x-auto border-y border-border [&_thead_tr]:border-b [&_thead_tr]:border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('admin.when')}</TableHead>
                  <TableHead>{t('admin.auditAction')}</TableHead>
                  <TableHead>{t('admin.entity')}</TableHead>
                  <TableHead className="hidden md:table-cell">{t('admin.actor')}</TableHead>
                  <TableHead>{t('admin.details')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.data.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(entry.createdAt, locale)}</TableCell>
                    <TableCell><Badge variant="outline">{entry.action}</Badge></TableCell>
                    <TableCell className="text-xs">
                      {entry.entityType}
                      {entry.entityId && <span className="block text-muted-foreground" dir="ltr">{entry.entityId.slice(0, 8)}</span>}
                    </TableCell>
                    <TableCell className="hidden text-xs md:table-cell">
                      {entry.actor?.fullName ?? (entry.actorRole ? t(`role.${entry.actorRole}` as const) : t('misc.system'))}
                    </TableCell>
                    <TableCell className="max-w-[22rem] truncate text-xs text-muted-foreground" dir="ltr">
                      {entry.metadata ? JSON.stringify(entry.metadata) : '—'}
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
