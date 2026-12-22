'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import type { PageMeta } from '@/lib/api/types';

export function Pagination({ meta, onPage }: { meta: PageMeta; onPage: (page: number) => void }) {
  const { t, isRtl } = useI18n();
  if (meta.totalPages <= 1) return null;
  const Previous = isRtl ? ChevronRight : ChevronLeft;
  const Next = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
      <p className="text-xs text-muted-foreground">
        {t('pagination.showing')} <span className="numeric">{meta.total}</span> {t('pagination.results')}
      </p>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={!meta.hasPreviousPage} onClick={() => onPage(meta.page - 1)}>
          <Previous />
          {t('pagination.previous')}
        </Button>
        <span className="text-xs text-muted-foreground">
          {t('pagination.page')} <span className="numeric">{meta.page}</span> / <span className="numeric">{meta.totalPages}</span>
        </span>
        <Button variant="outline" size="sm" disabled={!meta.hasNextPage} onClick={() => onPage(meta.page + 1)}>
          {t('pagination.next')}
          <Next />
        </Button>
      </div>
    </div>
  );
}
