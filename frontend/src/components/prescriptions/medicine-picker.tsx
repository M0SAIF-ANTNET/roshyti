'use client';

import { Check, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMedicines } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatPackSize } from '@/lib/format/pack';
import type { Medicine } from '@/lib/api/types';
import { cn } from '@/lib/utils';

/**
 * Catalogue match for one prescription item.
 * Typing searches after two characters; a pick also fills the display name.
 */
export function MedicinePicker({
  value,
  selectedName,
  onSelect,
  onClear,
  className,
}: {
  value: string;
  selectedName?: string | null;
  onSelect: (medicine: Medicine) => void;
  onClear: () => void;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const params = useMemo(() => ({ q: query.trim(), limit: 5, page: 1 }), [query]);
  const { data, isFetching } = useMedicines(params);
  const results = query.trim().length >= 2 ? (data?.data ?? []) : [];

  if (value) {
    return (
      <div className={cn('flex items-center justify-between gap-2 rounded-md border border-success/30 bg-success-soft px-3 py-2 text-sm', className)}>
        <span className="flex items-center gap-2">
          <Check className="size-4 text-success" />
          {selectedName ?? value}
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={onClear} aria-label={t('actions.clear')}>
          <X />
        </Button>
      </div>
    );
  }

  return (
    <div className={cn('relative', className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={t('prescriptions.searchCatalog')}
          className="ps-9"
        />
      </div>
      {open && query.trim().length >= 2 && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-border bg-popover shadow-pop">
          {isFetching && !results.length && <p className="p-3 text-xs text-muted-foreground">{t('actions.loading')}</p>}
          {!isFetching && results.length === 0 && <p className="p-3 text-xs text-muted-foreground">{t('medicines.empty')}</p>}
          <ul className="max-h-64 overflow-auto">
            {results.map((medicine) => (
              <li key={medicine.id}>
                <button
                  type="button"
                  className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-start text-sm hover:bg-accent"
                  onClick={() => {
                    onSelect(medicine);
                    setOpen(false);
                    setQuery('');
                  }}
                >
                  <span className="font-medium">
                    {medicine.brandName} · {medicine.strength}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {medicine.genericName} · {formatPackSize(medicine.packSize, locale)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
