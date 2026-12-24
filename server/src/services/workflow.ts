import type { NotificationDTO, Role, ServerEvents } from '@milbaant/shared';
import { withTransaction } from '../db/connect';
import type { Actor } from '../middleware/auth';
import { ActivityEvent, AuditLog, Notification, type ActivityEventDoc, type AssignmentDoc, type BeneficiaryRequestDoc, type DonationDoc } from '../models';
import { emit, rooms } from '../realtime/socket';
import { iso, oid, type Id } from '../utils/misc';

export interface NewNotification {
  type: string;
  title: string;
  body: string;
  link?: string;
}
type EventInput = Omit<Partial<ActivityEventDoc>, '_id' | 'actor' | 'actorName' | 'actorRole'> &
  Pick<ActivityEventDoc, 'type' | 'message' | 'audience'>;

export const ALL_PARTIES: Role[] = ['donor', 'ngo', 'volunteer', 'beneficiary', 'admin'];

/**
 * Collects what a workflow step causes besides its own data change. Timeline entries,
 * notifications and audit logs are saved in the same transaction. Live messages are
 * sent only after the transaction has succeeded.
 */
export class Effects {
  private outbox: (() => void)[] = [];
  constructor(readonly actor: Actor | null) {}

  send<E extends keyof ServerEvents>(to: string[], event: E, ...args: Parameters<ServerEvents[E]>) {
    this.outbox.push(() => emit(to, event, ...args));
  }

  async notify(users: (Id | string)[], n: NewNotification) {
    const unique = [...new Set(users.map(String))].filter((u) => u !== 'null' && u !== 'undefined');
    if (!unique.length) return;
    const saved = await Notification.insertMany(unique.map((user) => ({ user: oid(user), ...n, link: n.link ?? null })));
    for (const doc of saved) {
      const dto: NotificationDTO = {
        id: String(doc._id),
        type: n.type,
        title: n.title,
        body: n.body,
        link: n.link ?? null,
        readAt: null,
        createdAt: iso(doc.createdAt)!,
      };
      this.send([rooms.user(doc.user)], 'notification:new', dto);
    }
  }

  async timeline(event: EventInput) {
    const user = this.actor?.user;
    await ActivityEvent.create([
      {
        at: new Date(),
        ...event,
        actor: user?._id ?? null,
        // Timelines are read by donors, NGOs and volunteers, so a household is never named in them.
        actorName: user?.role === 'beneficiary' ? null : (this.actor?.ngo?.name ?? user?.name ?? null),
        actorRole: user?.role ?? 'system',
      },
    ]);
  }

  async audit(action: string, entity: { type: string; id?: Id | null; label?: string | null }, details?: Record<string, unknown>) {
    await AuditLog.create([
      {
        actor: this.actor?.user._id ?? null,
        actorName: this.actor?.user.name ?? 'System',
        actorRole: this.actor?.user.role ?? 'system',
        action,
        entityType: entity.type,
        entityId: entity.id ?? null,
        entityLabel: entity.label ?? null,
        details: details ?? null,
        ip: this.actor?.ip ?? null,
        userAgent: this.actor?.userAgent ?? null,
        at: new Date(),
      },
    ]);
  }

  /** Tells every open screen that shows this donation to refresh. Only ids and statuses are sent. */
  donationChanged(d: Pick<DonationDoc, '_id' | 'status' | 'donor' | 'ngo'>, everyNgo = false) {
    const to = [rooms.user(d.donor), rooms.role('admin')];
    if (d.ngo) to.push(rooms.ngo(d.ngo));
    if (everyNgo) to.push(rooms.role('ngo'));
    this.send(to, 'donation:changed', { donationId: String(d._id), status: d.status });
  }
  requestChanged(r: Pick<BeneficiaryRequestDoc, '_id' | 'status' | 'beneficiary' | 'ngo'>, everyNgo = false) {
    const to = [rooms.user(r.beneficiary), rooms.role('admin')];
    if (r.ngo) to.push(rooms.ngo(r.ngo));
    if (everyNgo) to.push(rooms.role('ngo'));
    this.send(to, 'request:changed', { requestId: String(r._id), status: r.status });
  }
  assignmentChanged(a: Pick<AssignmentDoc, '_id' | 'status' | 'volunteer' | 'ngo' | 'donation'>) {
    this.send([rooms.user(a.volunteer), rooms.ngo(a.ngo), rooms.role('admin')], 'assignment:changed', {
      assignmentId: String(a._id),
      status: a.status,
      donationId: String(a.donation),
    });
  }

  flush() {
    for (const send of this.outbox) send();
    this.outbox = [];
  }
}

/** Runs a workflow step as one unit and then delivers its live messages. */
export async function runWorkflow<T>(actor: Actor | null, work: (fx: Effects) => Promise<T>): Promise<T> {
  let fx = new Effects(actor);
  const result = await withTransaction(async () => {
    fx = new Effects(actor);
    return work(fx);
  });
  fx.flush();
  return result;
}
