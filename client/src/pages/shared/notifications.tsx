import { Bell } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { NotificationDTO } from '@milbaant/shared';
import { NotificationRow } from '@/components/layout/notifications-menu';
import { Button } from '@/components/ui/button';
import { EmptyState, PageHeader, QueryView } from '@/components/ui/display';
import { Segmented } from '@/components/ui/form';
import { useAllNotifications, useReadAll, useReadNotification } from '@/features/support';

export function NotificationsPage() {
  const [view, setView] = useState<'all' | 'unread'>('all');
  const list = useAllNotifications(view === 'unread');
  const read = useReadNotification();
  const readAll = useReadAll();
  const navigate = useNavigate();
  const unread = list.data?.pages[0]?.unread ?? 0;
  const open = (n: NotificationDTO) => {
    if (!n.readAt) read.mutate(n.id);
    if (n.link) void navigate(n.link);
  };
  return (
    <div className="max-w-3xl">
      <title>Notifications</title>
      <PageHeader
        title="Notifications"
        actions={
          unread > 0 && (
            <Button variant="secondary" loading={readAll.isPending} onClick={() => readAll.mutate()}>
              Mark all as read
            </Button>
          )
        }
      />
      <Segmented label="Which notifications?" value={view} onChange={setView} options={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'New', count: unread || undefined }]} className="mb-4 w-fit" />
      <QueryView query={list}>
        {(data) => {
          const items = data.pages.flatMap((p) => p.items);
          return items.length ? (
            <>
              <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                {items.map((n) => (
                  <li key={n.id}>
                    <NotificationRow n={n} onOpen={open} />
                  </li>
                ))}
              </ul>
              {list.hasNextPage && (
                <Button variant="secondary" className="mt-4" loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
                  Show older
                </Button>
              )}
            </>
          ) : (
            <EmptyState icon={Bell} title={view === 'unread' ? 'You are up to date' : 'Nothing yet'}>
              {view === 'unread' ? 'New notifications appear here.' : 'Updates about donations, requests and deliveries appear here.'}
            </EmptyState>
          );
        }}
      </QueryView>
    </div>
  );
}
