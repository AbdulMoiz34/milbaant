import { Types, type QueryFilter } from 'mongoose';
import { z } from 'zod';
import {
  ASSIGNMENT_STATUS,
  ASSIGNMENT_TRANSITIONS,
  COMPLAINT_TYPE_LABEL,
  FAILURE_REASON_LABEL,
  OPEN_ASSIGNMENT_STATUSES,
  TRACKABLE_ASSIGNMENT_STATUSES,
  UNIT_LABEL,
  canTransition,
  formatQuantity,
  type AssignmentDTO,
  type AssignmentStatus,
  type ComplaintType,
  type FailureReason,
  type ImageDTO,
  type LocationInput,
  type Page,
  type TrackingPointDTO,
  type confirmDeliverySchema,
} from '@milbaant/shared';
import type { Actor, NgoActor, VolunteerActor } from '../middleware/auth';
import {
  Allocation,
  BeneficiaryRequest,
  Complaint,
  DeliveryTracking,
  Donation,
  DonationImage,
  User,
  VolunteerAssignment,
  VolunteerProfile,
  type AllocationDoc,
  type AssignmentDoc,
  type BeneficiaryRequestDoc,
  type DonationDoc,
  type UserDoc,
  type VolunteerProfileDoc,
} from '../models';
import { emit, rooms } from '../realtime/socket';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors';
import { iso, publicCode, round2, same, toPoint } from '../utils/misc';
import { syncDonation } from './donations';
import { storeImages } from './media';
import { adminIds, ngoMemberIds } from './people';
import { firstName, presentAssignments } from './present';
import { getSettings } from './settings';
import { ALL_PARTIES, runWorkflow, type Effects } from './workflow';

const expired = (d: Pick<DonationDoc, 'safeUntil'>) => Boolean(d.safeUntil && d.safeUntil <= new Date());

/* ------------------------------------------------------------------ Matching a donation with a household */

export async function allocate(actor: NgoActor, input: { donationId: string; requestId: string; amount: number }): Promise<string> {
  const [donation, request] = await Promise.all([
    Donation.findOne({ _id: input.donationId, ngo: actor.ngo._id }).lean<DonationDoc>(),
    BeneficiaryRequest.findOne({ _id: input.requestId, ngo: actor.ngo._id }).lean<BeneficiaryRequestDoc>(),
  ]);
  if (!donation) throw notFound('This donation');
  if (!request) throw notFound('This request');
  if (expired(donation)) throw conflict('This food has passed its safe-until time and must not be given out');
  if (request.status !== 'approved') throw conflict('Approve the request before matching it with a donation');
  const amount = round2(input.amount);
  if (!UNIT_LABEL[donation.quantity.unit].decimals && !Number.isInteger(amount)) throw badRequest('Use a whole number', { amount: 'Use a whole number' });

  const allocationId = await runWorkflow(actor, async (fx) => {
    // The amount check and the update are one step, so two people cannot promise the same boxes.
    const reserved = await Donation.findOneAndUpdate(
      {
        _id: donation._id,
        ngo: actor.ngo._id,
        status: { $in: ['accepted', 'allocated', 'assigned', 'picked_up', 'in_transit', 'delivered'] },
        $expr: { $lte: [{ $round: [{ $add: ['$allocatedAmount', amount] }, 2] }, '$quantity.amount'] },
      },
      { $inc: { allocatedAmount: amount } },
      { returnDocument: 'after' },
    ).lean<DonationDoc>();
    if (!reserved) {
      const left = round2(donation.quantity.amount - donation.allocatedAmount);
      throw conflict(left > 0 ? `Only ${formatQuantity(left, donation.quantity.unit)} are left` : 'All of this donation is already matched');
    }
    const matched = await BeneficiaryRequest.findOneAndUpdate(
      { _id: request._id, status: 'approved', ngo: actor.ngo._id },
      { $set: { status: 'matched' } },
      { returnDocument: 'after' },
    ).lean<BeneficiaryRequestDoc>();
    if (!matched) throw conflict('This request has just been matched with another donation');
    const [allocation] = await Allocation.create([
      {
        donation: donation._id,
        request: request._id,
        beneficiary: request.beneficiary,
        ngo: actor.ngo._id,
        people: request.people,
        amount,
        unit: donation.quantity.unit,
        allocatedBy: actor.user._id,
        isDemo: donation.isDemo,
      },
    ]);
    const amountText = formatQuantity(amount, donation.quantity.unit);
    await fx.timeline({ donation: donation._id, request: request._id, type: 'allocation.created', message: `${amountText} matched with a household of ${request.people}`, audience: ['donor', 'ngo', 'beneficiary', 'admin'] });
    await fx.audit('allocation.created', { type: 'donation', id: donation._id, label: donation.code }, { request: request.code, amount: amountText });
    await fx.notify([request.beneficiary], {
      type: 'request.matched',
      title: 'A donation was found for you',
      body: `${amountText} of ${donation.title}. The NGO is now choosing a volunteer.`,
      link: `/beneficiary/requests/${String(request._id)}`,
    });
    fx.requestChanged(matched);
    await syncDonation(fx, donation._id);
    return String(allocation!._id);
  });
  return allocationId;
}

/** Undo a match before the food is picked up. The household stays approved. */
export async function releaseAllocation(actor: NgoActor, id: string, reason: string): Promise<void> {
  const allocation = await Allocation.findOne({ _id: id, ngo: actor.ngo._id }).lean<AllocationDoc>();
  if (!allocation) throw notFound('This match');
  await runWorkflow(actor, async (fx) => {
    const released = await Allocation.findOneAndUpdate(
      { _id: id, status: { $in: ['allocated', 'assigned', 'failed'] } },
      { $set: { status: 'cancelled', open: false, closedReason: reason } },
    );
    if (!released) throw conflict('The food has already been picked up, so this match can no longer be undone');
    await endAssignment(fx, { allocation: allocation._id, open: true, status: { $in: ['assigned', 'accepted', 'en_route_pickup'] } }, reason);
    await Donation.updateOne({ _id: allocation.donation }, { $inc: { allocatedAmount: -allocation.amount }, $set: { issue: null } });
    const request = (await BeneficiaryRequest.findByIdAndUpdate(
      allocation.request,
      { $set: { status: 'approved' } },
      { returnDocument: 'after' },
    ).lean<BeneficiaryRequestDoc>())!;
    await fx.timeline({ donation: allocation.donation, request: allocation.request, type: 'allocation.released', message: `Match with a household of ${allocation.people} was released`, note: reason, audience: ['ngo', 'beneficiary', 'admin'] });
    await fx.audit('allocation.released', { type: 'allocation', id: allocation._id, label: request.code }, { reason });
    await fx.notify([allocation.beneficiary], {
      type: 'request.unmatched',
      title: 'We are finding you another donation',
      body: 'Your request is still approved. The NGO is matching it with a different donation.',
      link: `/beneficiary/requests/${String(allocation.request)}`,
    });
    fx.requestChanged(request);
    await syncDonation(fx, allocation.donation);
  });
}

async function endAssignment(fx: Effects, filter: QueryFilter<AssignmentDoc>, reason: string): Promise<AssignmentDoc | null> {
  const a = await VolunteerAssignment.findOneAndUpdate(
    filter,
    {
      $set: { status: 'cancelled', open: false, locationConsentAt: null, lastLocation: null },
      $push: { history: { status: 'cancelled', at: new Date(), by: fx.actor?.user._id ?? null, note: reason } },
    },
    { returnDocument: 'after' },
  ).lean<AssignmentDoc>();
  if (!a) return null;
  await VolunteerProfile.updateOne({ _id: a.volunteerProfile, activeTasks: { $gt: 0 } }, { $inc: { activeTasks: -1 } });
  await fx.notify([a.volunteer], { type: 'assignment.cancelled', title: 'Delivery cancelled', body: `${a.code} is no longer needed. ${reason}`, link: `/volunteer/tasks/${String(a._id)}` });
  fx.assignmentChanged(a);
  return a;
}

/* ------------------------------------------------------------------ Choosing a volunteer */

export async function assignVolunteer(
  actor: NgoActor,
  input: { allocationId: string; volunteerId: string; note?: string | undefined },
): Promise<AssignmentDTO> {
  const allocation = await Allocation.findOne({ _id: input.allocationId, ngo: actor.ngo._id }).lean<AllocationDoc>();
  if (!allocation) throw notFound('This match');
  const [donation, profile, settings] = await Promise.all([
    Donation.findById(allocation.donation).lean<DonationDoc>(),
    VolunteerProfile.findById(input.volunteerId).lean<VolunteerProfileDoc>(),
    getSettings(),
  ]);
  if (!donation || !profile) throw notFound('This volunteer');
  if (expired(donation)) throw conflict('This food has passed its safe-until time and must not be delivered');
  const user = await User.findById(profile.user).lean<UserDoc>();
  // Clear reasons first; the update below checks the same rules again in one step.
  if (profile.ngo && !same(profile.ngo, actor.ngo._id)) throw forbidden('This volunteer works with another NGO');
  if (profile.verificationStatus !== 'verified') throw conflict('This volunteer is not verified yet');
  if (user?.status !== 'active') throw conflict('This volunteer account is not active');
  if (profile.availability !== 'available') throw conflict(`${firstName(user.name)} is ${profile.availability} right now`);
  if (profile.activeTasks >= settings.maxActiveTasksPerVolunteer) {
    throw conflict(`${firstName(user.name)} already has ${profile.activeTasks} active ${profile.activeTasks === 1 ? 'delivery' : 'deliveries'}`);
  }

  const assignment = await runWorkflow(actor, async (fx) => {
    const reserved = await VolunteerProfile.findOneAndUpdate(
      {
        _id: profile._id,
        verificationStatus: 'verified',
        availability: 'available',
        activeTasks: { $lt: settings.maxActiveTasksPerVolunteer },
        $or: [{ ngo: null }, { ngo: actor.ngo._id }],
      },
      { $inc: { activeTasks: 1 } },
    );
    if (!reserved) throw conflict('This volunteer has just become unavailable. Choose someone else.');
    const updated = await Allocation.findOneAndUpdate(
      { _id: allocation._id, status: { $in: ['allocated', 'failed'] } },
      { $set: { status: 'assigned' } },
    );
    if (!updated) throw conflict('This delivery already has a volunteer');
    const [doc] = await VolunteerAssignment.create([
      {
        code: publicCode('V'),
        allocation: allocation._id,
        donation: allocation.donation,
        request: allocation.request,
        ngo: actor.ngo._id,
        volunteer: profile.user,
        volunteerProfile: profile._id,
        history: [{ status: 'assigned', at: new Date(), by: actor.user._id, note: input.note ?? null }],
        assignedBy: actor.user._id,
        ngoNote: input.note ?? null,
        isDemo: donation.isDemo,
      },
    ]);
    const a = doc!.toObject() as AssignmentDoc;
    const request = (await BeneficiaryRequest.findByIdAndUpdate(allocation.request, { $set: { status: 'assigned' } }, { returnDocument: 'after' }).lean<BeneficiaryRequestDoc>())!;
    await Donation.updateOne({ _id: donation._id }, { $set: { issue: null } });
    const name = firstName(user.name);
    await fx.timeline({ donation: donation._id, request: request._id, assignment: a._id, type: 'assignment.assigned', message: `${name} was asked to deliver this`, audience: ALL_PARTIES });
    await fx.audit('assignment.created', { type: 'assignment', id: a._id, label: a.code }, { volunteer: user.name, donation: donation.code });
    await fx.notify([profile.user], {
      type: 'assignment.new',
      title: 'New delivery for you',
      body: `${formatQuantity(allocation.amount, allocation.unit)} of ${donation.title}. Accept it to see the addresses.`,
      link: `/volunteer/tasks/${String(a._id)}`,
    });
    await fx.notify([donation.donor], { type: 'donation.assigned', title: 'A volunteer was chosen', body: `${name} will collect ${donation.title}.`, link: `/donor/donations/${String(donation._id)}` });
    await fx.notify([request.beneficiary], { type: 'request.assigned', title: 'A volunteer was chosen', body: `${name} will bring your delivery.`, link: `/beneficiary/requests/${String(request._id)}` });
    fx.assignmentChanged(a);
    fx.requestChanged(request);
    await syncDonation(fx, donation._id);
    return a;
  });
  return (await presentAssignments(actor, [assignment]))[0]!;
}

/* ------------------------------------------------------------------ Reading assignments */

export interface AssignmentQuery {
  group?: 'active' | 'closed';
  status?: AssignmentStatus[];
  donation?: string;
  page: number;
  pageSize: number;
}
export async function listAssignments(actor: Actor, q: AssignmentQuery): Promise<Page<AssignmentDTO>> {
  const filter: QueryFilter<AssignmentDoc> = {};
  if (actor.user.role === 'volunteer') filter.volunteer = actor.user._id;
  else if (actor.user.role === 'ngo' && actor.ngo) filter.ngo = actor.ngo._id;
  else if (actor.user.role !== 'admin') throw forbidden();
  if (q.group === 'active') filter.open = true;
  if (q.group === 'closed') filter.open = false;
  if (q.status?.length) filter.status = { $in: q.status };
  if (q.donation) filter.donation = new Types.ObjectId(q.donation);
  const [rows, total] = await Promise.all([
    VolunteerAssignment.find(filter).sort({ updatedAt: -1 }).skip((q.page - 1) * q.pageSize).limit(q.pageSize).lean<AssignmentDoc[]>(),
    VolunteerAssignment.countDocuments(filter),
  ]);
  return { items: await presentAssignments(actor, rows), page: q.page, pageSize: q.pageSize, total };
}

async function findAssignment(actor: Actor, id: string): Promise<AssignmentDoc> {
  const a = await VolunteerAssignment.findById(id).lean<AssignmentDoc>();
  const mine =
    a &&
    (actor.user.role === 'admin' ||
      (actor.user.role === 'volunteer' && same(a.volunteer, actor.user._id)) ||
      (actor.user.role === 'ngo' && same(a.ngo, actor.ngo?._id)));
  if (!a || !mine) throw notFound('This delivery');
  return a;
}
export async function getAssignment(actor: Actor, id: string): Promise<AssignmentDTO> {
  const [dto] = await presentAssignments(actor, [await findAssignment(actor, id)]);
  if (!dto) throw notFound('This delivery');
  return dto;
}

/* ------------------------------------------------------------------ The delivery itself */

interface StatusInput {
  status: AssignmentStatus;
  note?: string | undefined;
  failureReason?: FailureReason | undefined;
}

export async function setAssignmentStatus(actor: Actor, id: string, input: StatusInput): Promise<AssignmentDTO> {
  const current = await findAssignment(actor, id);
  const next = input.status;
  if (next === 'cancelled') {
    if (actor.user.role !== 'ngo') throw forbidden('Only the NGO can cancel an assignment');
  } else if (actor.user.role !== 'volunteer') {
    throw forbidden('Only the volunteer can update this delivery');
  }
  if (!canTransition(ASSIGNMENT_TRANSITIONS, current.status, next)) {
    throw conflict(`This delivery is "${ASSIGNMENT_STATUS[current.status].label}", so it cannot change to "${ASSIGNMENT_STATUS[next].label}"`);
  }
  if (next === 'cancelled') {
    await cancelAssignment(actor as NgoActor, current, input.note ?? 'The NGO changed the plan');
    return getAssignment(actor, id);
  }

  const donation = (await Donation.findById(current.donation).lean<DonationDoc>())!;
  const settings = await getSettings();
  if (['accepted', 'en_route_pickup', 'picked_up'].includes(next) && expired(donation)) {
    throw conflict('This food has passed its safe-until time. Do not collect it. Report a problem instead.');
  }
  if (next === 'picked_up' && settings.requirePickupProof && !(await DonationImage.exists({ assignment: current._id, kind: 'pickup_proof' }))) {
    throw badRequest('Add a photo of the pickup first', { photos: 'Add a photo of the pickup first' });
  }
  if (next === 'delivered' && !(await DonationImage.exists({ assignment: current._id, kind: 'delivery_proof' }))) {
    throw badRequest('Add a photo of the delivery first', { photos: 'Add a photo of the delivery first' });
  }

  await runWorkflow(actor, async (fx) => {
    const now = new Date();
    const stillOpen = OPEN_ASSIGNMENT_STATUSES.includes(next);
    const late = next === 'delivered' && expired(donation);
    const note = [input.failureReason ? FAILURE_REASON_LABEL[input.failureReason] : null, input.note, late ? 'Delivered after the safe-until time' : null]
      .filter(Boolean)
      .join('. ');
    const a = await VolunteerAssignment.findOneAndUpdate(
      { _id: current._id, status: current.status },
      {
        $set: {
          status: next,
          open: stillOpen,
          ...(next === 'accepted' ? { acceptedAt: now } : {}),
          ...(next === 'picked_up' ? { pickedUpAt: now } : {}),
          ...(next === 'delivered' ? { deliveredAt: now } : {}),
          ...(next === 'failed' ? { failureReason: input.failureReason ?? 'other' } : {}),
          // Tracking always stops the moment a delivery ends.
          ...(stillOpen ? {} : { locationConsentAt: null, lastLocation: null }),
        },
        $push: { history: { status: next, at: now, by: actor.user._id, note: note || null } },
      },
      { returnDocument: 'after' },
    ).lean<AssignmentDoc>();
    if (!a) throw conflict('This delivery has just changed. Refresh and try again.');
    if (!stillOpen) {
      await VolunteerProfile.updateOne(
        { _id: a.volunteerProfile, activeTasks: { $gt: 0 } },
        { $inc: { activeTasks: -1, ...(next === 'delivered' ? { completedTasks: 1 } : {}) } },
      );
    }
    await applyDeliveryStep(fx, a, donation, note || null);
    await fx.audit(`assignment.${next}`, { type: 'assignment', id: a._id, label: a.code }, note ? { note } : undefined);
    fx.assignmentChanged(a);
    await syncDonation(fx, a.donation);
  });
  return getAssignment(actor, id);
}

/** What each volunteer step means for the household, the donor and the NGO. */
async function applyDeliveryStep(fx: Effects, a: AssignmentDoc, d: DonationDoc, note: string | null) {
  const name = firstName(fx.actor?.user.name ?? 'The volunteer');
  const links = {
    donor: `/donor/donations/${String(d._id)}`,
    ngo: `/ngo/donations/${String(d._id)}`,
    beneficiary: `/beneficiary/requests/${String(a.request)}`,
  };
  const base = { donation: a.donation, request: a.request, assignment: a._id };
  const team = await ngoMemberIds(a.ngo);
  const setRequest = async (status: BeneficiaryRequestDoc['status']) => {
    const r = (await BeneficiaryRequest.findByIdAndUpdate(a.request, { $set: { status } }, { returnDocument: 'after' }).lean<BeneficiaryRequestDoc>())!;
    fx.requestChanged(r);
    return r;
  };
  const setAllocation = (status: AllocationDoc['status']) => Allocation.updateOne({ _id: a.allocation }, { $set: { status } });

  switch (a.status) {
    case 'accepted':
      await fx.timeline({ ...base, type: 'assignment.accepted', message: `${name} accepted the delivery`, audience: ALL_PARTIES });
      await fx.notify(team, { type: 'assignment.accepted', title: `${name} accepted ${a.code}`, body: `Pickup of ${d.title} is being arranged.`, link: links.ngo });
      await fx.notify([a.volunteer], { type: 'assignment.accepted', title: 'Delivery accepted', body: `Collect ${d.title} before the pickup deadline. You can see both addresses now.`, link: `/volunteer/tasks/${String(a._id)}` });
      break;
    case 'declined':
      await setAllocation('allocated');
      await setRequest('matched');
      await fx.timeline({ ...base, type: 'assignment.declined', message: `${name} could not take the delivery`, note, audience: ['ngo', 'volunteer', 'admin'] });
      await fx.notify(team, { type: 'assignment.declined', title: `${name} declined ${a.code}`, body: note ? `Reason: ${note}. Choose another volunteer.` : 'Choose another volunteer.', link: links.ngo });
      break;
    case 'en_route_pickup':
      await fx.timeline({ ...base, type: 'assignment.en_route_pickup', message: `${name} is on the way to the pickup`, audience: ALL_PARTIES });
      await fx.notify([d.donor], { type: 'donation.pickup_started', title: 'The volunteer is on the way', body: `${name} is coming to collect ${d.title}.`, link: links.donor });
      break;
    case 'picked_up':
      await setAllocation('picked_up');
      await fx.timeline({ ...base, type: 'assignment.picked_up', message: 'Food picked up', note, audience: ALL_PARTIES });
      await fx.notify([d.donor], { type: 'donation.picked_up', title: 'Your donation was picked up', body: `${name} has collected ${d.title}.`, link: links.donor });
      await fx.notify(team, { type: 'assignment.picked_up', title: `${d.code} picked up`, body: `${name} has the food.`, link: links.ngo });
      break;
    case 'en_route_delivery': {
      await setAllocation('in_transit');
      const r = await setRequest('out_for_delivery');
      await fx.timeline({ ...base, type: 'assignment.en_route_delivery', message: 'On the way to the household', audience: ALL_PARTIES });
      await fx.notify([r.beneficiary], { type: 'request.on_the_way', title: 'Your delivery is on the way', body: `${name} is coming to you now.`, link: links.beneficiary });
      break;
    }
    case 'delivered': {
      await setAllocation('delivered');
      const r = await setRequest('delivered');
      await fx.timeline({ ...base, type: 'assignment.delivered', message: 'Delivered, with photo proof', note, audience: ALL_PARTIES });
      await fx.notify([r.beneficiary], { type: 'request.delivered', title: 'Did everything arrive?', body: 'Please confirm that you received your delivery.', link: links.beneficiary });
      await fx.notify([d.donor], { type: 'donation.delivered', title: 'Your donation was delivered', body: `${d.title} reached a household. We are waiting for them to confirm.`, link: links.donor });
      await fx.notify(team, { type: 'assignment.delivered', title: `${a.code} delivered`, body: 'Check the photo. The household has been asked to confirm.', link: links.ngo });
      break;
    }
    case 'failed': {
      await setAllocation('failed');
      const r = await setRequest('matched');
      await Donation.updateOne({ _id: d._id }, { $set: { issue: { message: note ?? 'The delivery could not be completed', at: new Date() } } });
      await fx.timeline({ ...base, type: 'assignment.failed', message: 'Delivery problem reported', note, audience: ['donor', 'ngo', 'volunteer', 'admin'] });
      await fx.timeline({ request: a.request, type: 'request.delay', message: 'The delivery is delayed. The NGO is arranging it again.', audience: ['beneficiary'] });
      const alert = { type: 'assignment.failed', title: `Delivery problem: ${a.code}`, body: note ?? 'The delivery could not be completed.' };
      await fx.notify(team, { ...alert, link: links.ngo });
      await fx.notify(await adminIds(), { ...alert, link: `/admin/donations/${String(d._id)}` });
      await fx.notify([r.beneficiary], { type: 'request.delayed', title: 'Your delivery is delayed', body: 'The NGO is arranging it again. You do not need to do anything.', link: links.beneficiary });
      break;
    }
    default:
      break;
  }
}

async function cancelAssignment(actor: NgoActor, current: AssignmentDoc, reason: string) {
  await runWorkflow(actor, async (fx) => {
    const a = await endAssignment(fx, { _id: current._id, status: { $in: ['assigned', 'accepted', 'en_route_pickup'] } }, reason);
    if (!a) throw conflict('The food has already been picked up, so this delivery can no longer be cancelled');
    await Allocation.updateOne({ _id: a.allocation }, { $set: { status: 'allocated' } });
    const r = (await BeneficiaryRequest.findByIdAndUpdate(a.request, { $set: { status: 'matched' } }, { returnDocument: 'after' }).lean<BeneficiaryRequestDoc>())!;
    await fx.timeline({ donation: a.donation, request: a.request, assignment: a._id, type: 'assignment.cancelled', message: 'The NGO is choosing another volunteer', note: reason, audience: ALL_PARTIES });
    await fx.audit('assignment.cancelled', { type: 'assignment', id: a._id, label: a.code }, { reason });
    fx.requestChanged(r);
    await syncDonation(fx, a.donation);
  });
}

export async function addNote(actor: VolunteerActor, id: string, text: string): Promise<AssignmentDTO> {
  const a = await findAssignment(actor, id);
  if (!a.open && a.status !== 'delivered') throw conflict('This delivery has ended');
  await runWorkflow(actor, async (fx) => {
    const updated = (await VolunteerAssignment.findByIdAndUpdate(id, { $push: { notes: { text, at: new Date() } } }, { returnDocument: 'after' }).lean<AssignmentDoc>())!;
    await fx.timeline({ donation: a.donation, assignment: a._id, type: 'assignment.note', message: 'Volunteer added a note', note: text, audience: ['ngo', 'volunteer', 'admin'] });
    fx.assignmentChanged(updated);
  });
  return getAssignment(actor, id);
}

/* ------------------------------------------------------------------ Proof photos */

export async function addProof(actor: VolunteerActor, id: string, kind: 'pickup_proof' | 'delivery_proof', files: Express.Multer.File[]): Promise<ImageDTO[]> {
  const a = await findAssignment(actor, id);
  const allowed: AssignmentStatus[] = kind === 'pickup_proof' ? ['accepted', 'en_route_pickup', 'picked_up'] : ['picked_up', 'en_route_delivery', 'delivered'];
  if (!allowed.includes(a.status)) {
    throw conflict(kind === 'pickup_proof' ? 'Pickup photos can be added when you are collecting the food' : 'Delivery photos can be added once you are on the way to the household');
  }
  if ((await DonationImage.countDocuments({ assignment: a._id, kind })) + files.length > 5) throw badRequest('Add up to 5 photos');
  const images = await storeImages(actor, files, kind, { donation: a.donation, assignment: a._id });
  emit([rooms.ngo(a.ngo), rooms.user(a.volunteer), rooms.role('admin')], 'assignment:changed', { assignmentId: id, status: a.status, donationId: String(a.donation) });
  return images;
}

/* ------------------------------------------------------------------ Location, only with consent and only on the road */

export async function setLocationConsent(actor: VolunteerActor, id: string, consent: boolean): Promise<AssignmentDTO> {
  const a = await findAssignment(actor, id);
  if (consent && !TRACKABLE_ASSIGNMENT_STATUSES.includes(a.status)) throw conflict('You can share your location once you start the trip');
  const updated = (await VolunteerAssignment.findByIdAndUpdate(
    id,
    { $set: consent ? { locationConsentAt: new Date() } : { locationConsentAt: null, lastLocation: null } },
    { returnDocument: 'after' },
  ).lean<AssignmentDoc>())!;
  emit([rooms.ngo(updated.ngo), rooms.user(updated.volunteer), rooms.role('admin')], 'assignment:changed', { assignmentId: id, status: updated.status, donationId: String(updated.donation) });
  return getAssignment(actor, id);
}

const MIN_INTERVAL_MS = 4000;
export async function recordLocation(actor: VolunteerActor, id: string, input: LocationInput): Promise<TrackingPointDTO | null> {
  const a = await findAssignment(actor, id);
  if (!TRACKABLE_ASSIGNMENT_STATUSES.includes(a.status)) throw conflict('Location sharing is only possible during an active delivery');
  if (!a.locationConsentAt) throw forbidden('Turn on location sharing for this delivery first');
  const recordedAt = new Date(input.recordedAt);
  const age = Date.now() - recordedAt.getTime();
  if (age < -120_000 || age > 15 * 60_000) throw badRequest('This position is too old. Check the time on your phone.');
  if (a.lastLocation && recordedAt.getTime() - new Date(a.lastLocation.recordedAt).getTime() < MIN_INTERVAL_MS) return null;

  const settings = await getSettings();
  const point: TrackingPointDTO = { lat: input.lat, lng: input.lng, accuracy: input.accuracy ?? null, recordedAt: recordedAt.toISOString() };
  const saved = await VolunteerAssignment.updateOne(
    { _id: a._id, status: { $in: TRACKABLE_ASSIGNMENT_STATUSES }, locationConsentAt: { $ne: null } },
    { $set: { lastLocation: { lat: point.lat, lng: point.lng, accuracy: point.accuracy, recordedAt } } },
    { timestamps: false },
  );
  if (!saved.matchedCount) throw conflict('This delivery has just ended');
  await DeliveryTracking.create({
    assignment: a._id,
    volunteer: actor.user._id,
    location: toPoint(input),
    accuracy: input.accuracy ?? null,
    heading: input.heading ?? null,
    speed: input.speed ?? null,
    recordedAt,
    expireAt: new Date(Date.now() + settings.trackingRetentionDays * 86_400_000),
  });
  emit([rooms.ngo(a.ngo), rooms.role('admin')], 'tracking:location', { assignmentId: id, point });
  return point;
}

/** The path travelled so far, for the NGO's map. Empty when nothing was shared. */
export async function deliveryPath(actor: Actor, id: string): Promise<TrackingPointDTO[]> {
  const a = await findAssignment(actor, id);
  if (!a.open || !a.locationConsentAt) return [];
  const rows = await DeliveryTracking.find({ assignment: a._id, recordedAt: { $gte: a.locationConsentAt } })
    .sort({ recordedAt: -1 })
    .limit(300)
    .lean<{ location: { coordinates: [number, number] }; accuracy: number | null; recordedAt: Date }[]>();
  return rows.reverse().map((r) => ({ lat: r.location.coordinates[1], lng: r.location.coordinates[0], accuracy: r.accuracy ?? null, recordedAt: iso(r.recordedAt)! }));
}

/* ------------------------------------------------------------------ Confirming the handover */

export type ConfirmInput = z.output<typeof confirmDeliverySchema>;

/**
 * A delivery is complete when it has photo proof and either the household confirms it or the
 * NGO verifies it. If the household reports a problem, or the platform setting asks for it,
 * the NGO always has the final say.
 */
export async function confirmDelivery(actor: Actor, assignmentId: string, input: ConfirmInput): Promise<void> {
  const a = await VolunteerAssignment.findById(assignmentId).lean<AssignmentDoc>();
  const allocation = a ? await Allocation.findById(a.allocation).lean<AllocationDoc>() : null;
  const role = actor.user.role;
  const allowed = allocation && ((role === 'beneficiary' && same(allocation.beneficiary, actor.user._id)) || (role === 'ngo' && same(allocation.ngo, actor.ngo?._id)));
  if (!a || !allocation || !allowed) throw notFound('This delivery');
  if (allocation.status === 'completed') throw conflict('This delivery is already confirmed');
  if (allocation.status !== 'delivered') throw conflict('This delivery has not arrived yet');
  if (role === 'beneficiary' && allocation.beneficiaryConfirmedAt) throw conflict('You have already confirmed this delivery');

  const settings = await getSettings();
  await runWorkflow(actor, async (fx) => {
    const now = new Date();
    const byHousehold = role === 'beneficiary';
    const updated = (await Allocation.findOneAndUpdate(
      { _id: allocation._id, status: 'delivered' },
      {
        $set: byHousehold
          ? { beneficiaryConfirmedAt: now, issueReported: !input.allGood }
          : { ngoVerifiedAt: now, ngoVerifiedBy: actor.user._id },
      },
      { returnDocument: 'after' },
    ).lean<AllocationDoc>())!;
    if (!updated) throw conflict('This delivery has just been confirmed');

    const request = (await BeneficiaryRequest.findOneAndUpdate(
      { _id: allocation.request, status: { $in: ['delivered', 'received'] } },
      { $set: { status: 'received', receivedAt: now } },
      { returnDocument: 'after' },
    ).lean<BeneficiaryRequestDoc>())!;
    fx.requestChanged(request);

    const base = { donation: allocation.donation, request: allocation.request, assignment: a._id };
    if (byHousehold) {
      await fx.timeline({ ...base, type: 'receipt.confirmed', message: 'The household confirmed receipt', audience: ALL_PARTIES });
      await fx.notify(await ngoMemberIds(allocation.ngo), {
        type: 'receipt.confirmed',
        title: input.allGood ? `Receipt confirmed: ${a.code}` : `Problem reported: ${a.code}`,
        body: input.allGood ? 'The household received everything.' : (input.note ?? 'Something was missing or wrong.'),
        link: `/ngo/donations/${String(allocation.donation)}`,
      });
      if (!input.allGood) await reportIssue(fx, actor, a, input);
    } else {
      await fx.timeline({ ...base, type: 'receipt.verified', message: `${actor.ngo?.name ?? 'The NGO'} verified the delivery`, note: input.note ?? null, audience: ALL_PARTIES });
      await fx.audit('delivery.verified', { type: 'assignment', id: a._id, label: a.code });
    }

    const needsNgo = settings.requireNgoVerification || updated.issueReported;
    if (updated.ngoVerifiedAt || (updated.beneficiaryConfirmedAt && !needsNgo)) {
      await Allocation.updateOne({ _id: allocation._id }, { $set: { status: 'completed', open: false, completedAt: now } });
      await fx.notify([a.volunteer], { type: 'assignment.completed', title: 'Delivery confirmed', body: `${a.code} is complete. Thank you for making it happen.`, link: `/volunteer/tasks/${String(a._id)}` });
      if (!byHousehold) {
        await fx.notify([allocation.beneficiary], { type: 'request.completed', title: 'Delivery completed', body: 'The NGO has confirmed your delivery.', link: `/beneficiary/requests/${String(allocation.request)}` });
      }
    }
    fx.assignmentChanged(a);
    await syncDonation(fx, allocation.donation);
  });
}

async function reportIssue(fx: Effects, actor: Actor, a: AssignmentDoc, input: ConfirmInput) {
  const type: ComplaintType = input.issueType ?? 'missing_items';
  const [complaint] = await Complaint.create([
    {
      code: publicCode('C'),
      raisedBy: actor.user._id,
      raisedRole: actor.user.role,
      type,
      subject: `${COMPLAINT_TYPE_LABEL[type]} in delivery ${a.code}`,
      description: input.note ?? '',
      donation: a.donation,
      request: a.request,
      assignment: a._id,
      ngo: a.ngo,
      isDemo: actor.user.isDemo,
    },
  ]);
  await fx.notify(await adminIds(), { type: 'complaint.new', title: `Problem reported: ${COMPLAINT_TYPE_LABEL[type]}`, body: input.note ?? '', link: `/admin/complaints/${String(complaint!._id)}` });
}
