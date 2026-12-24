import type { QueryFilter } from 'mongoose';
import {
  ACTIVE_DONATION_STATUSES,
  CLOSED_DONATION_STATUSES,
  deriveDonationStatus,
  donationRuleErrors,
  formatQuantity,
  type AllocationStatus,
  type DonationDTO,
  type DonationDetailDTO,
  type DonationInput,
  type DonationStatus,
  type DonationUpdate,
  type Page,
  type PipelineStage,
  type Urgency,
} from '@milbaant/shared';
import type { Actor, NgoActor } from '../middleware/auth';
import {
  ActivityEvent,
  Allocation,
  BeneficiaryRequest,
  Donation,
  DonationImage,
  VolunteerAssignment,
  VolunteerProfile,
  type ActivityEventDoc,
  type AllocationDoc,
  type BeneficiaryRequestDoc,
  type DonationDoc,
  type DonationImageDoc,
  type NgoProfileDoc,
} from '../models';
import { rooms } from '../realtime/socket';
import { AppError, badRequest, conflict, forbidden, notFound, ruleViolation } from '../utils/errors';
import { escapeRegex, publicCode, round2, same, toPoint, type Id } from '../utils/misc';
import { activeArea, activeCategory } from './catalog';
import { ngoMemberIds, verifiedNgosFor } from './people';
import { donationAccess, eventsFor, ngoCovers, presentAllocations, presentDonations, presentEvent, presentImage } from './present';
import { getSettings } from './settings';
import { runWorkflow, type Effects } from './workflow';

/* ------------------------------------------------------------------ Creating and editing */

async function claimImages(imageIds: string[], userId: Id, donationId: Id) {
  if (!imageIds.length) return;
  const result = await DonationImage.updateMany(
    { _id: { $in: imageIds }, uploadedBy: userId, kind: 'donation', $or: [{ donation: null }, { donation: donationId }] },
    { $set: { donation: donationId } },
  );
  if (result.matchedCount !== new Set(imageIds).size) {
    throw badRequest('One of the photos is no longer available. Add it again.', { imageIds: 'Add the photos again' });
  }
}

export async function createDonation(actor: Actor, input: DonationInput): Promise<DonationDTO> {
  const [category, area, settings] = await Promise.all([
    activeCategory(input.category),
    activeArea(input.pickup.area, 'pickup.area'),
    getSettings(),
  ]);
  const errors = donationRuleErrors(
    { ...input, windowStart: input.pickup.windowStart, windowEnd: input.pickup.windowEnd },
    category,
  );
  if (errors.length) throw ruleViolation(errors);
  if (input.imageIds.length > settings.maxDonationPhotos) {
    throw badRequest(`Add up to ${settings.maxDonationPhotos} photos`, { imageIds: `Add up to ${settings.maxDonationPhotos} photos` });
  }

  const donation = await runWorkflow(actor, async (fx) => {
    const [doc] = await Donation.create([
      {
        code: publicCode('D'),
        donor: actor.user._id,
        title: input.title,
        description: input.description ?? null,
        category: category._id,
        quantity: input.quantity,
        boxes: input.boxes ?? (input.quantity.unit === 'boxes' ? input.quantity.amount : null),
        servings: input.servings ?? null,
        condition: input.condition,
        preparedAt: input.preparedAt ? new Date(input.preparedAt) : null,
        safeUntil: input.safeUntil ? new Date(input.safeUntil) : null,
        pickup: {
          address: input.pickup.address,
          area: area._id,
          location: input.pickup.location ? toPoint(input.pickup.location) : area.center,
          exact: Boolean(input.pickup.location),
          windowStart: new Date(input.pickup.windowStart),
          windowEnd: new Date(input.pickup.windowEnd),
          contactPhone: input.pickup.contactPhone ?? null,
          instructions: input.pickup.instructions ?? null,
        },
        source: input.source,
        transcript: input.transcript ?? null,
        isDemo: actor.user.isDemo,
      },
    ]);
    const d = doc!.toObject() as DonationDoc;
    await claimImages(input.imageIds, actor.user._id, d._id);
    await fx.timeline({ donation: d._id, type: 'donation.created', message: `Donation posted: ${formatQuantity(d.quantity.amount, d.quantity.unit)}`, audience: ['donor', 'ngo', 'admin'] });
    await fx.audit('donation.created', { type: 'donation', id: d._id, label: d.code }, { source: d.source });
    await fx.notify([actor.user._id], {
      type: 'donation.submitted',
      title: 'Donation posted',
      body: `${d.title} (${d.code}) is now visible to verified NGOs in ${area.name}.`,
      link: `/donor/donations/${String(d._id)}`,
    });
    const ngos = await verifiedNgosFor(area._id, category._id);
    await fx.notify(ngos.flatMap((n) => n.members.map((m) => m.user)), {
      type: 'donation.new',
      title: 'New donation in your area',
      body: `${formatQuantity(d.quantity.amount, d.quantity.unit)} of ${d.title} in ${area.name}.`,
      link: `/ngo/donations/${String(d._id)}`,
    });
    fx.donationChanged(d);
    fx.send(ngos.map((n) => rooms.ngo(n._id)), 'donation:changed', { donationId: String(d._id), status: d.status });
    return d;
  });
  return (await presentDonations(actor, [donation]))[0]!;
}

export async function updateDonation(actor: Actor, id: string, patch: DonationUpdate): Promise<DonationDTO> {
  const current = await Donation.findById(id).lean<DonationDoc>();
  if (!current || !same(current.donor, actor.user._id)) throw notFound('This donation');
  if (current.status !== 'submitted') throw conflict('An NGO has already accepted this donation, so it can no longer be edited');

  const category = await activeCategory(patch.category ?? String(current.category));
  const area = await activeArea(patch.pickup?.area ?? String(current.pickup.area), 'pickup.area');
  const next = {
    title: patch.title ?? current.title,
    description: 'description' in patch ? (patch.description ?? null) : (current.description ?? null),
    category: category._id,
    quantity: patch.quantity ?? current.quantity,
    boxes: patch.boxes === undefined ? (current.boxes ?? null) : patch.boxes,
    servings: patch.servings === undefined ? (current.servings ?? null) : patch.servings,
    condition: patch.condition ?? current.condition,
    preparedAt: patch.preparedAt === undefined ? (current.preparedAt ?? null) : patch.preparedAt ? new Date(patch.preparedAt) : null,
    safeUntil: patch.safeUntil === undefined ? (current.safeUntil ?? null) : patch.safeUntil ? new Date(patch.safeUntil) : null,
    pickup: patch.pickup
      ? {
          address: patch.pickup.address,
          area: area._id,
          location: patch.pickup.location ? toPoint(patch.pickup.location) : area.center,
          exact: Boolean(patch.pickup.location),
          windowStart: new Date(patch.pickup.windowStart),
          windowEnd: new Date(patch.pickup.windowEnd),
          contactPhone: patch.pickup.contactPhone ?? null,
          instructions: patch.pickup.instructions ?? null,
        }
      : current.pickup,
  };
  const errors = donationRuleErrors(
    { ...next, windowStart: next.pickup.windowStart, windowEnd: next.pickup.windowEnd },
    category,
  );
  if (errors.length) throw ruleViolation(errors);

  const donation = await runWorkflow(actor, async (fx) => {
    const d = await Donation.findOneAndUpdate({ _id: id, status: 'submitted', ngo: null }, { $set: next }, { returnDocument: 'after' }).lean<DonationDoc>();
    if (!d) throw conflict('An NGO has just accepted this donation, so it can no longer be edited');
    if (patch.imageIds) {
      const settings = await getSettings();
      if (patch.imageIds.length > settings.maxDonationPhotos) throw badRequest(`Add up to ${settings.maxDonationPhotos} photos`);
      await DonationImage.updateMany({ donation: d._id, kind: 'donation', _id: { $nin: patch.imageIds } }, { $set: { donation: null } });
      await claimImages(patch.imageIds, actor.user._id, d._id);
    }
    await fx.timeline({ donation: d._id, type: 'donation.updated', message: 'Donation details updated', audience: ['donor', 'ngo', 'admin'] });
    await fx.audit('donation.updated', { type: 'donation', id: d._id, label: d.code });
    fx.donationChanged(d, true);
    return d;
  });
  return (await presentDonations(actor, [donation]))[0]!;
}

/* ------------------------------------------------------------------ Reading */

export interface DonationQuery {
  scope?: 'available' | 'mine';
  group?: 'active' | 'closed';
  status?: DonationStatus[];
  stage?: PipelineStage;
  category?: string;
  area?: string;
  ngo?: string;
  donor?: string;
  urgency?: Urgency;
  minAmount?: number;
  maxDistanceKm?: number;
  search?: string;
  sort?: 'urgent' | 'newest' | 'nearest' | 'quantity';
  page: number;
  pageSize: number;
}

/** Open donations this NGO may accept: right area, right category, still safe, not declined. */
export function availableFilter(ngo: NgoProfileDoc, now = new Date()): QueryFilter<DonationDoc> {
  return {
    status: 'submitted',
    'pickup.area': { $in: ngo.serviceAreas },
    ...(ngo.categories.length ? { category: { $in: ngo.categories } } : {}),
    'pickup.windowEnd': { $gt: now },
    $or: [{ safeUntil: null }, { safeUntil: { $gt: now } }],
    ngoResponses: { $not: { $elemMatch: { ngo: ngo._id, decision: 'declined' } } },
  };
}

const STAGE_STATUSES: Partial<Record<PipelineStage, DonationStatus[]>> = {
  accepted: ['accepted', 'allocated'],
  volunteer_assigned: ['assigned'],
  pickup: ['picked_up'],
  delivery: ['in_transit', 'delivered'],
  completed: ['completed'],
};

export async function listDonations(actor: Actor, q: DonationQuery): Promise<Page<DonationDTO>> {
  const and: QueryFilter<DonationDoc>[] = [];
  const role = actor.user.role;
  if (role === 'donor') and.push({ donor: actor.user._id });
  else if (role === 'ngo') {
    if (!actor.ngo) throw forbidden();
    const wantsOpen = q.scope === 'available' || q.stage === 'new' || q.stage === 'review';
    if (wantsOpen) {
      if (actor.ngo.verificationStatus !== 'verified') return { items: [], page: 1, pageSize: q.pageSize, total: 0 };
      and.push(availableFilter(actor.ngo));
    } else and.push({ ngo: actor.ngo._id });
  } else if (role !== 'admin') throw forbidden();

  if (q.group === 'active') and.push({ status: { $in: ACTIVE_DONATION_STATUSES } });
  if (q.group === 'closed') and.push({ status: { $in: CLOSED_DONATION_STATUSES } });
  if (q.status?.length) and.push({ status: { $in: q.status } });
  const stageStatuses = q.stage ? STAGE_STATUSES[q.stage] : undefined;
  if (stageStatuses) and.push({ status: { $in: stageStatuses } });
  if (q.category) and.push({ category: q.category });
  if (q.area) and.push({ 'pickup.area': q.area });
  if (role === 'admin' && q.ngo) and.push({ ngo: q.ngo });
  if (role === 'admin' && q.donor) and.push({ donor: q.donor });
  if (q.minAmount) and.push({ 'quantity.amount': { $gte: q.minAmount } });
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), 'i');
    and.push({ $or: [{ title: re }, { code: re }] });
  }
  const filter: QueryFilter<DonationDoc> = and.length ? { $and: and } : {};

  // Distance, urgency and "new or in review" depend on who is looking, so they are worked out here.
  const needsMemory = Boolean(q.urgency || q.maxDistanceKm || q.stage === 'new' || q.stage === 'review' || q.sort === 'nearest' || q.sort === 'urgent');
  if (!needsMemory) {
    const sort: Record<string, 1 | -1> = q.sort === 'quantity' ? { 'quantity.amount': -1 } : { createdAt: -1 };
    const [rows, total] = await Promise.all([
      Donation.find(filter).sort(sort).skip((q.page - 1) * q.pageSize).limit(q.pageSize).lean<DonationDoc[]>(),
      Donation.countDocuments(filter),
    ]);
    return { items: await presentDonations(actor, rows), page: q.page, pageSize: q.pageSize, total };
  }
  const rows = await Donation.find(filter).sort({ createdAt: -1 }).limit(500).lean<DonationDoc[]>();
  let items = await presentDonations(actor, rows);
  if (q.stage) items = items.filter((d) => d.stage === q.stage);
  if (q.urgency) items = items.filter((d) => d.urgency === q.urgency);
  if (q.maxDistanceKm) items = items.filter((d) => d.distanceKm !== undefined && d.distanceKm <= q.maxDistanceKm!);
  const deadline = (d: DonationDTO) => Math.min(new Date(d.pickup.windowEnd).getTime(), d.safeUntil ? new Date(d.safeUntil).getTime() : Infinity);
  if (q.sort === 'nearest') items.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
  if (q.sort === 'urgent') items.sort((a, b) => deadline(a) - deadline(b));
  if (q.sort === 'quantity') items.sort((a, b) => b.quantity.amount - a.quantity.amount);
  const start = (q.page - 1) * q.pageSize;
  return { items: items.slice(start, start + q.pageSize), page: q.page, pageSize: q.pageSize, total: items.length };
}

export async function getDonation(actor: Actor, id: string): Promise<DonationDetailDTO> {
  let d = await Donation.findById(id).lean<DonationDoc>();
  const access = d ? donationAccess(actor, d) : null;
  if (!d || !access) throw notFound('This donation');

  // Opening a new donation moves it into this NGO's "In review" column.
  if (access === 'open' && !d.ngoResponses.some((r) => same(r.ngo, actor.ngo!._id))) {
    d =
      (await Donation.findOneAndUpdate(
        { _id: id, status: 'submitted', 'ngoResponses.ngo': { $ne: actor.ngo!._id } },
        { $push: { ngoResponses: { ngo: actor.ngo!._id, decision: 'viewed', by: actor.user._id, at: new Date() } } },
        { returnDocument: 'after', timestamps: false },
      ).lean<DonationDoc>()) ?? d;
  }
  const [base] = await presentDonations(actor, [d]);
  const showDeliveries = access !== 'open';
  const [allocations, events, proofs] = await Promise.all([
    showDeliveries ? Allocation.find({ donation: id, status: { $ne: 'cancelled' } }).sort({ createdAt: 1 }).lean<AllocationDoc[]>() : [],
    ActivityEvent.find({ donation: id, ...eventsFor(actor.user.role, actor.ngo?._id) }).sort({ at: 1 }).lean<ActivityEventDoc[]>(),
    // Delivery photos can show a home, so donors only see photos of the pickup.
    showDeliveries
      ? DonationImage.find({ donation: id, kind: access === 'owner' ? 'pickup_proof' : { $in: ['pickup_proof', 'delivery_proof'] } })
          .sort({ createdAt: 1 })
          .lean<DonationImageDoc[]>()
      : [],
  ]);
  return {
    ...base!,
    allocations: await presentAllocations(actor, allocations, d),
    timeline: events.map(presentEvent),
    proofs: proofs.map(presentImage),
  };
}

/* ------------------------------------------------------------------ NGO decisions */

async function openDonationFor(actor: NgoActor, id: string): Promise<DonationDoc> {
  const d = await Donation.findById(id).lean<DonationDoc>();
  if (!d || (!ngoCovers(actor.ngo, { category: d.category, area: d.pickup.area }) && !same(d.ngo, actor.ngo._id))) throw notFound('This donation');
  return d;
}

export async function acceptDonation(actor: NgoActor, id: string): Promise<DonationDTO> {
  const before = await openDonationFor(actor, id);
  const now = new Date();
  const donation = await runWorkflow(actor, async (fx) => {
    // Only one NGO can win this update, even if several press Accept at the same moment.
    const d = await Donation.findOneAndUpdate(
      {
        _id: id,
        status: 'submitted',
        ngo: null,
        'pickup.windowEnd': { $gt: now },
        $or: [{ safeUntil: null }, { safeUntil: { $gt: now } }],
      },
      { $set: { status: 'accepted', ngo: actor.ngo._id, acceptedAt: now, acceptedBy: actor.user._id } },
      { returnDocument: 'after' },
    ).lean<DonationDoc>();
    if (!d) {
      if (same(before.ngo, actor.ngo._id)) throw conflict('Your organisation has already accepted this donation');
      if (before.ngo) throw conflict('Another NGO has already accepted this donation');
      if (before.status !== 'submitted') throw conflict('This donation is no longer open');
      throw conflict('Another NGO has just accepted this donation, or its time has run out');
    }
    await fx.timeline({ donation: d._id, type: 'donation.accepted', message: `Accepted by ${actor.ngo.name}`, audience: ['donor', 'ngo', 'admin'] });
    await fx.audit('donation.accepted', { type: 'donation', id: d._id, label: d.code }, { ngo: actor.ngo.name });
    await fx.notify([d.donor], {
      type: 'donation.accepted',
      title: `${actor.ngo.name} accepted your donation`,
      body: `They will match ${d.title} with a household and send a volunteer.`,
      link: `/donor/donations/${String(d._id)}`,
    });
    await fx.notify(actor.ngo.members.map((m) => m.user), {
      type: 'donation.accepted',
      title: `Donation ${d.code} accepted`,
      body: 'Next, match it with a household request.',
      link: `/ngo/donations/${String(d._id)}`,
    });
    fx.donationChanged(d, true);
    return d;
  });
  return (await presentDonations(actor, [donation]))[0]!;
}

export async function declineDonation(actor: NgoActor, id: string, reason: string): Promise<void> {
  const before = await openDonationFor(actor, id);
  if (before.status !== 'submitted') throw conflict('This donation is no longer open');
  await runWorkflow(actor, async (fx) => {
    await Donation.updateOne({ _id: id }, { $pull: { ngoResponses: { ngo: actor.ngo._id } } });
    const d = await Donation.findOneAndUpdate(
      { _id: id, status: 'submitted' },
      { $push: { ngoResponses: { ngo: actor.ngo._id, decision: 'declined', reason, by: actor.user._id, at: new Date() } } },
      { returnDocument: 'after' },
    ).lean<DonationDoc>();
    if (!d) throw conflict('This donation is no longer open');
    await fx.timeline({ donation: d._id, ngo: actor.ngo._id, type: 'donation.declined', message: `${actor.ngo.name} declined`, note: reason, audience: ['ngo', 'admin'] });
    await fx.audit('donation.declined', { type: 'donation', id: d._id, label: d.code }, { ngo: actor.ngo.name, reason });
    fx.send([rooms.ngo(actor.ngo._id), rooms.role('admin')], 'donation:changed', { donationId: id, status: d.status });
  });
}

/** Gives an accepted donation back so another NGO can take it. */
export async function releaseDonation(actor: NgoActor, id: string, reason: string): Promise<void> {
  await runWorkflow(actor, async (fx) => {
    if (await Allocation.exists({ donation: id, status: { $ne: 'cancelled' } })) {
      throw conflict('Release the household matches first, then give the donation back');
    }
    const d = await Donation.findOneAndUpdate(
      { _id: id, ngo: actor.ngo._id, status: 'accepted' },
      {
        $set: { status: 'submitted', ngo: null, acceptedAt: null, acceptedBy: null, issue: null },
        $push: { ngoResponses: { ngo: actor.ngo._id, decision: 'declined', reason, by: actor.user._id, at: new Date() } },
      },
      { returnDocument: 'after' },
    ).lean<DonationDoc>();
    if (!d) throw conflict('This donation cannot be given back any more');
    await fx.timeline({ donation: d._id, type: 'donation.released', message: `${actor.ngo.name} could not continue. Open to other NGOs again.`, note: reason, audience: ['donor', 'ngo', 'admin'] });
    await fx.audit('donation.released', { type: 'donation', id: d._id, label: d.code }, { ngo: actor.ngo.name, reason });
    await fx.notify([d.donor], {
      type: 'donation.released',
      title: 'Your donation is open to other NGOs again',
      body: `${actor.ngo.name} could not continue with ${d.title}.`,
      link: `/donor/donations/${id}`,
    });
    const others = (await verifiedNgosFor(d.pickup.area, d.category)).filter((n) => !same(n._id, actor.ngo._id));
    await fx.notify(others.flatMap((n) => n.members.map((m) => m.user)), {
      type: 'donation.new',
      title: 'A donation is available again',
      body: `${formatQuantity(d.quantity.amount, d.quantity.unit)} of ${d.title}.`,
      link: `/ngo/donations/${id}`,
    });
    fx.donationChanged(d, true);
  });
}

export async function askDonor(actor: NgoActor, id: string, question: string): Promise<void> {
  const before = await openDonationFor(actor, id);
  if (before.status !== 'submitted' && !same(before.ngo, actor.ngo._id)) throw conflict('This donation is no longer open');
  await runWorkflow(actor, async (fx) => {
    const d = (await Donation.findByIdAndUpdate(
      id,
      { $push: { infoRequests: { ngo: actor.ngo._id, askedBy: actor.user._id, question, askedAt: new Date() } } },
      { returnDocument: 'after' },
    ).lean<DonationDoc>())!;
    await fx.timeline({ donation: d._id, ngo: actor.ngo._id, type: 'donation.question', message: `${actor.ngo.name} asked a question`, note: question, audience: ['donor', 'ngo', 'admin'] });
    await fx.notify([d.donor], { type: 'donation.question', title: `${actor.ngo.name} has a question`, body: question, link: `/donor/donations/${id}` });
    fx.donationChanged(d);
    fx.send([rooms.ngo(actor.ngo._id)], 'donation:changed', { donationId: id, status: d.status });
  });
}

export async function answerQuestion(actor: Actor, id: string, questionId: string, answer: string): Promise<void> {
  await runWorkflow(actor, async (fx) => {
    const d = await Donation.findOneAndUpdate(
      { _id: id, donor: actor.user._id, infoRequests: { $elemMatch: { _id: questionId, answeredAt: null } } },
      { $set: { 'infoRequests.$.answer': answer, 'infoRequests.$.answeredAt': new Date() } },
      { returnDocument: 'after' },
    ).lean<DonationDoc>();
    if (!d) throw notFound('This question');
    const asked = d.infoRequests.find((r) => same(r._id, questionId))!;
    await fx.timeline({ donation: d._id, ngo: asked.ngo, type: 'donation.answer', message: 'Donor answered a question', note: answer, audience: ['donor', 'ngo', 'admin'] });
    await fx.notify(await ngoMemberIds(asked.ngo), { type: 'donation.answer', title: `Answer about ${d.code}`, body: answer, link: `/ngo/donations/${id}` });
    fx.donationChanged(d);
    fx.send([rooms.ngo(asked.ngo)], 'donation:changed', { donationId: id, status: d.status });
  });
}

/* ------------------------------------------------------------------ Status kept in step with deliveries */

/**
 * Recalculates a donation's status from its deliveries. Called inside every workflow
 * that changes an allocation, so the two can never drift apart.
 */
export async function syncDonation(fx: Effects, donationId: Id): Promise<DonationDoc> {
  const d = await Donation.findById(donationId).lean<DonationDoc>();
  if (!d) throw notFound('This donation');
  if (CLOSED_DONATION_STATUSES.includes(d.status) || d.status === 'submitted') return d;
  const allocations = await Allocation.find({ donation: donationId }).select('status').lean<{ status: AllocationStatus }[]>();
  const status = deriveDonationStatus(allocations.map((a) => a.status), round2(d.quantity.amount - d.allocatedAmount));
  const now = new Date();
  const pickedUp = ['picked_up', 'in_transit', 'delivered', 'completed'].includes(status);
  const next = (await Donation.findByIdAndUpdate(
    donationId,
    {
      $set: {
        status,
        ...(pickedUp && !d.pickedUpAt ? { pickedUpAt: now } : {}),
        ...(status === 'completed' ? { completedAt: now, closedAt: now, issue: null } : {}),
      },
    },
    { returnDocument: 'after' },
  ).lean<DonationDoc>())!;
  if (status === 'completed' && d.status !== 'completed') {
    await fx.timeline({ donation: d._id, type: 'donation.completed', message: 'Donation completed', audience: ['donor', 'ngo', 'admin'] });
    await fx.audit('donation.completed', { type: 'donation', id: d._id, label: d.code });
    await fx.notify([d.donor], {
      type: 'donation.completed',
      title: 'Your donation has been delivered',
      body: `${d.title} (${d.code}) reached the people it was meant for. Thank you.`,
      link: `/donor/donations/${String(d._id)}`,
    });
    if (d.ngo) {
      await fx.notify(await ngoMemberIds(d.ngo), {
        type: 'donation.completed',
        title: `Donation ${d.code} completed`,
        body: 'Every delivery for this donation is confirmed.',
        link: `/ngo/donations/${String(d._id)}`,
      });
    }
  }
  fx.donationChanged(next);
  return next;
}

/* ------------------------------------------------------------------ Ending a donation early */

/** Frees households and volunteers for every delivery that has not been picked up yet. */
export async function unwindDeliveries(fx: Effects, d: DonationDoc, reason: string): Promise<void> {
  const allocations = await Allocation.find({ donation: d._id, status: { $in: ['allocated', 'assigned', 'failed'] } }).lean<AllocationDoc[]>();
  for (const a of allocations) {
    const assignment = await VolunteerAssignment.findOneAndUpdate(
      { allocation: a._id, open: true },
      {
        $set: { status: 'cancelled', open: false, locationConsentAt: null, lastLocation: null },
        $push: { history: { status: 'cancelled', at: new Date(), by: fx.actor?.user._id ?? null, note: reason } },
      },
      { returnDocument: 'after' },
    );
    if (assignment) {
      await VolunteerProfile.updateOne({ _id: assignment.volunteerProfile, activeTasks: { $gt: 0 } }, { $inc: { activeTasks: -1 } });
      await fx.notify([assignment.volunteer], {
        type: 'assignment.cancelled',
        title: 'Delivery cancelled',
        body: `${assignment.code} is no longer needed. ${reason}`,
        link: `/volunteer/tasks/${String(assignment._id)}`,
      });
      fx.assignmentChanged(assignment);
    }
    await Allocation.updateOne({ _id: a._id }, { $set: { status: 'cancelled', open: false, closedReason: reason } });
    await Donation.updateOne({ _id: d._id }, { $inc: { allocatedAmount: -a.amount } });
    const request = await BeneficiaryRequest.findOneAndUpdate(
      { _id: a.request, status: { $in: ['matched', 'assigned', 'out_for_delivery'] } },
      { $set: { status: 'approved' } },
      { returnDocument: 'after' },
    ).lean<BeneficiaryRequestDoc>();
    if (request) {
      await fx.timeline({ request: request._id, type: 'request.unmatched', message: 'That donation is no longer available. The NGO is looking for another one.', audience: ['beneficiary', 'ngo', 'admin'] });
      await fx.notify([request.beneficiary], {
        type: 'request.unmatched',
        title: 'We are finding you another donation',
        body: 'The donation matched with your request is no longer available. Your request is still approved.',
        link: `/beneficiary/requests/${String(request._id)}`,
      });
      fx.requestChanged(request);
    }
  }
}

async function closeDonation(
  fx: Effects,
  d: DonationDoc,
  status: 'cancelled' | 'expired' | 'failed',
  reason: string,
): Promise<DonationDoc> {
  await unwindDeliveries(fx, d, reason);
  const now = new Date();
  const closed = await Donation.findOneAndUpdate(
    { _id: d._id, status: { $nin: CLOSED_DONATION_STATUSES } },
    { $set: { status, closedReason: reason, closedAt: now, issue: null } },
    { returnDocument: 'after' },
  ).lean<DonationDoc>();
  if (!closed) throw conflict('This donation is already closed');
  const message = { cancelled: 'Donation cancelled', expired: 'Donation expired', failed: 'Donation could not be delivered' }[status];
  await fx.timeline({ donation: d._id, type: `donation.${status}`, message, note: reason, audience: ['donor', 'ngo', 'admin'] });
  await fx.audit(`donation.${status}`, { type: 'donation', id: d._id, label: d.code }, { reason });
  if (closed.ngo) {
    await fx.notify(
      (await ngoMemberIds(closed.ngo)).filter((m) => !same(m, fx.actor?.user._id)),
      { type: `donation.${status}`, title: `${message}: ${d.code}`, body: reason, link: `/ngo/donations/${String(d._id)}` },
    );
  }
  if (!same(d.donor, fx.actor?.user._id)) {
    await fx.notify([d.donor], { type: `donation.${status}`, title: `${message}: ${d.title}`, body: reason, link: `/donor/donations/${String(d._id)}` });
  }
  fx.donationChanged(closed, true);
  return closed;
}

/** Donors may cancel until the food has been collected. Admins may do the same for any donation. */
export async function cancelDonation(actor: Actor, id: string, reason: string): Promise<void> {
  const d = await Donation.findById(id).lean<DonationDoc>();
  if (!d || !(actor.user.role === 'admin' || same(d.donor, actor.user._id))) throw notFound('This donation');
  if (CLOSED_DONATION_STATUSES.includes(d.status)) throw conflict('This donation is already closed');
  if (await Allocation.exists({ donation: id, status: { $in: ['picked_up', 'in_transit', 'delivered', 'completed'] } })) {
    throw conflict('The food has already been picked up, so the donation can no longer be cancelled');
  }
  await runWorkflow(actor, (fx) => closeDonation(fx, d, 'cancelled', reason));
}

/** The NGO ends a donation: leftovers that cannot be used, or food that could not be delivered. */
export async function finishDonation(actor: NgoActor, id: string, reason: string): Promise<void> {
  const d = await Donation.findOne({ _id: id, ngo: actor.ngo._id }).lean<DonationDoc>();
  if (!d) throw notFound('This donation');
  if (CLOSED_DONATION_STATUSES.includes(d.status)) throw conflict('This donation is already closed');
  const moving = await Allocation.exists({ donation: id, status: { $in: ['picked_up', 'in_transit', 'delivered'] } });
  if (moving) throw conflict('Wait until the deliveries on the road are confirmed');
  const delivered = await Allocation.exists({ donation: id, status: 'completed' });
  await runWorkflow(actor, async (fx) => {
    if (!delivered) {
      await closeDonation(fx, d, 'failed', reason);
      return;
    }
    await unwindDeliveries(fx, d, reason);
    const now = new Date();
    const done = (await Donation.findByIdAndUpdate(
      id,
      { $set: { status: 'completed', completedAt: now, closedAt: now, closedReason: reason, issue: null } },
      { returnDocument: 'after' },
    ).lean<DonationDoc>())!;
    const left = formatQuantity(round2(done.quantity.amount - done.allocatedAmount), done.quantity.unit);
    await fx.timeline({ donation: d._id, type: 'donation.completed', message: `Donation completed. ${left} could not be used.`, note: reason, audience: ['donor', 'ngo', 'admin'] });
    await fx.audit('donation.completed', { type: 'donation', id: d._id, label: d.code }, { unused: left, reason });
    await fx.notify([d.donor], {
      type: 'donation.completed',
      title: 'Your donation has been delivered',
      body: `${d.title} (${d.code}) is complete. ${left} could not be used: ${reason}`,
      link: `/donor/donations/${id}`,
    });
    fx.donationChanged(done);
  });
}

/** Called by the scheduler: food past its time must not move any further. */
export async function expireDonation(d: DonationDoc): Promise<boolean> {
  if (await Allocation.exists({ donation: d._id, status: { $in: ['picked_up', 'in_transit', 'delivered', 'completed'] } })) return false;
  const reason =
    d.safeUntil && d.safeUntil <= new Date() ? 'The safe-until time passed before the food was picked up.' : 'The pickup time passed before an NGO could collect it.';
  try {
    await runWorkflow(null, (fx) => closeDonation(fx, d, 'expired', reason));
    return true;
  } catch (error) {
    if (error instanceof AppError) return false;
    throw error;
  }
}

/** How many donations each NGO has completed, for the donor's NGO list. */
export async function completedByNgo(ngoIds: Id[]): Promise<Map<string, number>> {
  const rows = await Donation.aggregate<{ _id: Id; n: number }>([
    { $match: { ngo: { $in: ngoIds }, status: 'completed' } },
    { $group: { _id: '$ngo', n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}
