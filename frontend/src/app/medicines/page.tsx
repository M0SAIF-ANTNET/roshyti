'use client';

import Link from 'next/link';
import { ArrowRight, FileUp, Plus, Search, ShoppingBasket } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState, ErrorState } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { PatientChrome } from '@/components/layout/patient-chrome';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { addToBasket, useBasketCount } from '@/lib/basket';
import { useMedicines } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatPackSize } from '@/lib/format/pack';

export default function MedicinesPage() {
  const { t, locale } = useI18n();
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const basketCount = useBasketCount();

  // The filter lives in ?q= so a refreshed or shared link keeps it. Reading it
  // from the URL on mount and on back/forward keeps the box and the list in step
  // without pulling in useSearchParams and its Suspense requirement.
  useEffect(() => {
    const syncFromUrl = () => {
      const q = new URLSearchParams(window.location.search).get('q') ?? '';
      setTerm(q);
      setDebounced(q.trim());
      setPage(1);
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(term.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [term]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (debounced) url.searchParams.set('q', debounced);
    else url.searchParams.delete('q');
    if (url.search !== window.location.search) window.history.replaceState(null, '', url.toString());
  }, [debounced]);

  const query = useMedicines({ q: debounced, page, limit: 12 });
  const Arrow = ArrowRight;
  const total = query.data?.meta.total ?? 0;

  return (
    <PatientChrome>
      <div className="border-b border-border">
        <div className="shell py-10 md:py-14">
          <p className="eyebrow">{t('nav.medicines')}</p>
          <h1 className="title-1 mt-3 max-w-[24ch]">{t('medicines.title')}</h1>
          <p className="lede mt-3 max-w-[52ch] text-[14.5px]">{t('medicines.subtitle')}</p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full max-w-[34rem]">
              <label htmlFor="medicine-search" className="sr-only">
                {t('actions.search')}
              </label>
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
            {basketCount > 0 && (
              <Button asChild variant="outline" className="h-11 shrink-0 rounded-pill">
                <Link href="/basket">
                  <ShoppingBasket />
                  {t('nav.basket')}
                  <span className="numeric rounded-pill bg-primary px-1.5 py-0.5 text-[11px] text-primary-foreground">
                    {basketCount}
                  </span>
                </Link>
              </Button>
            )}
          </div>

          {query.data && (
            <p className="mt-3 text-[12px] text-muted-foreground" aria-live="polite">
              <span className="numeric">{total}</span> {t('medicines.results')}
            </p>
          )}
        </div>
      </div>

      <div className="shell py-8">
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
          <EmptyState
            title={t('medicines.empty')}
            body={t('medicines.emptyHint')}
            icon={<Search className="size-5" aria-hidden />}
            action={{ label: t('prescriptions.new'), href: '/prescriptions/new' }}
          />
        )}

        {query.data && query.data.data.length > 0 && (
          <>
            <ul className="space-y-2">
              {query.data.data.map((medicine) => (
                <li
                  key={medicine.id}
                  className="flex items-center gap-3 rounded-lg bg-card px-4 py-4 shadow-sm transition-shadow hover:shadow-md sm:px-5"
                >
                  <Link
                    href={`/medicines/${medicine.id}`}
                    className="group grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 transition-colors hover:text-primary sm:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,1.5fr)_auto]"
                  >
                    <div className="min-w-0">
                      {/* dir=auto: a Latin name truncates at its right end, an Arabic
                          name at its left, so the visible part is always the start. */}
                      <p className="line-clamp-2 text-[15px] font-medium text-foreground sm:truncate sm:line-clamp-none" dir="auto">
                        {medicine.brandName}
                        <span className="ms-2 font-normal text-muted-foreground">{medicine.strength}</span>
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted-foreground sm:truncate sm:line-clamp-none" dir="auto">
                        {medicine.genericName}
                      </p>
                    </div>

                    <p className="hidden truncate text-[12.5px] text-muted-foreground sm:block" dir="auto">
                      {formatPackSize(medicine.packSize, locale)}
                    </p>
                    <p
                      className="hidden truncate text-[12.5px] text-muted-foreground sm:block"
                      dir="auto"
                      title={medicine.manufacturer}
                    >
                      {medicine.manufacturer}
                    </p>

                    <div className="flex items-center justify-end gap-3">
                      <Badge variant={medicine.requiresPrescription ? 'warning' : 'secondary'}>
                        {medicine.requiresPrescription ? t('medicines.requiresRx') : t('medicines.otc')}
                      </Badge>
                      <Arrow
                        className="hidden size-4 text-muted-foreground transition-transform duration-200 ease-out group-hover:-translate-x-0.5 group-hover:text-foreground sm:block rtl:rotate-180"
                        aria-hidden
                      />
                    </div>
                  </Link>

                  {medicine.requiresPrescription ? (
                    <Button asChild variant="outline" size="sm" className="shrink-0">
                      <Link
                        href="/prescriptions/new"
                        title={t('medicines.needPrescription')}
                        aria-label={`${t('medicines.uploadPrescription')}: ${medicine.brandName}`}
                      >
                        <FileUp aria-hidden />
                        <span className="hidden sm:inline">{t('medicines.uploadPrescription')}</span>
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="shrink-0"
                      aria-label={`${t('medicines.addToBasket')}: ${medicine.brandName}`}
                      onClick={() => {
                        addToBasket({
                          medicineId: medicine.id,
                          label: `${medicine.brandName} ${medicine.strength}`.trim(),
                          requiresPrescription: false,
                        });
                        toast.success(t('medicines.addedToBasket', { name: medicine.brandName }));
                      }}
                    >
                      <Plus />
                      <span className="hidden sm:inline">{t('medicines.addToBasket')}</span>
                    </Button>
                  )}
                </li>
              ))}
            </ul>

            <div className="mt-8">
              <Pagination meta={query.data.meta} onPage={setPage} />
            </div>
          </>
        )}
      </div>
    </PatientChrome>
  );
}
