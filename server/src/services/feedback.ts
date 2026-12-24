/** Complaints and reviews. */
import type { QueryFilter } from 'mongoose';
import { z } from 'zod';
import { COMPLAINT_STATUS, COMPLAINT_TYPE_LABEL, type ComplaintDTO, type ComplaintStatus, type Page, type complaintSchema, type complaintUpdateSchema, type reviewSchema } from '@milbaant/shared';
import type { Actor } from '../middleware/auth';
import {
  Allocation,
  BeneficiaryRequest,
  Complaint,
  Donation,
  NgoProfile,
  Review,
  User,
  VolunteerAssignment,
  VolunteerProfile,
  type AllocationDoc,
  type AssignmentDoc,
  type BeneficiaryRequestDoc,
  type ComplaintDoc,
  type DonationDoc,
  type UserDoc,
} from '../models';
import { AppError, conflict, forbidden, notFound } from '../utils/errors';
import { compact, escapeRegex, iso, publicCode, same } from '../utils/misc';
import { adminIds, ngoMemberIds } from './people';
import { donationAccess, requestAccess } from './present';
import { runWorkflow } from './workflow';

async function presentComplaints(rows: ComplaintDoc[]): Promise<ComplaintDTO[]> {
  const [users, donations, requests] = await Promise.all([
    User.find({ _id: { $in: rows.map((c) => c.raisedBy) } }).select('name').lean<UserDoc[]>(),
    Donation.find({ _id: { $in: compact(rows.map((c) => c.donation)) } }).select('code title').lean<DonationDoc[]>(),
    BeneficiaryRequest.find({ _id: { $in: compact(rows.map((c) => c.request)) } }).select('code').lean<BeneficiaryRequestDoc[]>(),
  ]);
  return rows.map((c) => {
    const donation = donations.find((d) => same(d._id, c.donation));
    const request = requests.find((r) => same(r._id, c.request));
    return {
      id: String(c._id),
      code: c.code,
      type: c.type,
      subject: c.subject,
      description: c.description,
      status: c.status,
      resolution: c.resolution ?? null,
      raisedBy: { id: String(c.raisedBy), name: users.find((u) => same(u._id, c.raisedBy))?.name ?? 'Removed account', role: c.raisedRole },
      donation: donation ? { id: String(donation._id), code: donation.code, title: donation.title } : null,
      request: request ? { id: String(request._id), code: request.code } : null,
      createdAt: iso(c.createdAt)!,
      updatedAt: iso(c.updatedAt)!,
    };
  });
}

export async function createComplaint(actor: Actor, input: z.output<typeof complaintSchema>): Promise<ComplaintDTO> {
  // A report may only point at records this person can already see.
  let ngo = actor.ngo?._id ?? null;
  let donationId = input.donationId;
  let requestId = input.requestId;
  if (input.assignmentId) {
    const a = await VolunteerAssignment.findById(input.assignmentId).lean<AssignmentDoc>();
    const involved = a && (same(a.volunteer, actor.user._id) || same(a.ngo, actor.ngo?._id));
    if (!a || !involved) throw notFound('This delivery');
    ngo = a.ngo;
    donationId ??= String(a.donation);
  }
  if (donationId && !input.assignmentId) {
    const d = await Donation.findById(donationId).lean<DonationDoc>();
    if (!d || !donationAccess(actor, d)) throw notFound('This donation');
    ngo = d.ngo ?? ngo;
  }
  if (requestId) {
    const r = await BeneficiaryRequest.findById(requestId).lean<BeneficiaryRequestDoc>();
    if (!r || !requestAccess(actor, r)) throw notFound('This request');
    ngo = r.ngo ?? ngo;
  }
  const complaint = await runWorkflow(actor, async (fx) => {
    const [doc] = await Complaint.create([
      {
        code: publicCode('C'),
        raisedBy: actor.user._id,
        raisedRole: actor.user.role,
        type: input.type,
        subject: input.subject,
        description: input.description,
        donation: donationId ?? null,
        request: requestId ?? null,
        assignment: input.assignmentId ?? null,
        ngo,
        isDemo: actor.user.isDemo,
      },
    ]);
    const c = doc!.toObject() as ComplaintDoc;
    await fx.audit('complaint.created', { type: 'complaint', id: c._id, label: c.code });
    const message = { type: 'complaint.new', title: `Problem reported: ${COMPLAINT_TYPE_LABEL[c.type]}`, body: c.subject };
    await fx.notify(await adminIds(), { ...message, link: `/admin/complaints/${String(c._id)}` });
    if (ngo && actor.user.role !== 'ngo') await fx.notify(await ngoMemberIds(ngo), { ...message, link: donationId ? `/ngo/donations/${donationId}` : '/ngo' });
    return c;
  });
  return (await presentComplaints([complaint]))[0]!;
}

export interface ComplaintQuery {
  status?: ComplaintStatus[];
  search?: string;
  page: number;
  pageSize: number;
}
export async function listComplaints(actor: Actor, q: ComplaintQuery): Promise<Page<ComplaintDTO>> {
  const and: QueryFilter<ComplaintDoc>[] = [];
  if (actor.user.role === 'ngo') and.push({ $or: [{ raisedBy: actor.user._id }, { ngo: actor.ngo?._id ?? null }] });
  else if (actor.user.role !== 'admin') and.push({ raisedBy: actor.user._id });
  if (q.status?.length) and.push({ status: { $in: q.status } });
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), 'i');
    and.push({ $or: [{ code: re }, { subject: re }] });
  }
  const filter: QueryFilter<ComplaintDoc> = and.length ? { $and: and } : {};
  const [rows, total] = await Promise.all([
    Complaint.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.pageSize).limit(q.pageSize).lean<ComplaintDoc[]>(),
    Complaint.countDocuments(filter),
  ]);
  return { items: await presentComplaints(rows), page: q.page, pageSize: q.pageSize, total };
}
export async function getComplaint(actor: Actor, id: string): Promise<ComplaintDTO> {
  const c = await Complaint.findById(id).lean<ComplaintDoc>();
  const visible = c && (actor.user.role === 'admin' || same(c.raisedBy, actor.user._id) || (actor.ngo && same(c.ngo, actor.ngo._id)));
  if (!c || !visible) throw notFound('This report');
  return (await presentComplaints([c]))[0]!;
}

export async function updateComplaint(actor: Actor, id: string, input: z.output<typeof complaintUpdateSchema>): Promise<ComplaintDTO> {
  const closed = input.status === 'resolved' || input.status === 'dismissed';
  const complaint = await runWorkflow(actor, async (fx) => {
    const c = await Complaint.findByIdAndUpdate(
      id,
      { $set: { status: input.status, handledBy: actor.user._id, ...(closed ? { resolution: input.resolution, resolvedAt: new Date() } : { resolvedAt: null }) } },
      { returnDocument: 'after' },
    ).lean<ComplaintDoc>();
    if (!c) throw notFound('This report');
    await fx.audit(`complaint.${input.status}`, { type: 'complaint', id: c._id, label: c.code });
    await fx.notify([c.raisedBy], {
      type: 'complaint.updated',
      title: `Your report ${c.code}: ${COMPLAINT_STATUS[c.status].label.toLowerCase()}`,
      body: closed ? (input.resolution ?? '') : 'The platform team is looking into it.',
      link: '/reports',
    });
    return c;
  });
  return (await presentComplaints([complaint]))[0]!;
}

/* ------------------------------------------------------------------ Reviews */

/** Donors rate the NGO. Households rate the volunteer or the NGO. NGOs rate the volunteer. */
export async function createReview(actor: Actor, input: z.output<typeof reviewSchema>): Promise<void> {
  const a = await Allocation.findById(input.allocationId).lean<AllocationDoc>();
  if (!a) throw notFound('This delivery');
  const role = actor.user.role;
  const donation = await Donation.findById(a.donation).select('donor').lean<DonationDoc>();
  const involved =
    (role === 'donor' && same(donation?.donor, actor.user._id) && input.target === 'ngo') ||
    (role === 'beneficiary' && same(a.beneficiary, actor.user._id)) ||
    (role === 'ngo' && same(a.ngo, actor.ngo?._id) && input.target === 'volunteer');
  if (!involved) throw forbidden('You can only rate deliveries you were part of');
  if (!['delivered', 'completed'].includes(a.status)) throw conflict('You can leave a rating once the delivery has arrived');

  let targetId = a.ngo;
  if (input.target === 'volunteer') {
    const assignment = await VolunteerAssignment.findOne({ allocation: a._id, status: 'delivered' }).lean<AssignmentDoc>();
    if (!assignment) throw notFound('The volunteer');
    targetId = assignment.volunteerProfile;
  }
  await runWorkflow(actor, async () => {
    await Review.create([
      { allocation: a._id, donation: a.donation, author: actor.user._id, authorRole: role, target: input.target, targetId, rating: input.rating, comment: input.comment ?? null },
    ]).catch((error: { code?: number }) => {
      throw error.code === 11000 ? new AppError(409, 'conflict', 'You have already rated this delivery') : error;
    });
    const change = { $inc: { ratingSum: input.rating, ratingCount: 1 } };
    if (input.target === 'ngo') await NgoProfile.updateOne({ _id: targetId }, change);
    else await VolunteerProfile.updateOne({ _id: targetId }, change);
  });
}
