import { Bell } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { NotificationDTO } from '@milbaant/shared';
import { Button, IconButton } from '@/components/ui/button';
import { QueryView } from '@/components/ui/display';
import { Popover } from '@/components/ui/overlay';
import { useNotifications, useReadAll, useReadNotification } from '@/features/support';
import { cn } from '@/lib/cn';
import { formatAgo } from '@/lib/format';

export function NotificationRow({ n, onOpen }: { n: NotificationDTO; onOpen: (n: NotificationDTO) => void }) {
  return (
    <button type="button" onClick={() => onOpen(n)} className="grid w-full grid-cols-[0.6rem_1fr] gap-x-3 px-4 py-3 text-left transition-colors hover:bg-paper focus-visible:outline-offset-[-3px]">
      <span aria-hidden className={cn('mt-2 size-2 rounded-full', n.readAt ? 'bg-transparent' : 'bg-accent-500')} />
      <span>
        <span className={cn('block text-sm', n.readAt ? 'font-medium' : 'font-bold')}>
          {n.title}
          {!n.readAt && <span className="sr-only"> (new)</span>}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-sm text-ink-700">{n.body}</span>
        <span className="mt-0.5 block text-xs text-ink-500">{formatAgo(n.createdAt)}</span>
      </span>
    </button>
  );
}

export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const query = useNotifications();
  const read = useReadNotification();
  const readAll = useReadAll();
  const navigate = useNavigate();
  const unread = query.data?.unread ?? 0;
  const openItem = (n: NotificationDTO) => {
    setOpen(false);
    if (!n.readAt) read.mutate(n.id);
    if (n.link) void navigate(n.link);
  };
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      label="Notifications"
      trigger={
        <IconButton label={unread ? `Notifications, ${unread} new` : 'Notifications'}>
          <Bell aria-hidden />
          {unread > 0 && (
            <span aria-hidden className="absolute top-1 right-1 grid min-w-4.5 place-items-center rounded-full bg-accent-500 px-1 text-[0.6875rem] leading-4.5 font-bold text-brand-950">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </IconButton>
      }
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <p className="font-bold">Notifications</p>
        {unread > 0 && (
          <Button variant="quiet" size="sm" loading={readAll.isPending} onClick={() => readAll.mutate()}>
            Mark all as read
          </Button>
        )}
      </div>
      <div className="max-h-[60dvh] overflow-y-auto">
        <QueryView query={query}>
          {(page) =>
            page.items.length ? (
              <ul className="divide-y divide-line">
                {page.items.map((n) => (
                  <li key={n.id}>
                    <NotificationRow n={n} onOpen={openItem} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-8 text-center text-sm text-ink-500">Nothing yet. Updates about your donations and deliveries appear here.</p>
            )
          }
        </QueryView>
      </div>
      <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-sm font-semibold text-brand-800 hover:bg-paper">
        See all notifications
      </Link>
    </Popover>
  );
}
