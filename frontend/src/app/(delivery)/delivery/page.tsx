'use client';

import { MapPin, Package, Phone, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Money } from '@/components/common/money';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SkeletonList } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api/base';
import type { CourierDeliveryTask } from '@/lib/api/types';
import { useDeliveryActions, useDeliveryTasks } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import { formatDateTime } from '@/lib/format/date';

/** One delivery leg: where to collect it, where to take it, one button forward. */
function TaskCard({
  task,
  onClaim,
  onPickup,
  onDeliver,
  busy,
}: {
  task: CourierDeliveryTask;
  onClaim?: () => void;
  onPickup?: () => void;
  onDeliver?: () => void;
  busy: boolean;
}) {
  const { t, locale } = useI18n();
  const address = task.address;
  const mapsHref = address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address.latitude},${address.longitude}`)}`
    : null;

  return (
    <li className="rounded-lg bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[13.5px] font-medium">
            <span className="numeric" dir="ltr">
              {task.orderNumber}
            </span>
            <Badge variant="secondary">
              {t(`delivery.status.${task.status}` as DictKey)}
            </Badge>
          </p>
          <p className="mt-1 text-[12px] text-muted-foreground">
            {formatDateTime(task.placedAt, locale)} · <span className="numeric">{task.itemCount}</span> {t('delivery.items')} ·{' '}
            <Money value={task.total} />
          </p>
        </div>
        <span className="text-[12px] text-muted-foreground">{task.pharmacy?.city ?? ''}</span>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="micro-label">{t('delivery.from')}</dt>
          <dd className="mt-1 flex items-start gap-2 text-[13px]">
            <Package className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0">
              <span className="block truncate">{task.pharmacy?.name ?? '—'}</span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                {[task.pharmacy?.district, task.pharmacy?.city].filter(Boolean).join(' · ')}
              </span>
            </span>
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="micro-label">{t('delivery.to')}</dt>
          <dd className="mt-1 flex items-start gap-2 text-[13px]">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0">
              <span className="block">{address ? `${address.line1}${address.district ? ` · ${address.district}` : ''}` : '—'}</span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                {address ? `${address.city} · ${address.recipientName}` : ''}
              </span>
            </span>
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {address && (
          <Button asChild variant="ghost" size="sm">
            <a href={`tel:${address.phone}`}>
              <Phone />
              {t('delivery.callPatient')}
            </a>
          </Button>
        )}
        {mapsHref && (
          <Button asChild variant="ghost" size="sm">
            <a href={mapsHref} target="_blank" rel="noreferrer">
              <MapPin />
              {t('delivery.openMaps')}
            </a>
          </Button>
        )}
        {task.estimatedMinutes ? (
          <span className="text-[12px] text-muted-foreground">
            {t('delivery.eta')}: {t('delivery.minutes', { n: task.estimatedMinutes })}
          </span>
        ) : null}

        <span className="ms-auto flex flex-wrap items-center gap-2">
          {onClaim && (
            <Button size="sm" loading={busy} onClick={onClaim}>
              {t('delivery.claim')}
            </Button>
          )}
          {onPickup && (
            <Button size="sm" variant="outline" loading={busy} onClick={onPickup}>
              {t('delivery.pickup')}
            </Button>
          )}
          {onDeliver && (
            <ConfirmDialog
              trigger={
                <Button size="sm" loading={busy}>
                  {t('delivery.deliver')}
                </Button>
              }
              title={t('delivery.confirmDeliverTitle')}
              description={t('delivery.confirmDeliverBody')}
              confirmLabel={t('delivery.deliver')}
              destructive={false}
              onConfirm={onDeliver}
              pending={busy}
            />
          )}
        </span>
      </div>
    </li>
  );
}

/** The one leg the courier should do next, with nothing else competing for the tap. */
function NextStop({
  task,
  onPickup,
  onDeliver,
  busy,
}: {
  task: CourierDeliveryTask;
  onPickup?: () => void;
  onDeliver?: () => void;
  busy: boolean;
}) {
  const { t } = useI18n();
  const address = task.address;
  const mapsHref = address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address.latitude},${address.longitude}`)}`
    : null;

  return (
    <section aria-labelledby="next-stop-heading" className="rounded-lg bg-card p-4 shadow-sm ring-1 ring-primary/20 sm:p-5">
      <p className="eyebrow">{t('delivery.nextStop')}</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id="next-stop-heading" className="numeric text-[17px] font-semibold" dir="ltr">
          {task.orderNumber}
        </h2>
        <Badge variant="secondary">{t(`delivery.status.${task.status}` as DictKey)}</Badge>
      </div>
      <p className="mt-2 text-[12.5px] leading-relaxed text-foreground/80">{task.pharmacy?.name ?? '—'}</p>
      {/* What the courier needs before knocking: how much to collect, how many
          items, and who is on the other side of the door. */}
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-foreground/80">
        <span className="numeric">{task.itemCount}</span> {t('delivery.items')}
        <span aria-hidden className="text-muted-foreground/50">·</span>
        <Money value={task.total} strong />
        {address?.recipientName ? (
          <>
            <span aria-hidden className="text-muted-foreground/50">·</span>
            <span>{address.recipientName}</span>
          </>
        ) : null}
      </p>
      {address && (
        <p className="text-[12.5px] leading-relaxed text-foreground/80">
          {address.line1}
          {address.district ? ` · ${address.district}` : ''}
        </p>
      )}
      <p className="mt-1 text-[11.5px] text-muted-foreground">
        {task.estimatedMinutes ? `${t('delivery.eta')}: ${t('delivery.minutes', { n: task.estimatedMinutes })} · ` : ''}
        {t('delivery.nextStopHint')}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {address && (
          <Button asChild variant="outline">
            <a href={`tel:${address.phone}`}>
              <Phone />
              {t('delivery.callPatient')}
            </a>
          </Button>
        )}
        {mapsHref && (
          <Button asChild variant="outline">
            <a href={mapsHref} target="_blank" rel="noreferrer">
              <MapPin />
              {t('delivery.openMaps')}
            </a>
          </Button>
        )}
      </div>

      {onPickup && (
        <Button className="mt-2 w-full" size="lg" loading={busy} onClick={onPickup}>
          {t('delivery.pickup')}
        </Button>
      )}
      {onDeliver && (
        <ConfirmDialog
          trigger={
            <Button className="mt-2 w-full" size="lg" loading={busy}>
              {t('delivery.deliver')}
            </Button>
          }
          title={t('delivery.confirmDeliverTitle')}
          description={t('delivery.confirmDeliverBody')}
          confirmLabel={t('delivery.deliver')}
          destructive={false}
          onConfirm={onDeliver}
          pending={busy}
        />
      )}
    </section>
  );
}

export default function DeliveryPage() {
  const { t } = useI18n();
  const board = useDeliveryTasks();
  const actions = useDeliveryActions();
  const busy = actions.claim.isPending || actions.pickup.isPending || actions.deliver.isPending;

  const run = async (work: Promise<unknown>, message: string) => {
    try {
      await work;
      toast.success(message);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  };

  const counts = board.data?.counts;
  const nextTask = board.data?.assigned[0] ?? null;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('nav.deliveries')}
        titleClassName="title-2"
        title={t('delivery.title')}
        subtitle={t('delivery.subtitle')}
      />

      {board.isLoading && <SkeletonList rows={3} />}
      {board.isError && <ErrorState error={board.error} onRetry={() => void board.refetch()} />}

      {nextTask && (
        <NextStop
          task={nextTask}
          busy={busy}
          onPickup={
            nextTask.status === 'ASSIGNED' || nextTask.status === 'PENDING'
              ? () => void run(actions.pickup.mutateAsync(nextTask.id), t('delivery.pickedUp'))
              : undefined
          }
          onDeliver={() => void run(actions.deliver.mutateAsync(nextTask.id), t('delivery.delivered'))}
        />
      )}

      {board.data && (
        <>
          <section aria-labelledby="assigned-heading">
            <div className="flex items-end justify-between gap-4">
              <h2 id="assigned-heading" className="title-2 flex items-center gap-2">
                <Truck className="size-4 text-primary" aria-hidden />
                {t('delivery.assigned')}
              </h2>
              <span className="numeric text-[12.5px] text-muted-foreground">{counts?.assigned ?? 0}</span>
            </div>
            {board.data.assigned.length === 0 ? (
              <EmptyState className="mt-4" title={t('delivery.emptyAssigned')} body={t('delivery.emptyAssignedHint')} />
            ) : (
              <ul className="mt-4 space-y-3">
                {board.data.assigned.filter((task) => task.id !== nextTask?.id).map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    busy={busy}
                    onPickup={
                      task.status === 'ASSIGNED' || task.status === 'PENDING'
                        ? () => void run(actions.pickup.mutateAsync(task.id), t('delivery.pickedUp'))
                        : undefined
                    }
                    onDeliver={() => void run(actions.deliver.mutateAsync(task.id), t('delivery.delivered'))}
                  />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="available-heading">
            <div className="flex items-end justify-between gap-4">
              <h2 id="available-heading" className="title-2">
                {t('delivery.available')}
              </h2>
              <span className="numeric text-[12.5px] text-muted-foreground">{counts?.available ?? 0}</span>
            </div>
            {board.data.available.length === 0 ? (
              <EmptyState className="mt-4" title={t('delivery.emptyAvailable')} body={t('delivery.emptyAvailableHint')} />
            ) : (
              <ul className="mt-4 space-y-3">
                {board.data.available.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    busy={busy}
                    onClaim={() => void run(actions.claim.mutateAsync(task.id), t('delivery.claimed'))}
                  />
                ))}
              </ul>
            )}
          </section>

          {board.data.delivered.length > 0 && (
            <section aria-labelledby="delivered-heading">
              <div className="flex items-end justify-between gap-4">
                <h2 id="delivered-heading" className="title-2">
                  {t('delivery.deliveredSection')}
                </h2>
                <span className="numeric text-[12.5px] text-muted-foreground">{counts?.delivered ?? 0}</span>
              </div>
              <ul className="mt-4 space-y-3">
                {board.data.delivered.map((task) => (
                  <TaskCard key={task.id} task={task} busy={false} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
