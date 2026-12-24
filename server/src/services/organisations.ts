/** NGO directory, volunteers and verification. */
import type { QueryFilter } from 'mongoose';
import { distanceKm, type Availability, type LatLng, type NgoDTO, type Page, type VerificationStatus, type VolunteerDTO } from '@milbaant/shared';
import type { Actor, NgoActor } from '../middleware/auth';
import { NgoProfile, User, VolunteerAssignment, VolunteerProfile, type NgoProfileDoc, type UserDoc, type VolunteerProfileDoc } from '../models';
import { rooms } from '../realtime/socket';
import { conflict, forbidden, notFound } from '../utils/errors';
import { escapeRegex, same } from '../utils/misc';
import { catalog } from './catalog';
import { completedByNgo } from './donations';
import { ngoBase, presentNgo, presentVolunteers } from './present';
import { getSettings } from './settings';
import { runWorkflow } from './workflow';

/* ------------------------------------------------------------------ NGOs */

export interface NgoQuery {
  near?: LatLng;
  area?: string;
  category?: string;
  status?: VerificationStatus;
  search?: string;
  page: number;
  pageSize: number;
}

/** Everyone signed in sees verified NGOs. Only admins see the others. */
export async function listNgos(actor: Actor, q: NgoQuery): Promise<Page<NgoDTO>> {
  const and: QueryFilter<NgoProfileDoc>[] = [];
  if (actor.user.role !== 'admin') and.push({ verificationStatus: 'verified' });
  else if (q.status) and.push({ verificationStatus: q.status });
  if (q.area) and.push({ serviceAreas: q.area });
  if (q.category) and.push({ $or: [{ categories: { $size: 0 } }, { categories: q.category }] });
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), 'i');
    and.push({ $or: [{ name: re }, { registrationNumber: re }] });
  }
  const filter: QueryFilter<NgoProfileDoc> = and.length ? { $and: and } : {};
  const c = await catalog();
  let rows = await NgoProfile.find(filter).sort({ createdAt: -1 }).limit(500).lean<NgoProfileDoc[]>();
  if (q.near) {
    const near = q.near;
    const far = (n: NgoProfileDoc) => {
      const base = ngoBase(n, c);
      return base ? distanceKm(near, base) : Infinity;
    };
    rows = rows.sort((a, b) => far(a) - far(b));
  }
  const total = rows.length;
  const page = rows.slice((q.page - 1) * q.pageSize, q.page * q.pageSize);
  const completed = await completedByNgo(page.map((n) => n._id));
  const items = await Promise.all(page.map((n) => presentNgo(n, { from: q.near ?? null, completed: completed.get(String(n._id)) ?? 0 })));
  // Contact and registration details of unverified applicants are for admins only, so nothing else to hide here.
  return { items, page: q.page, pageSize: q.pageSize, total };
}

export async function getNgo(actor: Actor, id: string, near?: LatLng): Promise<NgoDTO> {
  const n = await NgoProfile.findById(id).lean<NgoProfileDoc>();
  const visible = n && (n.verificationStatus === 'verified' || actor.user.role === 'admin' || same(n._id, actor.ngo?._id));
  if (!n || !visible) throw notFound('This NGO');
  const completed = await completedByNgo([n._id]);
  return presentNgo(n, { from: near ?? null, completed: completed.get(id) ?? 0 });
}

export async function verifyNgo(actor: Actor, id: string, decision: 'verified' | 'rejected' | 'suspended', note?: string): Promise<NgoDTO> {
  const ngo = await runWorkflow(actor, async (fx) => {
    const n = await NgoProfile.findByIdAndUpdate(
      id,
      {
        $set: {
          verificationStatus: decision,
          verificationNote: note ?? null,
          verifiedBy: actor.user._id,
          verifiedAt: decision === 'verified' ? new Date() : null,
        },
      },
      { returnDocument: 'after' },
    ).lean<NgoProfileDoc>();
    if (!n) throw notFound('This NGO');
    await fx.audit(`ngo.${decision}`, { type: 'ngo', id: n._id, label: n.name }, note ? { note } : undefined);
    const text = {
      verified: { title: 'Your organisation is verified', body: 'You can now accept donations and review requests.' },
      rejected: { title: 'Your organisation was not approved', body: `${note ?? ''} Correct your profile or documents and it will be checked again.` },
      suspended: { title: 'Your organisation is suspended', body: note ?? '' },
    }[decision];
    await fx.notify(n.members.map((m) => m.user), { type: `ngo.${decision}`, ...text, link: '/ngo/organisation' });
    fx.send([rooms.ngo(n._id)], 'verification:changed', { status: decision });
    return n;
  });
  return presentNgo(ngo);
}

/* ------------------------------------------------------------------ Volunteers */

export interface VolunteerQuery {
  /** Volunteers this NGO could send right now. */
  assignable?: boolean;
  status?: VerificationStatus;
  availability?: Availability;
  area?: string;
  search?: string;
  page: number;
  pageSize: number;
}

export async function listVolunteers(actor: Actor, q: VolunteerQuery): Promise<Page<VolunteerDTO>> {
  const and: QueryFilter<VolunteerProfileDoc>[] = [];
  if (actor.user.role === 'ngo') {
    if (!actor.ngo) throw forbidden();
    // Own volunteers in any state, plus verified independent volunteers in the same areas.
    and.push({
      $or: [{ ngo: actor.ngo._id }, { ngo: null, verificationStatus: 'verified', serviceAreas: { $in: actor.ngo.serviceAreas } }],
    });
  } else if (actor.user.role !== 'admin') throw forbidden();
  if (q.assignable) {
    const { maxActiveTasksPerVolunteer } = await getSettings();
    and.push({ verificationStatus: 'verified', availability: 'available', activeTasks: { $lt: maxActiveTasksPerVolunteer } });
  }
  if (q.status) and.push({ verificationStatus: q.status });
  if (q.availability) and.push({ availability: q.availability });
  if (q.area) and.push({ serviceAreas: q.area });
  const userFilter: QueryFilter<UserDoc> = { role: 'volunteer' };
  if (q.assignable) userFilter.status = 'active';
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), 'i');
    userFilter.$or = [{ name: re }, { email: re }, { phone: re }];
  }
  if (q.search || q.assignable) {
    const users = await User.find(userFilter).select('_id').lean<UserDoc[]>();
    and.push({ user: { $in: users.map((u) => u._id) } });
  }
  const filter: QueryFilter<VolunteerProfileDoc> = and.length ? { $and: and } : {};
  const [rows, total] = await Promise.all([
    VolunteerProfile.find(filter).sort({ verificationStatus: 1, activeTasks: 1, createdAt: -1 }).skip((q.page - 1) * q.pageSize).limit(q.pageSize).lean<VolunteerProfileDoc[]>(),
    VolunteerProfile.countDocuments(filter),
  ]);
  return { items: await presentVolunteers(rows), page: q.page, pageSize: q.pageSize, total };
}

export async function getVolunteer(actor: Actor, id: string): Promise<VolunteerDTO> {
  const v = await VolunteerProfile.findById(id).lean<VolunteerProfileDoc>();
  const visible = v && (actor.user.role === 'admin' || (actor.ngo && (same(v.ngo, actor.ngo._id) || (!v.ngo && v.verificationStatus === 'verified'))));
  if (!v || !visible) throw notFound('This volunteer');
  return (await presentVolunteers([v]))[0]!;
}

export async function verifyVolunteer(actor: Actor, id: string, decision: 'verified' | 'rejected' | 'suspended', note?: string): Promise<VolunteerDTO> {
  const before = await VolunteerProfile.findById(id).lean<VolunteerProfileDoc>();
  if (!before) throw notFound('This volunteer');
  if (actor.user.role === 'ngo') {
    if (actor.ngo?.verificationStatus !== 'verified') throw forbidden('Your organisation must be verified before it can verify volunteers');
    if (!same(before.ngo, (actor as NgoActor).ngo._id)) throw forbidden('You can only verify volunteers who signed up with your organisation');
  }
  if (decision !== 'verified' && before.activeTasks > 0) {
    throw conflict('This volunteer has an active delivery. Reassign it first.');
  }
  const volunteer = await runWorkflow(actor, async (fx) => {
    const v = (await VolunteerProfile.findByIdAndUpdate(
      id,
      {
        $set: {
          verificationStatus: decision,
          verificationNote: note ?? null,
          verifiedBy: actor.user._id,
          verifiedAt: decision === 'verified' ? new Date() : null,
          ...(decision === 'verified' ? {} : { availability: 'offline' }),
        },
      },
      { returnDocument: 'after' },
    ).lean<VolunteerProfileDoc>())!;
    const user = (await User.findById(v.user).lean<UserDoc>())!;
    await fx.audit(`volunteer.${decision}`, { type: 'volunteer', id: v._id, label: user.name }, note ? { note } : undefined);
    const text = {
      verified: { title: 'You are verified', body: 'Switch yourself to Available to start receiving deliveries.' },
      rejected: { title: 'Your account was not approved', body: note ?? '' },
      suspended: { title: 'Your account is suspended', body: note ?? '' },
    }[decision];
    await fx.notify([v.user], { type: `volunteer.${decision}`, ...text, link: '/volunteer' });
    fx.send([rooms.user(v.user)], 'verification:changed', { status: decision });
    return v;
  });
  return (await presentVolunteers([volunteer]))[0]!;
}

export async function setAvailability(actor: Actor, availability: Availability): Promise<void> {
  if (!actor.volunteer) throw forbidden();
  if (availability !== 'offline' && actor.volunteer.verificationStatus !== 'verified') {
    throw forbidden('You can switch to Available once your account is verified');
  }
  if (availability === 'offline' && (await VolunteerAssignment.exists({ volunteer: actor.user._id, status: { $in: ['accepted', 'en_route_pickup', 'picked_up', 'en_route_delivery'] } }))) {
    throw conflict('Finish your active delivery before going offline');
  }
  await VolunteerProfile.updateOne({ _id: actor.volunteer._id }, { $set: { availability } });
}
