'use client';

import Link from 'next/link';
import { ArrowRight, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EmptyState, ErrorState } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useMedicines } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';

export default function MedicinesPage() {
  const { t } = useI18n();
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(term.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [term]);

  const query = useMedicines({ q: debounced, page, limit: 12 });
  const Arrow = ArrowRight;
  const total = query.data?.meta.total ?? 0;

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />

      <main id="main" className="flex-1">
        <div className="border-b border-border">
          <div className="shell py-12 md:py-16">
            <p className="eyebrow">{t('nav.medicines')}</p>
            <h1 className="title-1 mt-4 max-w-[24ch]">{t('medicines.title')}</h1>
            <p className="lede mt-3 max-w-[52ch] text-[14.5px]">{t('medicines.subtitle')}</p>

            <div className="mt-8 max-w-[34rem]">
              <label htmlFor="medicine-search" className="sr-only">
                {t('actions.search')}
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-4 text-muted-foreground" aria-hidden />
                <Input
                  id="medicine-search"
                  type="search"
                  value={term}
                  onChange={(event) => setTerm(event.target.value)}
                  placeholder={t('medicines.searchPlaceholder')}
                  className="h-11 rounded-pill ps-10 text-[14px]"
                />
              </div>
              {query.data && (
                <p className="mt-3 text-[12px] text-muted-foreground" aria-live="polite">
                  <span className="numeric">{total}</span> {t('medicines.results')}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="shell py-10">
          {query.isLoading && (
            <div className="divide-y divide-border rounded-lg border border-border bg-card" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="flex items-center gap-4 p-5">
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-1/3" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                  <Skeleton className="h-5 w-16 rounded-pill" />
                </div>
              ))}
            </div>
          )}

          {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}

          {query.data && query.data.data.length === 0 && (
            <EmptyState title={t('medicines.empty')} body={t('medicines.emptyHint')} icon={<Search className="size-5" aria-hidden />} />
          )}

          {query.data && query.data.data.length > 0 && (
            <>
              <ul className="divide-y divide-border border-y border-border">
                {query.data.data.map((medicine) => (
                  <li key={medicine.id}>
                    <Link
                      href={`/medicines/${medicine.id}`}
                      className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 py-5 transition-colors hover:bg-accent/40 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] sm:px-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium text-foreground">
                          {medicine.brandName}
                          <span className="ms-2 font-normal text-muted-foreground">{medicine.strength}</span>
                        </p>
                        <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">{medicine.genericName}</p>
                      </div>

                      <p className="hidden truncate text-[12.5px] text-muted-foreground sm:block">{medicine.packSize}</p>
                      <p className="hidden truncate text-[12.5px] text-muted-foreground sm:block">{medicine.manufacturer}</p>

                      <div className="flex items-center justify-end gap-3">
                        <Badge variant={medicine.requiresPrescription ? 'warning' : 'secondary'}>
                          {medicine.requiresPrescription ? t('medicines.requiresRx') : t('medicines.otc')}
                        </Badge>
                        <Arrow
                          className="size-4 text-muted-foreground transition-transform duration-200 ease-out group-hover:-translate-x-0.5 group-hover:text-foreground rtl:rotate-180"
                          aria-hidden
                        />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>

              <div className="mt-8">
                <Pagination meta={query.data.meta} onPage={setPage} />
              </div>
            </>
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
