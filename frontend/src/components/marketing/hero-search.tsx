'use client';

import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { medicinesApi, type MedicineSearchParams } from '@/lib/api/endpoints';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';

/**
 * The home page search. It is a real field: typing shows catalogue matches and
 * submitting carries the term into the catalogue, so nobody has to type the
 * same word twice. Suggestions are the same `/medicines` query the catalogue
 * itself runs, narrowed to six rows, so a suggestion can never disagree with
 * what the catalogue shows for the same word.
 */
export function HeroSearch() {
  const { t, isRtl } = useI18n();
  const router = useRouter();
  const listId = useId();
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement | null>(null);

  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(term.trim()), 250);
    return () => clearTimeout(timer);
  }, [term]);

  const params: MedicineSearchParams = { q: debounced, limit: 6, page: 1 };
  const suggestions = useQuery({
    queryKey: ['medicines', params],
    queryFn: () => medicinesApi.search(params),
    enabled: debounced.length >= 2,
    staleTime: 60_000,
  });

  const rows = debounced.length >= 2 ? (suggestions.data?.data ?? []) : [];
  const showPanel = open && debounced.length >= 2;

  // A tap anywhere outside closes the panel, the way a dropdown is expected to.
  useEffect(() => {
    if (!showPanel) return;
    const onDown = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [showPanel]);

  const goToCatalogue = (value: string) => {
    const clean = value.trim();
    setOpen(false);
    router.push(clean ? `/medicines?q=${encodeURIComponent(clean)}` : '/medicines');
  };

  const pick = (id: string) => {
    setOpen(false);
    router.push(`/medicines/${id}`);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false);
      setActive(-1);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!showPanel || rows.length === 0) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => {
        const next = current + step;
        if (next < 0) return rows.length - 1;
        if (next >= rows.length) return -1;
        return next;
      });
      return;
    }
    if (event.key === 'Enter' && active >= 0 && rows[active]) {
      event.preventDefault();
      pick(rows[active].id);
    }
  };

  return (
    <div ref={boxRef} className="relative mt-8 w-full max-w-[34rem]">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          goToCatalogue(term);
        }}
      >
        <div className="flex items-center gap-2 rounded-pill bg-paper p-1.5 ps-4 shadow-[0_20px_50px_-30px_rgba(0,0,0,0.9)] ring-1 ring-paper/20 focus-within:ring-2 focus-within:ring-mint-500/70">
          <Search className="size-4 shrink-0 text-ink-500" aria-hidden />
          <label htmlFor={`${listId}-input`} className="sr-only">
            {t('landing.search.label')}
          </label>
          <input
            id={`${listId}-input`}
            type="search"
            role="combobox"
            aria-expanded={showPanel}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 && rows[active] ? `${listId}-${rows[active].id}` : undefined}
            autoComplete="off"
            value={term}
            onChange={(event) => {
              setTerm(event.target.value);
              setActive(-1);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={t('landing.search.placeholder')}
            className="h-9 min-w-0 flex-1 appearance-none bg-transparent text-[15px] text-ink-900 placeholder:text-ink-500/70 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-pill bg-action px-5 text-[13.5px] font-medium text-action-foreground transition-colors hover:bg-action-hover"
          >
            {t('landing.search.submit')}
            <Arrow className="size-3.5" aria-hidden />
          </button>
        </div>
      </form>

      {showPanel && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-lg border border-[var(--c-line)] bg-paper-raised text-ink-900 shadow-[0_28px_60px_-30px_rgba(0,0,0,0.55)]">
          {suggestions.isFetching && rows.length === 0 && (
            <p className="px-4 py-3 text-[13px] text-ink-600">{t('landing.search.searching')}</p>
          )}

          {!suggestions.isFetching && rows.length === 0 && suggestions.isSuccess && (
            <p className="px-4 py-3 text-[13px] text-ink-600">{t('landing.search.empty')}</p>
          )}

          {rows.length > 0 && (
            <ul id={listId} role="listbox" aria-label={t('landing.search.label')} className="max-h-[min(52vh,19rem)] overflow-y-auto">
              {rows.map((row, index) => (
                <li key={row.id} id={`${listId}-${row.id}`} role="option" aria-selected={index === active}>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pick(row.id)}
                    onMouseEnter={() => setActive(index)}
                    className={`flex w-full items-baseline justify-between gap-3 px-4 py-2.5 text-start transition-colors ${
                      index === active ? 'bg-paper-sunk' : 'hover:bg-paper-sunk'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-medium">{row.brandName}</span>
                      <span className="block truncate text-[12px] text-ink-600">
                        {[row.genericName, row.strength].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] text-ink-500">{t(`form.${row.dosageForm}` as DictKey)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => goToCatalogue(term)}
            className="flex w-full items-center justify-between gap-2 border-t border-[var(--c-line)] bg-paper px-4 py-3 text-start text-[13px] font-medium text-ink-900 transition-colors hover:bg-paper-sunk"
          >
            <span className="truncate">{t('landing.search.seeAll', { term: debounced })}</span>
            <Arrow className="size-3.5 shrink-0 text-ink-600" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
