'use client';

import { Bell, CheckCheck } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { SkeletonList } from '@/components/ui/skeleton';
import { useNotificationActions, useNotifications } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { notificationText } from '@/lib/notifications';
import { formatDateTime } from '@/lib/format/date';
import { cn } from '@/lib/utils';

export default function NotificationsPage() {
  const { t, locale } = useI18n();
  const query = useNotifications({ page: 1 });
  const actions = useNotificationActions();
  const unread = query.data?.meta.unread ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('nav.notifications')}
        title={t('notifications.title')}
        subtitle={t('notifications.subtitle')}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => actions.markAll.mutate()}
            disabled={unread === 0 || actions.markAll.isPending}
          >
            <CheckCheck />
            {t('notifications.markAll')}
          </Button>
        }
      />

      {query.isLoading && <SkeletonList rows={3} />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && query.data.data.length === 0 && (
        <EmptyState title={t('notifications.empty')} icon={<Bell className="size-5" aria-hidden />} />
      )}

      {query.data && query.data.data.length > 0 && (
        <ul className="border-y border-border">
          {query.data.data.map((notification) => {
            const unreadRow = !notification.readAt;
            const copy = notificationText(notification, locale);
            return (
              <li
                key={notification.id}
                className={cn(
                  'relative grid grid-cols-[0.5rem_minmax(0,1fr)_auto] items-start gap-4 border-b border-border py-4 last:border-b-0',
                  unreadRow && 'bg-primary-soft/25',
                )}
              >
                <span
                  aria-hidden
                  className={cn('mt-2 size-1.5 rounded-pill', unreadRow ? 'bg-primary' : 'bg-transparent')}
                />
                <div className="min-w-0">
                  <p className={cn('text-[13.5px]', unreadRow ? 'font-medium' : 'text-foreground/80')}>{copy.title}</p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{copy.body}</p>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    <span className="numeric">{formatDateTime(notification.createdAt, locale)}</span>
                  </p>
                </div>
                {unreadRow ? (
                  <Button variant="ghost" size="sm" onClick={() => actions.markRead.mutate(notification.id)}>
                    {t('notifications.markRead')}
                  </Button>
                ) : (
                  <span className="text-[11px] text-muted-foreground/60">{t('notifications.read')}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
