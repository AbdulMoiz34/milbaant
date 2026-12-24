import type { QueryFilter } from 'mongoose';
import { ACTIVE_DONATION_STATUSES, FAILURE_REASON_LABEL, OPEN_REQUEST_STATUSES, ROLE_LABEL, UNIT_LABEL, type AdminUserDetail, type AuditLogDTO, type Page, type Role, type UserDTO, type UserStatus } from '@milbaant/shared';
import type { Actor } from '../middleware/auth';
import {
  Allocation,
  AuditLog,
  BeneficiaryProfile,
  BeneficiaryRequest,
  Complaint,
  Donation,
  DonorProfile,
  User,
  VolunteerAssignment,
  VolunteerProfile,
  type AllocationDoc,
  type AssignmentDoc,
  type AuditLogDoc,
  type BeneficiaryRequestDoc,
  type DonationDoc,
  type UserDoc,
  type VolunteerProfileDoc,
} from '../models';
import { disconnectUser } from '../realtime/socket';
import { conflict, notFound } from '../utils/errors';
import { escapeRegex, iso, round2, same } from '../utils/misc';
import { catalog } from './catalog';
import { me } from './accounts';
import { presentUser } from './present';
import { loadProfiles } from './session';
import { runWorkflow } from './workflow';

/* ------------------------------------------------------------------ Users */

export interface UserQuery {
  role?: Role;
  status?: UserStatus;
  search?: string;
  page: number;
  pageSize: number;
}
export async function listUsers(q: UserQuery): Promise<Page<UserDTO>> {
  const filter: QueryFilter<UserDoc> = {};
  if (q.role) filter.role = q.role;
  if (q.status) filter.status = q.status;
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: re }, { email: re }, { phone: re }];
  }
  const [rows, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.pageSize).limit(q.pageSize).lean<UserDoc[]>(),
    User.countDocuments(filter),
  ]);
  return { items: rows.map(presentUser), page: q.page, pageSize: q.pageSize, total };
}

export async function getUser(id: string): Promise<AdminUserDetail> {
  const user = await User.findById(id).lean<UserDoc>();
  if (!user) throw notFound('This account');
  const profile = await me({ user, ...(await loadProfiles(user._id, user.role)) });
  const [donations, requests, deliveries, complaints] = await Promise.all([
    Donation.countDocuments({ donor: user._id }),
    BeneficiaryRequest.countDocuments({ beneficiary: user._id }),
    VolunteerAssignment.countDocuments({ volunteer: user._id, status: 'delivered' }),
    Complaint.countDocuments({ raisedBy: user._id }),
  ]);
  return {
    user: presentUser(user),
    ...(profile.donor ? { donor: profile.donor } : {}),
    ...(profile.ngo ? { ngo: profile.ngo } : {}),
    ...(profile.volunteer ? { volunteer: profile.volunteer } : {}),
    ...(profile.beneficiary ? { beneficiary: { householdSize: profile.beneficiary.householdSize, area: profile.beneficiary.area } } : {}),
    activity: { donations, requests, deliveries, complaints },
  };
}

async function assertNotLastAdmin(user: UserDoc) {
  if (user.role === 'admin' && user.status === 'active' && (await User.countDocuments({ role: 'admin', status: 'active' })) <= 1) {
    throw conflict('This is the only active admin. Add another admin first.');
  }
}

export async function setUserStatus(actor: Actor, id: string, status: UserStatus, reason?: string): Promise<UserDTO> {
  const user = await User.findById(id).lean<UserDoc>();
  if (!user) throw notFound('This account');
  if (same(user._id, actor.user._id)) throw conflict('You cannot suspend your own account');
  if (status === 'suspended') {
    await assertNotLastAdmin(user);
    const volunteer = user.role === 'volunteer' ? await VolunteerProfile.findOne({ user: user._id }).lean<VolunteerProfileDoc>() : null;
    if (volunteer?.activeTasks) throw conflict('This volunteer has an active delivery. Ask the NGO to reassign it first.');
  }
  const updated = await runWorkflow(actor, async (fx) => {
    const u = (await User.findByIdAndUpdate(
      id,
      { $set: { status, suspendedReason: status === 'suspended' ? (reason ?? null) : null }, $inc: { tokenVersion: 1 } },
      { returnDocument: 'after' },
    ).lean<UserDoc>())!;
    if (status === 'suspended') await VolunteerProfile.updateOne({ user: u._id }, { $set: { availability: 'offline' } });
    await fx.audit(status === 'suspended' ? 'user.suspended' : 'user.reactivated', { type: 'user', id: u._id, label: u.name }, reason ? { reason } : undefined);
    return u;
  });
  disconnectUser(id);
  return presentUser(updated);
}

export async function setUserRole(actor: Actor, id: string, role: Role): Promise<UserDTO> {
  const user = await User.findById(id).lean<UserDoc>();
  if (!user) throw notFound('This account');
  if (user.role === role) return presentUser(user);
  if (same(user._id, actor.user._id)) throw conflict('You cannot change your own role');
  await assertNotLastAdmin(user);
  if (role === 'ngo' || user.role === 'ngo') throw conflict('NGO accounts belong to a team. Use the NGO team page to add or remove people.');
  if (role === 'beneficiary' && !(await BeneficiaryProfile.exists({ user: id }))) {
    throw conflict('A beneficiary needs a household address. Ask them to register as a beneficiary.');
  }
  // Nobody changes role in the middle of something others depend on.
  const busy =
    (await Donation.exists({ donor: id, status: { $in: ACTIVE_DONATION_STATUSES } })) ||
    (await BeneficiaryRequest.exists({ beneficiary: id, status: { $in: OPEN_REQUEST_STATUSES } })) ||
    (await VolunteerAssignment.exists({ volunteer: id, open: true }));
  if (busy) throw conflict('This account has active donations, requests or deliveries. Finish those first.');

  const updated = await runWorkflow(actor, async (fx) => {
    if (role === 'donor') await DonorProfile.updateOne({ user: id }, { $setOnInsert: { donorType: 'individual' } }, { upsert: true });
    if (role === 'volunteer') await VolunteerProfile.updateOne({ user: id }, { $setOnInsert: { vehicle: 'motorbike', serviceAreas: [] } }, { upsert: true });
    const u = (await User.findByIdAndUpdate(id, { $set: { role }, $inc: { tokenVersion: 1 } }, { returnDocument: 'after' }).lean<UserDoc>())!;
    await fx.audit('user.role_changed', { type: 'user', id: u._id, label: u.name }, { from: ROLE_LABEL[user.role], to: ROLE_LABEL[role] });
    return u;
  });
  disconnectUser(id);
  return presentUser(updated);
}

/* ------------------------------------------------------------------ Audit log */

export interface AuditQuery {
  action?: string;
  entityType?: string;
  search?: string;
  from?: Date;
  to?: Date;
  page: number;
  pageSize: number;
}
export async function listAuditLogs(q: AuditQuery): Promise<Page<AuditLogDTO>> {
  const filter: QueryFilter<AuditLogDoc> = {};
  if (q.action) filter.action = new RegExp(`^${escapeRegex(q.action)}`);
  if (q.entityType) filter.entityType = q.entityType;
  if (q.from || q.to) filter.at = { ...(q.from ? { $gte: q.from } : {}), ...(q.to ? { $lte: q.to } : {}) };
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ actorName: re }, { entityLabel: re }, { action: re }];
  }
  const [rows, total] = await Promise.all([
    AuditLog.find(filter).sort({ at: -1, _id: -1 }).skip((q.page - 1) * q.pageSize).limit(q.pageSize).lean<AuditLogDoc[]>(),
    AuditLog.countDocuments(filter),
  ]);
  return {
    items: rows.map((l) => ({
      id: String(l._id),
      action: l.action,
      actor: { id: l.actor ? String(l.actor) : null, name: l.actorName, role: l.actorRole },
      entity: { type: l.entityType, id: l.entityId ? String(l.entityId) : null, label: l.entityLabel ?? null },
      details: l.details ?? null,
      ip: l.ip ?? null,
      at: iso(l.at)!,
    })),
    page: q.page,
    pageSize: q.pageSize,
    total,
  };
}

/* ------------------------------------------------------------------ CSV export */

export type ExportKind = 'donations' | 'requests' | 'deliveries';

function csv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    let s = v == null ? '' : String(v);
    // Spreadsheet programs run cells that start with these characters as formulas.
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // The byte order mark lets Excel read Urdu text correctly.
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** Exports never include household names, phone numbers or addresses. */
export async function exportCsv(actor: Actor, kind: ExportKind, from: Date, to: Date): Promise<string> {
  const c = await catalog();
  const area = (id: unknown) => c.areas.get(String(id))?.name ?? '';
  const category = (id: unknown) => c.categories.get(String(id))?.name ?? '';
  const range = { createdAt: { $gte: from, $lte: to } };
  let rows: (string | number | null | undefined)[][];
  if (kind === 'donations') {
    const list = await Donation.find(range).sort({ createdAt: 1 }).limit(20_000).lean<DonationDoc[]>();
    rows = [
      ['Code', 'Item', 'Category', 'Quantity', 'Unit', 'Given out', 'Area', 'Status', 'Posted', 'Accepted', 'Picked up', 'Closed', 'Close reason', 'Demo data'],
      ...list.map((d) => [d.code, d.title, category(d.category), d.quantity.amount, UNIT_LABEL[d.quantity.unit].many, round2(d.allocatedAmount), area(d.pickup.area), d.status, iso(d.createdAt), iso(d.acceptedAt), iso(d.pickedUpAt), iso(d.closedAt), d.closedReason, d.isDemo ? 'yes' : 'no']),
    ];
  } else if (kind === 'requests') {
    const list = await BeneficiaryRequest.find(range).sort({ createdAt: 1 }).limit(20_000).lean<BeneficiaryRequestDoc[]>();
    rows = [
      ['Code', 'Category', 'Quantity', 'Unit', 'People', 'Urgency', 'Area', 'Status', 'Requested', 'Approved', 'Received', 'Demo data'],
      ...list.map((r) => [r.code, category(r.category), r.quantity.amount, UNIT_LABEL[r.quantity.unit].many, r.people, r.urgency, area(r.area), r.status, iso(r.createdAt), iso(r.approvedAt), iso(r.receivedAt), r.isDemo ? 'yes' : 'no']),
    ];
  } else {
    const list = await VolunteerAssignment.find(range).sort({ createdAt: 1 }).limit(20_000).lean<AssignmentDoc[]>();
    const allocations = await Allocation.find({ _id: { $in: list.map((a) => a.allocation) } }).lean<AllocationDoc[]>();
    const volunteers = await User.find({ _id: { $in: list.map((a) => a.volunteer) } }).select('name').lean<UserDoc[]>();
    rows = [
      ['Code', 'Volunteer', 'Quantity', 'Unit', 'People', 'Status', 'Assigned', 'Accepted', 'Picked up', 'Delivered', 'Confirmed by household', 'Verified by NGO', 'Failure reason', 'Demo data'],
      ...list.map((a) => {
        const al = allocations.find((x) => same(x._id, a.allocation));
        return [a.code, volunteers.find((v) => same(v._id, a.volunteer))?.name, al?.amount, al ? UNIT_LABEL[al.unit].many : '', al?.people, a.status, iso(a.createdAt), iso(a.acceptedAt), iso(a.pickedUpAt), iso(a.deliveredAt), iso(al?.beneficiaryConfirmedAt), iso(al?.ngoVerifiedAt), a.failureReason ? FAILURE_REASON_LABEL[a.failureReason] : '', a.isDemo ? 'yes' : 'no'];
      }),
    ];
  }
  await runWorkflow(actor, (fx) => fx.audit('report.exported', { type: 'report', label: kind }, { rows: rows.length - 1 }));
  return csv(rows);
}
