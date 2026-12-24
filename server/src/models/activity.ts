import { Schema, Types, model } from 'mongoose';
import { ROLES, type Role } from '@milbaant/shared';
import type { Stamped } from './base';

/** One line in the timeline of a donation or request. */
export interface ActivityEventDoc {
  _id: Types.ObjectId;
  donation?: Types.ObjectId | null;
  request?: Types.ObjectId | null;
  assignment?: Types.ObjectId | null;
  ngo?: Types.ObjectId | null;
  type: string;
  message: string;
  note?: string | null;
  actor?: Types.ObjectId | null;
  actorName?: string | null;
  actorRole: Role | 'system';
  /** Roles that may read this event. Messages never contain household names or addresses. */
  audience: Role[];
  at: Date;
}
const eventSchema = new Schema<ActivityEventDoc>(
  {
    donation: { type: Schema.Types.ObjectId, ref: 'Donation', default: null },
    request: { type: Schema.Types.ObjectId, ref: 'BeneficiaryRequest', default: null },
    assignment: { type: Schema.Types.ObjectId, ref: 'VolunteerAssignment', default: null },
    ngo: { type: Schema.Types.ObjectId, ref: 'NgoProfile', default: null },
    type: { type: String, required: true },
    message: { type: String, required: true },
    note: { type: String, default: null },
    actor: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, default: null },
    actorRole: { type: String, enum: [...ROLES, 'system'], required: true },
    audience: { type: [String], required: true },
    at: { type: Date, required: true },
  },
  { collection: 'activityEvents' },
);
eventSchema.index({ donation: 1, at: 1 });
eventSchema.index({ request: 1, at: 1 });
export const ActivityEvent = model<ActivityEventDoc>('ActivityEvent', eventSchema);

export interface NotificationDoc extends Stamped {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  type: string;
  title: string;
  body: string;
  link?: string | null;
  readAt?: Date | null;
}
const notificationSchema = new Schema<NotificationDoc>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    link: { type: String, default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'notifications' },
);
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, readAt: 1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 86_400 });
export const Notification = model<NotificationDoc>('Notification', notificationSchema);

export interface AuditLogDoc {
  _id: Types.ObjectId;
  actor?: Types.ObjectId | null;
  actorName: string;
  actorRole: Role | 'system';
  action: string;
  entityType: string;
  entityId?: Types.ObjectId | null;
  entityLabel?: string | null;
  details?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
  at: Date;
}
const auditSchema = new Schema<AuditLogDoc>(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, required: true },
    actorRole: { type: String, enum: [...ROLES, 'system'], required: true },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: Schema.Types.ObjectId, default: null },
    entityLabel: { type: String, default: null },
    details: { type: Schema.Types.Mixed, default: null },
    ip: { type: String, default: null },
    userAgent: { type: String, default: null },
    at: { type: Date, required: true },
  },
  { collection: 'auditLogs' },
);
auditSchema.index({ at: -1 });
auditSchema.index({ action: 1, at: -1 });
auditSchema.index({ actor: 1, at: -1 });
auditSchema.index({ entityType: 1, entityId: 1, at: -1 });
export const AuditLog = model<AuditLogDoc>('AuditLog', auditSchema);
