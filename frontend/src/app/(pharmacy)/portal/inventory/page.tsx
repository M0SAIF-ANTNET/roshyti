'use client';

import { FileUp, History, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DateField } from '@/components/common/date-field';
import { EmptyState, ErrorState, FieldError, Labeled, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { Pagination } from '@/components/common/pagination';
import { MedicinePicker } from '@/components/prescriptions/medicine-picker';
import { QuickAddDialog } from '@/components/pharmacy/quick-add-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api/base';
import type { ImportResult, InventoryRow } from '@/lib/api/types';
import { useInventory, useInventoryActions, useInventoryHistory } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate, formatDateTime } from '@/lib/format/date';
import { cn } from '@/lib/utils';

export default function InventoryPage() {
  const { t, locale } = useI18n();
  const [term, setTerm] = useState('');
  const [lowStock, setLowStock] = useState(false);
  // The dashboard's low-stock warning links here with ?low=1; land on the
  // filtered list instead of making the pharmacist find the toggle.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('low') === '1') setLowStock(true);
  }, []);
  const [page, setPage] = useState(1);
  const query = useInventory({ q: term.trim(), lowStock: lowStock || undefined, page, limit: 10 });
  const actions = useInventoryActions();

  const [addOpen, setAddOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [medicineId, setMedicineId] = useState('');
  const [medicineName, setMedicineName] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [price, setPrice] = useState('');
  const [batch, setBatch] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [rowError, setRowError] = useState<string | null>(null);

  const [editing, setEditing] = useState<InventoryRow | null>(null);
  const [editQuantity, setEditQuantity] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [historyId, setHistoryId] = useState<string | null>(null);
  const history = useInventoryHistory(historyId);

  const [importOpen, setImportOpen] = useState(false);
  const [csv, setCsv] = useState('brandName,quantity,price\n');
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const fail = (error: unknown) =>
    toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));

  const submitAdd = async () => {
    setRowError(null);
    if (!medicineId) {
      setRowError(t('portal.medicine'));
      return;
    }
    try {
      await actions.create.mutateAsync({
        medicineId,
        quantity: Number(quantity) || 0,
        price: Number(price) || 0,
        batchNumber: batch || undefined,
        expiresAt: expiresAt || undefined,
      });
      toast.success(t('portal.save'));
      setAddOpen(false);
      setMedicineId('');
      setMedicineName('');
      setPrice('');
      setBatch('');
      setExpiresAt('');
    } catch (error) {
      setRowError(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('portal.title')}
        titleClassName="title-2"
        title={t('portal.inventory')}
        subtitle={t('portal.subtitle')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setQuickOpen(true)}>
              <Sparkles />
              {t('portal.quickAdd')}
            </Button>
            <Dialog open={importOpen} onOpenChange={(open) => { setImportOpen(open); if (!open) setImportResult(null); }}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <FileUp />
                  {t('portal.csv')}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t('portal.csv')}</DialogTitle>
                  <DialogDescription>{t('portal.csvHint')}</DialogDescription>
                </DialogHeader>
                <Textarea value={csv} onChange={(event) => setCsv(event.target.value)} rows={8} dir="ltr" className="font-mono text-xs" />
                {importResult && (
                  <div className="rounded-md border border-border p-3 text-sm">
                    <p className="font-medium">{t('portal.importResult')}</p>
                    <p className="mt-1 text-muted-foreground">
                      {t('portal.created')}: <span className="numeric">{importResult.created}</span> ·{' '}
                      {t('portal.updated')}: <span className="numeric">{importResult.updated}</span> ·{' '}
                      {t('portal.failed')}: <span className="numeric">{importResult.failed}</span>
                    </p>
                    {importResult.errors.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs text-destructive">
                        {importResult.errors.map((error) => (
                          <li key={error.line}>
                            {t('portal.line')} {error.line}: {error.message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                <DialogFooter>
                  <Button variant="ghost" onClick={() => setImportOpen(false)}>
                    {t('actions.close')}
                  </Button>
                  <Button
                    loading={actions.importCsv.isPending}
                    onClick={async () => {
                      try {
                        const result = await actions.importCsv.mutateAsync(csv);
                        setImportResult(result);
                        toast.success(t('portal.importResult'));
                      } catch (error) {
                        fail(error);
                      }
                    }}
                  >
                    {actions.importCsv.isPending ? t('portal.importing') : t('portal.import')}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog open={addOpen} onOpenChange={setAddOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Plus />
                  {t('portal.addStock')}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t('portal.addStock')}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <p className="text-sm font-medium">{t('portal.medicine')}</p>
                    <MedicinePicker
                      value={medicineId}
                      selectedName={medicineName}
                      onSelect={(medicine) => {
                        setMedicineId(medicine.id);
                        setMedicineName(`${medicine.brandName} ${medicine.strength}`);
                      }}
                      onClear={() => {
                        setMedicineId('');
                        setMedicineName('');
                      }}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Labeled label={t('portal.quantity')} htmlFor="quantity">
                      <Input id="quantity" type="number" min={0} dir="ltr" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
                    </Labeled>
                    <Labeled label={t('portal.price')} htmlFor="price">
                      <Input id="price" type="number" min={0} step="0.25" dir="ltr" value={price} onChange={(event) => setPrice(event.target.value)} />
                    </Labeled>
                    <Labeled label={t('portal.batch')} htmlFor="batch">
                      <Input id="batch" dir="ltr" value={batch} onChange={(event) => setBatch(event.target.value)} />
                    </Labeled>
                    <Labeled label={t('portal.expires')} htmlFor="expires">
                      <DateField id="expires" value={expiresAt} onChange={setExpiresAt} />
                    </Labeled>
                  </div>
                  <FieldError message={rowError ?? undefined} />
                </div>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => setAddOpen(false)}>
                    {t('actions.cancel')}
                  </Button>
                  <Button loading={actions.create.isPending} onClick={() => void submitAdd()}>
                    {t('actions.save')}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        }
      />

      <QuickAddDialog
        open={quickOpen}
        onOpenChange={setQuickOpen}
        onCreate={(line) => actions.create.mutateAsync(line)}
        onFinished={() => void query.refetch()}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground" aria-hidden />
          <Input
            value={term}
            onChange={(event) => { setTerm(event.target.value); setPage(1); }}
            placeholder={t('actions.search')}
            aria-label={t('actions.search')}
            className="rounded-pill ps-9"
          />
        </div>
        <button
          type="button"
          aria-pressed={lowStock}
          onClick={() => { setLowStock((value) => !value); setPage(1); }}
          className={cn(
            'shrink-0 rounded-pill px-3.5 py-2 text-[12.5px] transition-colors duration-150',
            lowStock
              ? 'bg-warning font-medium text-warning-foreground'
              : 'bg-card text-muted-foreground shadow-sm hover:text-foreground',
          )}
        >
          {t('portal.lowStockOnly')}
        </button>
      </div>

      {query.isLoading && <Skeleton className="h-64 w-full" />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && query.data.data.length === 0 && <EmptyState title={t('states.empty')} body={t('portal.addStock')} />}

      {query.data && query.data.data.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-lg bg-card shadow-sm [&_td]:px-2 [&_th]:px-2 sm:[&_td]:px-4 sm:[&_th]:px-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('portal.medicine')}</TableHead>
                  <TableHead>{t('portal.quantity')}</TableHead>
                  <TableHead className="hidden md:table-cell">{t('portal.reserved')}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t('portal.available')}</TableHead>
                  <TableHead>{t('portal.price')}</TableHead>
                  <TableHead className="hidden md:table-cell">{t('portal.expires')}</TableHead>
                  <TableHead className="text-end">{t('actions.edit')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.data.map((row) => (
                  <TableRow
                    key={row.id}
                    className={cn(
                      row.availableQuantity <= 0
                        ? 'bg-destructive-soft'
                        : row.quantity <= 5 && 'bg-warning-soft',
                    )}
                  >
                    <TableCell className="min-w-[7rem]">
                      <p className="text-sm font-medium leading-snug">{row.medicine.brandName}</p>
                      <p className="text-xs text-muted-foreground leading-snug">
                        {row.medicine.genericName} · {row.medicine.strength}
                      </p>
                    </TableCell>
                    <TableCell className="numeric">{row.quantity}</TableCell>
                    <TableCell className="numeric hidden text-muted-foreground md:table-cell">{row.reservedQuantity}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <span
                        className={cn(
                          'numeric font-medium',
                          row.availableQuantity <= 0 && 'text-destructive',
                          row.availableQuantity > 0 && row.availableQuantity <= 5 && 'text-warning',
                        )}
                      >
                        {row.availableQuantity}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap"><Money value={row.price} /></TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                      {row.expiresAt ? formatDate(row.expiresAt, locale) : '—'}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-0.5 sm:gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('actions.edit')}
                          onClick={() => {
                            setEditing(row);
                            setEditQuantity(String(row.quantity));
                            setEditPrice(row.price);
                          }}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('portal.history')}
                          className="hidden sm:inline-flex"
                          onClick={() => setHistoryId(row.id)}
                        >
                          <History />
                        </Button>
                        <ConfirmDialog
                          trigger={
                            <Button variant="ghost" size="icon" aria-label={t('portal.deleteRow')} className="text-destructive">
                              <Trash2 />
                            </Button>
                          }
                          title={t('portal.deleteRowConfirm')}
                          confirmLabel={t('actions.delete')}
                          onConfirm={async () => {
                            try {
                              await actions.remove.mutateAsync(row.id);
                            } catch (error) {
                              fail(error);
                            }
                          }}
                        />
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

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('actions.edit')}</DialogTitle>
            <DialogDescription>{editing?.medicine.brandName}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Labeled label={t('portal.quantity')} htmlFor="editQuantity">
              <Input id="editQuantity" type="number" min={0} dir="ltr" value={editQuantity} onChange={(event) => setEditQuantity(event.target.value)} />
            </Labeled>
            <Labeled label={t('portal.price')} htmlFor="editPrice">
              <Input id="editPrice" type="number" min={0} step="0.25" dir="ltr" value={editPrice} onChange={(event) => setEditPrice(event.target.value)} />
            </Labeled>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              {t('actions.cancel')}
            </Button>
            <Button
              loading={actions.update.isPending}
              onClick={async () => {
                if (!editing) return;
                try {
                  await actions.update.mutateAsync({
                    id: editing.id,
                    input: { quantity: Number(editQuantity), price: Number(editPrice) },
                  });
                  toast.success(t('portal.save'));
                  setEditing(null);
                } catch (error) {
                  fail(error);
                }
              }}
            >
              {t('actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(historyId)} onOpenChange={(open) => !open && setHistoryId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('portal.history')}</DialogTitle>
          </DialogHeader>
          {history.isLoading && <Skeleton className="h-24 w-full" />}
          {history.isError && <ErrorState error={history.error} onRetry={() => void history.refetch()} />}
          {history.data && history.data.length === 0 && <p className="text-sm text-muted-foreground">{t('portal.noHistory')}</p>}
          {history.data && history.data.length > 0 && (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto">
              {history.data.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span>
                    <Badge variant="outline">{entry.reason}</Badge>
                    <span className="ms-2 text-xs text-muted-foreground">
                      {entry.quantityBefore} → {entry.quantityAfter}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">{formatDateTime(entry.createdAt, locale)}</span>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
