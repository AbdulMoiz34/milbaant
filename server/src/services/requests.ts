import type { QueryFilter } from 'mongoose';
import {
  OPEN_REQUEST_STATUSES,
  REQUEST_TRANSITIONS,
  canTransition,
  type HouseholdContact,
  type Page,
  type RequestDTO,
  type RequestDetailDTO,
  type RequestInput,
  type RequestStatus,
  type RequestUrgency,
} from '@milbaant/shared';
import type { Actor, NgoActor } from '../middleware/auth';
import {
  ActivityEvent,
  Allocation,
  BeneficiaryRequest,
  Donation,
  DonationImage,
  Review,
  User,
  VolunteerAssignment,
  VolunteerProfile,
  type ActivityEventDoc,
  type AllocationDoc,
  type AssignmentDoc,
  type BeneficiaryRequestDoc,
  type DonationDoc,
  type DonationImageDoc,
  type NgoProfileDoc,
  type ReviewDoc,
  type UserDoc,
  type VolunteerProfileDoc,
} from '../models';
import { rooms } from '../realtime/socket';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors';
import { escapeRegex, iso, publicCode, round2, same, toPoint } from '../utils/misc';
import { activeArea, activeCategory } from './catalog';
import { ngoMemberIds, verifiedNgosFor } from './people';
import { eventsFor, firstName, householdContact, presentEvent, presentImage, presentRequests, requestAccess } from './present';
import { runWorkflow } from './workflow';

const MAX_OPEN_REQUESTS = 5;

export async function createRequest(actor: Actor, input: RequestInput): Promise<RequestDTO> {
  const [category, area] = await Promise.all([activeCategory(input.category), activeArea(input.area)]);
  const open = await BeneficiaryRequest.countDocuments({ beneficiary: actor.user._id, status: { $in: OPEN_REQUEST_STATUSES } });
  if (open >= MAX_OPEN_REQUESTS) {
    throw conflict(`You already have ${open} open requests. Wait for one to finish, or cancel one you no longer need.`);
  }
  const request = await runWorkflow(actor, async (fx) => {
    const [doc] = await BeneficiaryRequest.create([
      {
        code: publicCode('R'),
        beneficiary: actor.user._id,
        category: category._id,
        items: input.items,
        quantity: input.quantity,
        people: input.people,
        urgency: input.urgency,
        address: input.address,
        area: area._id,
        location: input.location ? toPoint(input.location) : area.center,
        exact: Boolean(input.location),
        notes: input.notes ?? null,
        isDemo: actor.user.isDemo,
      },
    ]);
    const r = doc!.toObject() as BeneficiaryRequestDoc;
    await fx.timeline({ request: r._id, type: 'request.submitted', message: 'Request sent', audience: ['beneficiary', 'ngo', 'admin'] });
    await fx.audit('request.created', { type: 'request', id: r._id, label: r.code });
    await fx.notify([actor.user._id], {
      type: 'request.submitted',
      title: 'Your request was sent',
      body: `Verified NGOs in ${area.name} can now review ${r.code}.`,
      link: `/beneficiary/requests/${String(r._id)}`,
    });
    const ngos = await verifiedNgosFor(area._id, category._id);
    await fx.notify(ngos.flatMap((n) => n.members.map((m) => m.user)), {
      type: 'request.new',
      title: 'New request for help',
      body: `${category.name} for ${r.people} ${r.people === 1 ? 'person' : 'people'} in ${area.name}.`,
      link: `/ngo/requests/${String(r._id)}`,
    });
    fx.requestChanged(r);
    fx.send(ngos.map((n) => rooms.ngo(n._id)), 'request:changed', { requestId: String(r._id), status: r.status });
    return r;
  });
  return (await presentRequests(actor, [request]))[0]!;
}

export interface RequestQuery {
  scope?: 'open' | 'mine';
  group?: 'active' | 'closed';
  status?: RequestStatus[];
  category?: string;
  area?: string;
  urgency?: RequestUrgency;
  search?: string;
  page: number;
  pageSize: number;
}

export function openRequestFilter(ngo: NgoProfileDoc): QueryFilter<BeneficiaryRequestDoc> {
  return {
    status: 'submitted',
    area: { $in: ngo.serviceAreas },
    ...(ngo.categories.length ? { category: { $in: ngo.categories } } : {}),
  };
}

export async function listRequests(actor: Actor, q: RequestQuery): Promise<Page<RequestDTO>> {
  const and: QueryFilter<BeneficiaryRequestDoc>[] = [];
  const role = actor.user.role;
  if (role === 'beneficiary') and.push({ beneficiary: actor.user._id });
  else if (role === 'ngo') {
    if (!actor.ngo) throw forbidden();
    if (q.scope === 'open') {
      if (actor.ngo.verificationStatus !== 'verified') return { items: [], page: 1, pageSize: q.pageSize, total: 0 };
      and.push(openRequestFilter(actor.ngo));
    } else and.push({ ngo: actor.ngo._id });
  } else if (role !== 'admin') throw forbidden();

  if (q.group === 'active') and.push({ status: { $in: OPEN_REQUEST_STATUSES } });
  if (q.group === 'closed') and.push({ status: { $in: ['received', 'rejected', 'cancelled'] } });
  if (q.status?.length) and.push({ status: { $in: q.status } });
  if (q.category) and.push({ category: q.category });
  if (q.area) and.push({ area: q.area });
  if (q.urgency) and.push({ urgency: q.urgency });
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), 'i');
    and.push({ $or: [{ items: re }, { code: re }] });
  }
  const filter: QueryFilter<BeneficiaryRequestDoc> = and.length ? { $and: and } : {};
  // Open requests are shown oldest first so nobody is left waiting at the bottom.
  const sort: Record<string, 1 | -1> = q.scope === 'open' ? { createdAt: 1 } : { createdAt: -1 };
  const [rows, total] = await Promise.all([
    BeneficiaryRequest.find(filter).sort(sort).skip((q.page - 1) * q.pageSize).limit(q.pageSize).lean<BeneficiaryRequestDoc[]>(),
    BeneficiaryRequest.countDocuments(filter),
  ]);
  return { items: await presentRequests(actor, rows), page: q.page, pageSize: q.pageSize, total };
}

export async function getRequest(actor: Actor, id: string): Promise<RequestDetailDTO> {
  const r = await BeneficiaryRequest.findById(id).lean<BeneficiaryRequestDoc>();
  const access = r ? requestAccess(actor, r) : null;
  if (!r || !access) throw notFound('This request');
  const [base] = await presentRequests(actor, [r]);
  const events = await ActivityEvent.find({ request: id, ...eventsFor(actor.user.role, actor.ngo?._id) })
    .sort({ at: 1 })
    .lean<ActivityEventDoc[]>();
  return {
    ...base!,
    allocation: access === 'open' ? null : await currentAllocation(actor, r),
    timeline: events.map(presentEvent),
  };
}

/** Admins may need to call a household, for example about a problem report. Every time is recorded. */
export async function openHouseholdContact(actor: Actor, id: string): Promise<HouseholdContact> {
  const r = await BeneficiaryRequest.findById(id).lean<BeneficiaryRequestDoc>();
  if (!r) throw notFound('This request');
  const user = await User.findById(r.beneficiary).select('name phone').lean<UserDoc>();
  await runWorkflow(actor, (fx) => fx.audit('request.contact_opened', { type: 'request', id: r._id, label: r.code }));
  return householdContact(r, user);
}

async function currentAllocation(actor: Actor, r: BeneficiaryRequestDoc): Promise<RequestDetailDTO['allocation']> {
  const a = await Allocation.findOne({ request: r._id, status: { $ne: 'cancelled' } }).sort({ createdAt: -1 }).lean<AllocationDoc>();
  if (!a) return null;
  const [donation, assignment] = await Promise.all([
    Donation.findById(a.donation).select('title').lean<DonationDoc>(),
    VolunteerAssignment.findOne({ allocation: a._id, status: { $nin: ['declined', 'cancelled', 'failed'] } })
      .sort({ createdAt: -1 })
      .lean<AssignmentDoc>(),
  ]);
  const [user, profile, proofs, review] = await Promise.all([
    assignment ? User.findById(assignment.volunteer).select('name phone').lean<UserDoc>() : null,
    assignment ? VolunteerProfile.findById(assignment.volunteerProfile).select('vehicle').lean<VolunteerProfileDoc>() : null,
    assignment
      ? DonationImage.find({ assignment: assignment._id, kind: 'delivery_proof' }).sort({ createdAt: 1 }).lean<DonationImageDoc[]>()
      : ([] as DonationImageDoc[]),
    Review.findOne({ allocation: a._id, author: actor.user._id }).lean<ReviewDoc>(),
  ]);
  const staff = actor.user.role !== 'beneficiary';
  const onTheWay = assignment !== null && ['picked_up', 'en_route_delivery'].includes(assignment.status);
  return {
    id: String(a._id),
    amount: round2(a.amount),
    unit: a.unit,
    donationTitle: donation?.title ?? 'Donation',
    status: a.status,
    volunteer:
      assignment && user && (staff || assignment.status !== 'assigned')
        ? {
            name: staff ? user.name : firstName(user.name),
            phone: staff || onTheWay ? user.phone : null,
            vehicle: profile?.vehicle ?? 'motorbike',
          }
        : null,
    assignmentId: assignment ? String(assignment._id) : null,
    assignmentStatus: assignment?.status ?? null,
    deliveredAt: iso(assignment?.deliveredAt),
    proofs: proofs.map(presentImage),
    myReview: review ? { rating: review.rating, comment: review.comment ?? null } : null,
  };
}

type ReviewStatus = 'in_review' | 'approved' | 'rejected' | 'submitted' | 'cancelled';
const REVIEW_MESSAGES: Record<ReviewStatus, string> = {
  in_review: 'started reviewing the request',
  approved: 'approved the request',
  rejected: 'did not approve the request',
  submitted: 'returned the request so another NGO can help',
  cancelled: 'Request cancelled',
};

/** NGO review steps, and cancelling by the household itself. */
export async function setRequestStatus(actor: Actor, id: string, status: ReviewStatus, note?: string): Promise<RequestDTO> {
  const current = await BeneficiaryRequest.findById(id).lean<BeneficiaryRequestDoc>();
  const access = current ? requestAccess(actor, current) : null;
  if (!current || !access) throw notFound('This request');

  if (status === 'cancelled') {
    if (access !== 'owner' && access !== 'admin') throw forbidden('Only the person who made the request can cancel it');
    if (access === 'admin' && !note) throw badRequest('Give a reason', { note: 'The household reads this' });
  } else if (actor.user.role !== 'ngo') {
    throw forbidden('Only an NGO can review requests');
  }
  if (!canTransition(REQUEST_TRANSITIONS, current.status, status)) {
    if (status === 'in_review' && current.ngo && !same(current.ngo, actor.ngo?._id)) throw conflict('Another NGO is already reviewing this request');
    if (status === 'cancelled') throw conflict('A donation is already on its way for this request, so it can no longer be cancelled here. Contact the NGO.');
    throw conflict('This request has moved on. Refresh to see its latest status.');
  }

  const request = await runWorkflow(actor, async (fx) => {
    const claiming = status === 'in_review';
    const r = await BeneficiaryRequest.findOneAndUpdate(
      { _id: id, status: current.status, ...(claiming ? { ngo: null } : {}) },
      {
        $set: {
          status,
          ...(claiming ? { ngo: (actor as NgoActor).ngo._id, reviewedBy: actor.user._id } : {}),
          ...(status === 'submitted' ? { ngo: null, reviewedBy: null, decisionNote: null } : {}),
          ...(status === 'approved' ? { approvedAt: new Date(), decisionNote: note ?? null } : {}),
          ...(status === 'rejected' || status === 'cancelled' ? { decisionNote: note ?? null } : {}),
        },
      },
      { returnDocument: 'after' },
    ).lean<BeneficiaryRequestDoc>();
    if (!r) throw conflict(claiming ? 'Another NGO has just started reviewing this request' : 'This request has just changed. Refresh and try again.');

    const by = actor.ngo?.name ?? '';
    await fx.timeline({
      request: r._id,
      type: `request.${status}`,
      message: status === 'cancelled' ? REVIEW_MESSAGES.cancelled : `${by} ${REVIEW_MESSAGES[status]}`,
      note: note ?? null,
      audience: ['beneficiary', 'ngo', 'admin'],
    });
    await fx.audit(`request.${status}`, { type: 'request', id: r._id, label: r.code }, note ? { note } : undefined);
    const link = `/beneficiary/requests/${id}`;
    if (status === 'approved') {
      await fx.notify([r.beneficiary], { type: 'request.approved', title: 'Your request is approved', body: `${by} is looking for a donation for you.`, link });
    } else if (status === 'rejected') {
      await fx.notify([r.beneficiary], { type: 'request.rejected', title: 'Your request was not approved', body: note ?? '', link });
    } else if (status === 'in_review') {
      await fx.notify([r.beneficiary], { type: 'request.in_review', title: 'An NGO is reviewing your request', body: `${by} may call you to confirm details.`, link });
    } else if (status === 'cancelled') {
      if (access === 'admin') await fx.notify([r.beneficiary], { type: 'request.cancelled', title: 'Your request was cancelled', body: note ?? '', link });
      if (r.ngo) await fx.notify(await ngoMemberIds(r.ngo), { type: 'request.cancelled', title: `Request ${r.code} was cancelled`, body: note ?? 'The household no longer needs it.', link: `/ngo/requests/${id}` });
    }
    fx.requestChanged(r, true);
    return r;
  });
  return (await presentRequests(actor, [request]))[0]!;
}
