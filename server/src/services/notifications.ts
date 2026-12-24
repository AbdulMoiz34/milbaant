import type { NotificationDTO, Page } from '@milbaant/shared';
import type { Actor } from '../middleware/auth';
import { Notification, type NotificationDoc } from '../models';
import { notFound } from '../utils/errors';
import { iso } from '../utils/misc';

const present = (n: NotificationDoc): NotificationDTO => ({
  id: String(n._id),
  type: n.type,
  title: n.title,
  body: n.body,
  link: n.link ?? null,
  readAt: iso(n.readAt),
  createdAt: iso(n.createdAt)!,
});

export async function listNotifications(actor: Actor, q: { unread?: boolean; page: number; pageSize: number }): Promise<Page<NotificationDTO> & { unread: number }> {
  const mine = { user: actor.user._id };
  const filter = q.unread ? { ...mine, readAt: null } : mine;
  const [rows, total, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip((q.page - 1) * q.pageSize).limit(q.pageSize).lean<NotificationDoc[]>(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ ...mine, readAt: null }),
  ]);
  return { items: rows.map(present), page: q.page, pageSize: q.pageSize, total, unread };
}
export async function markRead(actor: Actor, id: string): Promise<void> {
  const result = await Notification.updateOne({ _id: id, user: actor.user._id }, { $set: { readAt: new Date() } });
  if (!result.matchedCount) throw notFound('This notification');
}
export async function markAllRead(actor: Actor): Promise<void> {
  await Notification.updateMany({ user: actor.user._id, readAt: null }, { $set: { readAt: new Date() } });
}
