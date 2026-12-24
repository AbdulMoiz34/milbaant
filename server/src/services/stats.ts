/** Every figure here is counted from real records. Nothing is estimated. */
import { DateTime } from 'luxon';
import type { Types } from 'mongoose';
import {
  ACTIVE_DONATION_STATUSES,
  BRAND,
  DONATION_STATUSES,
  FAILURE_REASON_LABEL,
  type AdminOverview,
  type AdminReport,
  type DonationStatus,
  type DonorOverview,
  type FailureReason,
  type NgoImpact,
  type NgoOverview,
  type PipelineStage,
  type PublicImpact,
  type Role,
  type Unit,
} from '@milbaant/shared';
import type { Actor, NgoActor } from '../middleware/auth';
import {
  Allocation,
  BeneficiaryRequest,
  Complaint,
  Donation,
  NgoProfile,
  User,
  VolunteerAssignment,
  VolunteerProfile,
  type AllocationDoc,
  type ComplaintDoc,
  type DonationDoc,
  type NgoProfileDoc,
  type VolunteerProfileDoc,
} from '../models';
import { iso, median, round2, same } from '../utils/misc';
import { catalog } from './catalog';
import { availableFilter } from './donations';
import { pipelineStage, presentDonations } from './present';
import { openRequestFilter } from './requests';

const ZONE = BRAND.timeZone;
type Id = Types.ObjectId;

/** Homes reached: each household counts once, however many deliveries it received. */
async function householdsReached(match: Record<string, unknown>): Promise<{ households: number; people: number }> {
  const [row] = await Allocation.aggregate<{ households: number; people: number }>([
    { $match: { ...match, status: 'completed' } },
    { $group: { _id: '$beneficiary', people: { $max: '$people' } } },
    { $group: { _id: null, households: { $sum: 1 }, people: { $sum: '$people' } } },
  ]);
  return { households: row?.households ?? 0, people: row?.people ?? 0 };
}

export async function publicImpact(): Promise<PublicImpact> {
  const [completedDeliveries, reach, verifiedNgos, verifiedVolunteers, activeDonations, demo] = await Promise.all([
    Allocation.countDocuments({ status: 'completed' }),
    householdsReached({}),
    NgoProfile.countDocuments({ verificationStatus: 'verified' }),
    VolunteerProfile.countDocuments({ verificationStatus: 'verified' }),
    Donation.countDocuments({ status: { $in: ACTIVE_DONATION_STATUSES } }),
    Allocation.exists({ status: 'completed', isDemo: true }),
  ]);
  return {
    completedDeliveries,
    householdsHelped: reach.households,
    peopleReached: reach.people,
    verifiedNgos,
    verifiedVolunteers,
    activeDonations,
    includesDemoData: Boolean(demo),
  };
}

export async function donorOverview(actor: Actor): Promise<DonorOverview> {
  const donor = actor.user._id;
  const [active, completed, cancelled, activeRows, recentRows, donationIds] = await Promise.all([
    Donation.countDocuments({ donor, status: { $in: ACTIVE_DONATION_STATUSES } }),
    Donation.countDocuments({ donor, status: 'completed' }),
    Donation.countDocuments({ donor, status: { $in: ['cancelled', 'expired', 'failed'] } }),
    Donation.find({ donor, status: { $in: ACTIVE_DONATION_STATUSES } }).sort({ createdAt: -1 }).limit(5).lean<DonationDoc[]>(),
    Donation.find({ donor, status: { $nin: ACTIVE_DONATION_STATUSES } }).sort({ closedAt: -1 }).limit(5).lean<DonationDoc[]>(),
    Donation.distinct('_id', { donor }),
  ]);
  const reach = await householdsReached({ donation: { $in: donationIds } });
  return {
    counts: { active, completed, cancelled, householdsHelped: reach.households },
    active: await presentDonations(actor, activeRows),
    recent: await presentDonations(actor, recentRows),
  };
}

export async function ngoOverview(actor: NgoActor): Promise<NgoOverview> {
  const ngo = actor.ngo;
  const verified = ngo.verificationStatus === 'verified';
  const [available, byStatus, openRequests, myRequests, volunteers, activeDeliveries, allocations] = await Promise.all([
    verified ? Donation.find(availableFilter(ngo)).limit(500).lean<DonationDoc[]>() : Promise.resolve([] as DonationDoc[]),
    Donation.aggregate<{ _id: DonationStatus; n: number }>([{ $match: { ngo: ngo._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    verified ? BeneficiaryRequest.countDocuments(openRequestFilter(ngo)) : 0,
    BeneficiaryRequest.countDocuments({ ngo: ngo._id, status: { $in: ['in_review', 'approved'] } }),
    VolunteerProfile.find({ ngo: ngo._id }).select('availability verificationStatus').lean<VolunteerProfileDoc[]>(),
    VolunteerAssignment.countDocuments({ ngo: ngo._id, open: true }),
    Allocation.find({ ngo: ngo._id, status: { $in: ['allocated', 'failed', 'delivered'] } }).sort({ updatedAt: 1 }).limit(20).lean<AllocationDoc[]>(),
  ]);
  const count = (...statuses: DonationStatus[]) => byStatus.filter((s) => statuses.includes(s._id)).reduce((sum, s) => sum + s.n, 0);
  const fresh = available.filter((d) => pipelineStage(d, ngo._id) === 'new').length;
  const pipeline: Record<PipelineStage, number> = {
    new: fresh,
    review: available.length - fresh,
    accepted: count('accepted', 'allocated'),
    volunteer_assigned: count('assigned'),
    pickup: count('picked_up'),
    delivery: count('in_transit', 'delivered'),
    completed: count('completed'),
  };

  const needsAction: NgoOverview['needsAction'] = [];
  const [unmatched, donations] = await Promise.all([
    Donation.find({ ngo: ngo._id, status: { $in: ['accepted', 'allocated', 'assigned'] } }).sort({ 'pickup.windowEnd': 1 }).limit(30).lean<DonationDoc[]>(),
    Donation.find({ _id: { $in: allocations.map((a) => a.donation) } }).select('code title').lean<DonationDoc[]>(),
  ]);
  for (const a of allocations) {
    const d = donations.find((x) => same(x._id, a.donation));
    if (!d) continue;
    const link = `/ngo/donations/${String(d._id)}`;
    const home = `household of ${a.people}`;
    if (a.status === 'failed') needsAction.push({ id: String(a._id), kind: 'failed', title: `Delivery problem: ${d.title}`, detail: `Assign another volunteer for the ${home}, or release the match`, link });
    if (a.status === 'allocated') needsAction.push({ id: String(a._id), kind: 'assign', title: `Choose a volunteer: ${d.title}`, detail: `Matched with a ${home}`, link });
    if (a.status === 'delivered') needsAction.push({ id: String(a._id), kind: 'verify', title: `Check a delivery: ${d.title}`, detail: a.issueReported ? 'The household reported a problem' : a.beneficiaryConfirmedAt ? 'Confirmed by the household, waiting for you' : 'Waiting for the household to confirm', link });
  }
  for (const d of unmatched) {
    if (round2(d.quantity.amount - d.allocatedAmount) > 0) {
      needsAction.push({ id: String(d._id), kind: 'allocate', title: `Match with a household: ${d.title}`, detail: `${d.code} still has food to give out`, link: `/ngo/donations/${String(d._id)}` });
    }
  }
  const order = { failed: 0, assign: 1, allocate: 2, verify: 3, question: 4 };
  needsAction.sort((a, b) => order[a.kind] - order[b.kind]);

  const urgent = (await presentDonations(actor, available))
    .sort((a, b) => new Date(a.pickup.windowEnd).getTime() - new Date(b.pickup.windowEnd).getTime())
    .slice(0, 5);
  return {
    pipeline,
    urgent,
    needsAction: needsAction.slice(0, 8),
    requests: { open: openRequests, mine: myRequests },
    volunteers: {
      available: volunteers.filter((v) => v.verificationStatus === 'verified' && v.availability === 'available').length,
      total: volunteers.filter((v) => v.verificationStatus === 'verified').length,
      pending: volunteers.filter((v) => v.verificationStatus === 'pending').length,
    },
    activeDeliveries,
  };
}

/* ------------------------------------------------------------------ Shared building blocks for charts */

function weekStarts(from: DateTime, to: DateTime): string[] {
  const weeks: string[] = [];
  for (let w = from.startOf('week'); w <= to; w = w.plus({ weeks: 1 })) weeks.push(w.toISODate()!);
  return weeks;
}
const weekOf = (d: Date) => DateTime.fromJSDate(d, { zone: ZONE }).startOf('week').toISODate()!;
const dayOf = (d: Date) => DateTime.fromJSDate(d, { zone: ZONE }).toISODate()!;

async function deliveredAmounts(match: Record<string, unknown>): Promise<{ unit: Unit; amount: number }[]> {
  const rows = await Allocation.aggregate<{ _id: Unit; amount: number }>([
    { $match: { ...match, status: 'completed' } },
    { $group: { _id: '$unit', amount: { $sum: '$amount' } } },
    { $sort: { amount: -1 } },
  ]);
  return rows.map((r) => ({ unit: r._id, amount: round2(r.amount) }));
}

export async function ngoImpact(actor: NgoActor): Promise<NgoImpact> {
  const ngo = actor.ngo._id;
  const now = DateTime.now().setZone(ZONE);
  const from = now.minus({ weeks: 7 }).startOf('week');
  const [completedDonations, completed, failedDeliveries, reach, delivered, c, done] = await Promise.all([
    Donation.countDocuments({ ngo, status: 'completed' }),
    Allocation.find({ ngo, status: 'completed' }).select('completedAt donation').lean<AllocationDoc[]>(),
    VolunteerAssignment.countDocuments({ ngo, status: 'failed' }),
    householdsReached({ ngo }),
    deliveredAmounts({ ngo }),
    catalog(),
    VolunteerAssignment.find({ ngo, status: 'delivered' }).select('donation deliveredAt').lean<{ donation: Id; deliveredAt: Date }[]>(),
  ]);
  const donations = await Donation.find({ _id: { $in: [...completed.map((a) => a.donation), ...done.map((a) => a.donation)] } })
    .select('category createdAt')
    .lean<DonationDoc[]>();
  const find = (id: Id) => donations.find((d) => same(d._id, id));
  const byCategory = new Map<string, number>();
  for (const a of completed) {
    const name = c.categories.get(String(find(a.donation)?.category))?.name ?? 'Other';
    byCategory.set(name, (byCategory.get(name) ?? 0) + 1);
  }
  const hours = done.flatMap((a) => {
    const d = find(a.donation);
    return d && a.deliveredAt ? [(a.deliveredAt.getTime() - d.createdAt.getTime()) / 3_600_000] : [];
  });
  const hoursToDeliver = median(hours);
  return {
    completedDonations,
    completedDeliveries: completed.length,
    householdsHelped: reach.households,
    peopleReached: reach.people,
    failedDeliveries,
    medianHoursToDeliver: hoursToDeliver === null ? null : Math.round(hoursToDeliver * 10) / 10,
    byCategory: [...byCategory].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    byWeek: weekStarts(from, now).map((week) => ({ week, deliveries: completed.filter((a) => a.completedAt && weekOf(a.completedAt) === week).length })),
    delivered,
  };
}

/* ------------------------------------------------------------------ Admin */

export async function adminOverview(): Promise<AdminOverview> {
  const now = DateTime.now().setZone(ZONE);
  const since = now.minus({ days: 13 }).startOf('day');
  const waitingSince = new Date(Date.now() - 2 * 3_600_000);
  const [roles, statuses, completedDeliveries, failedDeliveries, pendingNgos, pendingVolunteers, pendingRequests, openComplaints, recent, problems, complaints, stuck, demo] =
    await Promise.all([
      User.aggregate<{ _id: Role; n: number }>([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
      Donation.aggregate<{ _id: DonationStatus; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      Allocation.countDocuments({ status: 'completed' }),
      VolunteerAssignment.countDocuments({ status: 'failed' }),
      NgoProfile.find({ verificationStatus: 'pending' }).sort({ createdAt: 1 }).lean<NgoProfileDoc[]>(),
      VolunteerProfile.countDocuments({ verificationStatus: 'pending' }),
      BeneficiaryRequest.countDocuments({ status: { $in: ['submitted', 'in_review'] } }),
      Complaint.countDocuments({ status: { $in: ['open', 'in_review'] } }),
      Donation.find({ $or: [{ createdAt: { $gte: since.toJSDate() } }, { completedAt: { $gte: since.toJSDate() } }] })
        .select('createdAt completedAt')
        .lean<DonationDoc[]>(),
      Donation.find({ issue: { $ne: null }, status: { $in: ACTIVE_DONATION_STATUSES } }).sort({ 'issue.at': -1 }).limit(5).lean<DonationDoc[]>(),
      Complaint.find({ status: 'open' }).sort({ createdAt: 1 }).limit(5).lean<ComplaintDoc[]>(),
      Donation.find({ status: 'submitted', createdAt: { $lte: waitingSince } }).sort({ 'pickup.windowEnd': 1 }).limit(5).lean<DonationDoc[]>(),
      User.exists({ isDemo: true }),
    ]);
  const role = (r: Role) => roles.find((x) => x._id === r)?.n ?? 0;
  const status = (...s: DonationStatus[]) => statuses.filter((x) => s.includes(x._id)).reduce((sum, x) => sum + x.n, 0);
  const ngoTotal = await NgoProfile.countDocuments();

  const attention: AdminOverview['attention'] = [
    ...problems.map((d) => ({ id: `issue-${String(d._id)}`, kind: 'delivery', title: `Delivery problem: ${d.title}`, detail: d.issue!.message, link: `/admin/donations/${String(d._id)}`, at: iso(d.issue!.at)! })),
    ...complaints.map((c) => ({ id: `complaint-${String(c._id)}`, kind: 'complaint', title: c.subject, detail: c.description.slice(0, 120), link: `/admin/complaints/${String(c._id)}`, at: iso(c.createdAt)! })),
    ...pendingNgos.slice(0, 5).map((n) => ({ id: `ngo-${String(n._id)}`, kind: 'verification', title: `Verify ${n.name}`, detail: `Registration number ${n.registrationNumber}`, link: `/admin/verifications/ngos/${String(n._id)}`, at: iso(n.createdAt)! })),
    ...stuck.map((d) => ({ id: `stuck-${String(d._id)}`, kind: 'waiting', title: `No NGO yet: ${d.title}`, detail: `${d.code} has been waiting since it was posted`, link: `/admin/donations/${String(d._id)}`, at: iso(d.createdAt)! })),
  ];

  const days = Array.from({ length: 14 }, (_, i) => since.plus({ days: i }).toISODate()!);
  return {
    totals: {
      donors: role('donor'),
      ngos: ngoTotal,
      volunteers: role('volunteer'),
      beneficiaries: role('beneficiary'),
      donations: status(...DONATION_STATUSES),
      activeDonations: status(...ACTIVE_DONATION_STATUSES),
      completedDeliveries,
      cancelledDonations: status('cancelled'),
      failedDonations: status('failed'),
      expiredDonations: status('expired'),
      failedDeliveries,
    },
    pending: { ngos: pendingNgos.length, volunteers: pendingVolunteers, requests: pendingRequests, complaints: openComplaints },
    donationsByDay: days.map((day) => ({
      day,
      posted: recent.filter((d) => dayOf(d.createdAt) === day).length,
      completed: recent.filter((d) => d.completedAt && dayOf(d.completedAt) === day).length,
    })),
    statusBreakdown: DONATION_STATUSES.map((s) => ({ status: s, count: status(s) })).filter((s) => s.count > 0),
    attention: attention.slice(0, 10),
    includesDemoData: Boolean(demo),
  };
}

export async function adminReport(from: Date, to: Date): Promise<AdminReport> {
  const range = { $gte: from, $lte: to };
  const [posted, requests, c, ngos, assignments, delivered] = await Promise.all([
    Donation.find({ $or: [{ createdAt: range }, { acceptedAt: range }, { closedAt: range }] }).lean<DonationDoc[]>(),
    BeneficiaryRequest.find({ $or: [{ createdAt: range }, { approvedAt: range }, { receivedAt: range }, { updatedAt: range, status: 'rejected' }] })
      .select('createdAt approvedAt receivedAt updatedAt status area')
      .lean<{ createdAt: Date; approvedAt?: Date; receivedAt?: Date; updatedAt: Date; status: string; area: Id }[]>(),
    catalog(),
    NgoProfile.find().select('name').lean<NgoProfileDoc[]>(),
    VolunteerAssignment.find({ $or: [{ deliveredAt: range }, { updatedAt: range, status: 'failed' }] })
      .select('ngo status failureReason pickedUpAt deliveredAt')
      .lean<{ ngo: Id; status: string; failureReason?: FailureReason; pickedUpAt?: Date; deliveredAt?: Date }[]>(),
    deliveredAmounts({ completedAt: range }),
  ]);
  const within = (d?: Date | null) => Boolean(d && d >= from && d <= to);
  const created = posted.filter((d) => within(d.createdAt));
  const accepted = posted.filter((d) => within(d.acceptedAt));
  const closed = (s: DonationStatus) => posted.filter((d) => d.status === s && within(d.closedAt));
  const completed = closed('completed');
  const minutes = (a?: Date | null, b?: Date | null) => (a && b ? [(b.getTime() - a.getTime()) / 60_000] : []);
  const rounded = (values: number[]) => {
    const m = median(values);
    return m === null ? null : Math.round(m);
  };
  const failed = assignments.filter((a) => a.status === 'failed');
  const reasons = new Map<FailureReason, number>();
  for (const a of failed) {
    const reason = a.failureReason ?? 'other';
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  const start = DateTime.fromJSDate(from, { zone: ZONE });
  const end = DateTime.fromJSDate(to, { zone: ZONE });
  return {
    range: { from: from.toISOString(), to: to.toISOString() },
    donations: {
      posted: created.length,
      accepted: accepted.length,
      completed: completed.length,
      cancelled: closed('cancelled').length,
      expired: closed('expired').length,
      failed: closed('failed').length,
    },
    requests: {
      submitted: requests.filter((r) => within(r.createdAt)).length,
      approved: requests.filter((r) => within(r.approvedAt)).length,
      received: requests.filter((r) => within(r.receivedAt)).length,
      rejected: requests.filter((r) => r.status === 'rejected' && within(r.updatedAt)).length,
    },
    medianMinutes: {
      toAccept: rounded(accepted.flatMap((d) => minutes(d.createdAt, d.acceptedAt))),
      toPickup: rounded(posted.filter((d) => within(d.pickedUpAt)).flatMap((d) => minutes(d.acceptedAt, d.pickedUpAt))),
      toDeliver: rounded(assignments.flatMap((a) => minutes(a.pickedUpAt, a.deliveredAt))),
    },
    byCategory: [...c.categories.values()]
      .map((cat) => ({
        name: cat.name,
        posted: created.filter((d) => same(d.category, cat._id)).length,
        completed: completed.filter((d) => same(d.category, cat._id)).length,
      }))
      .filter((r) => r.posted || r.completed)
      .sort((a, b) => b.posted - a.posted),
    byArea: [...c.areas.values()]
      .map((area) => ({
        name: area.name,
        donations: created.filter((d) => same(d.pickup.area, area._id)).length,
        requests: requests.filter((r) => within(r.createdAt) && same(r.area, area._id)).length,
      }))
      .filter((r) => r.donations || r.requests)
      .sort((a, b) => b.donations + b.requests - (a.donations + a.requests)),
    ngos: ngos
      .map((n) => ({
        id: String(n._id),
        name: n.name,
        accepted: accepted.filter((d) => same(d.ngo, n._id)).length,
        completed: completed.filter((d) => same(d.ngo, n._id)).length,
        failedDeliveries: failed.filter((a) => same(a.ngo, n._id)).length,
      }))
      .filter((n) => n.accepted || n.completed || n.failedDeliveries)
      .sort((a, b) => b.completed - a.completed || b.accepted - a.accepted),
    failureReasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    delivered,
    byWeek: weekStarts(start, end).map((week) => ({
      week,
      posted: created.filter((d) => weekOf(d.createdAt) === week).length,
      completed: completed.filter((d) => d.completedAt && weekOf(d.completedAt) === week).length,
    })),
  };
}
export const failureLabel = (r: FailureReason) => FAILURE_REASON_LABEL[r];
