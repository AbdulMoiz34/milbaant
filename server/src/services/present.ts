/** Builds API responses. Everything that hides private details from a viewer lives here. */
import type { QueryFilter } from 'mongoose';
import {
  distanceKm,
  donationUrgency,
  type AllocationDTO,
  type AssignmentDTO,
  type AssignmentSummary,
  type CategoryGroup,
  type DocumentDTO,
  type DonationDTO,
  type EventDTO,
  type HouseholdContact,
  type ImageDTO,
  type LatLng,
  type NgoDTO,
  type PipelineStage,
  type Ref,
  type RequestDTO,
  type Role,
  type UserDTO,
  type VolunteerDTO,
} from '@milbaant/shared';
import {
  Allocation,
  BeneficiaryRequest,
  Donation,
  DonationImage,
  DonorProfile,
  NgoProfile,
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
  type DonorProfileDoc,
  type NgoProfileDoc,
  type ReviewDoc,
  type UserDoc,
  type VerificationDocumentDoc,
  type VolunteerProfileDoc,
} from '../models';
import { compact, iso, round2, same, toLatLng, type Id } from '../utils/misc';
import { catalog } from './catalog';
import type { Session } from './session';

type Catalog = Awaited<ReturnType<typeof catalog>>;
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

const ref = (map: Map<string, { name: string }>, id: unknown): Ref => ({
  id: String(id),
  name: map.get(String(id))?.name ?? 'Removed',
});
const categoryRef = (c: Catalog, id: unknown): { id: string; name: string; group: CategoryGroup; icon: string } => {
  const found = c.categories.get(String(id));
  return { id: String(id), name: found?.name ?? 'Removed category', group: found?.group ?? 'food', icon: found?.icon ?? 'package' };
};
const rating = (sum: number, count: number) => (count ? { average: Math.round((sum / count) * 10) / 10, count } : null);
const byId = <T extends { _id: unknown }>(rows: T[]) => new Map(rows.map((r) => [String(r._id), r]));

/* ------------------------------------------------------------------ People */

export const presentUser = (u: UserDoc): UserDTO => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  status: u.status,
  isDemo: u.isDemo,
  createdAt: iso(u.createdAt)!,
  lastLoginAt: iso(u.lastLoginAt),
});

export async function presentNgo(n: NgoProfileDoc, extra: { from?: LatLng | null; completed?: number } = {}): Promise<NgoDTO> {
  const c = await catalog();
  const location = toLatLng(n.location);
  const base = location ?? ngoBase(n, c);
  return {
    id: String(n._id),
    name: n.name,
    registrationNumber: n.registrationNumber,
    description: n.description ?? null,
    phone: n.phone,
    email: n.email,
    address: n.address,
    location,
    serviceAreas: n.serviceAreas.map((a) => ref(c.areas, a)),
    categories: n.categories.map((x) => ref(c.categories, x)),
    verificationStatus: n.verificationStatus,
    verificationNote: n.verificationNote ?? null,
    verifiedAt: iso(n.verifiedAt),
    rating: rating(n.ratingSum, n.ratingCount),
    isDemo: n.isDemo,
    createdAt: iso(n.createdAt)!,
    ...(extra.from && base ? { distanceKm: Math.round(distanceKm(extra.from, base) * 10) / 10 } : {}),
    ...(extra.completed !== undefined ? { completedDonations: extra.completed } : {}),
  };
}

/** Where to measure distance from: the NGO office, or its first service area. */
export function ngoBase(n: NgoProfileDoc, c: Catalog): LatLng | null {
  return toLatLng(n.location) ?? toLatLng(c.areas.get(String(n.serviceAreas[0]))?.center);
}

export async function presentVolunteers(rows: VolunteerProfileDoc[]): Promise<VolunteerDTO[]> {
  const c = await catalog();
  const [users, ngos] = await Promise.all([
    User.find({ _id: { $in: rows.map((v) => v.user) } }).lean<UserDoc[]>(),
    NgoProfile.find({ _id: { $in: compact(rows.map((v) => v.ngo)) } }).select('name').lean<NgoProfileDoc[]>(),
  ]);
  const userMap = byId(users);
  const ngoMap = byId(ngos);
  return rows.flatMap((v) => {
    const user = userMap.get(String(v.user));
    if (!user) return [];
    return [
      {
        id: String(v._id),
        userId: String(user._id),
        name: user.name,
        phone: user.phone,
        email: user.email,
        vehicle: v.vehicle,
        about: v.about ?? null,
        serviceAreas: v.serviceAreas.map((a) => ref(c.areas, a)),
        ngo: v.ngo ? ref(ngoMap, v.ngo) : null,
        availability: v.availability,
        verificationStatus: v.verificationStatus,
        verificationNote: v.verificationNote ?? null,
        activeTasks: v.activeTasks,
        completedTasks: v.completedTasks,
        rating: rating(v.ratingSum, v.ratingCount),
        isDemo: v.isDemo,
        createdAt: iso(v.createdAt)!,
      },
    ];
  });
}

/* ------------------------------------------------------------------ Media */

export const presentImage = (i: DonationImageDoc): ImageDTO => ({
  id: String(i._id),
  url: i.url,
  width: i.width,
  height: i.height,
  kind: i.kind,
  createdAt: iso(i.createdAt)!,
});
export const presentDocument = (d: VerificationDocumentDoc): DocumentDTO => ({
  id: String(d._id),
  type: d.type,
  fileName: d.fileName,
  mimeType: d.mimeType,
  sizeBytes: d.sizeBytes,
  url: `/api/media/documents/${String(d._id)}`,
  createdAt: iso(d.createdAt)!,
});

export const presentEvent = (e: ActivityEventDoc): EventDTO => ({
  id: String(e._id),
  type: e.type,
  message: e.message,
  actorRole: e.actorRole,
  actorName: e.actorRole === 'beneficiary' ? null : (e.actorName ?? null),
  note: e.note ?? null,
  at: iso(e.at)!,
});

/** Events a role may read. An NGO never sees what another NGO did. */
export function eventsFor(role: Role, ngoId?: Id): QueryFilter<ActivityEventDoc> {
  return role === 'ngo'
    ? { audience: { $in: [role] }, $or: [{ ngo: null }, ...(ngoId ? [{ ngo: ngoId }] : [])] }
    : { audience: { $in: [role] } };
}

/* ------------------------------------------------------------------ Donations */

export type DonationAccess = 'owner' | 'responsible' | 'open' | 'admin';

export function ngoCovers(ngo: NgoProfileDoc, d: Pick<DonationDoc, 'category'> & { area: unknown }): boolean {
  const inArea = ngo.serviceAreas.some((a) => same(a, d.area));
  const accepts = ngo.categories.length === 0 || ngo.categories.some((c) => same(c, d.category));
  return inArea && accepts;
}

export function donationAccess(viewer: Session, d: DonationDoc): DonationAccess | null {
  const role = viewer.user.role;
  if (role === 'admin') return 'admin';
  if (role === 'donor') return same(d.donor, viewer.user._id) ? 'owner' : null;
  if (role === 'ngo' && viewer.ngo) {
    if (same(d.ngo, viewer.ngo._id)) return 'responsible';
    if (d.status === 'submitted' && viewer.ngo.verificationStatus === 'verified' && ngoCovers(viewer.ngo, { category: d.category, area: d.pickup.area })) {
      return 'open';
    }
  }
  return null;
}

export function pipelineStage(d: DonationDoc, ngoId: unknown): PipelineStage | undefined {
  switch (d.status) {
    case 'submitted': {
      const touched = d.ngoResponses.some((r) => same(r.ngo, ngoId)) || d.infoRequests.some((q) => same(q.ngo, ngoId));
      return touched ? 'review' : 'new';
    }
    case 'accepted':
    case 'allocated':
      return 'accepted';
    case 'assigned':
      return 'volunteer_assigned';
    case 'picked_up':
      return 'pickup';
    case 'in_transit':
    case 'delivered':
      return 'delivery';
    case 'completed':
      return 'completed';
    default:
      return undefined;
  }
}

export async function presentDonations(viewer: Session, rows: DonationDoc[]): Promise<DonationDTO[]> {
  const c = await catalog();
  const ids = rows.map((d) => d._id);
  const donorIds = rows.map((d) => d.donor);
  const ngoIds = compact([...rows.map((d) => d.ngo), ...rows.flatMap((d) => d.infoRequests.map((q) => q.ngo))]);
  const [images, donors, donorProfiles, ngos] = await Promise.all([
    DonationImage.find({ donation: { $in: ids }, kind: 'donation' }).sort({ createdAt: 1 }).lean<DonationImageDoc[]>(),
    User.find({ _id: { $in: donorIds } }).lean<UserDoc[]>(),
    DonorProfile.find({ user: { $in: donorIds } }).lean<DonorProfileDoc[]>(),
    NgoProfile.find({ _id: { $in: ngoIds } }).select('name phone').lean<NgoProfileDoc[]>(),
  ]);
  const donorMap = byId(donors);
  const profileMap = new Map(donorProfiles.map((p) => [String(p.user), p]));
  const ngoMap = byId(ngos);
  const base = viewer.ngo ? ngoBase(viewer.ngo, c) : null;

  return rows.map((d) => {
    const access = donationAccess(viewer, d);
    const exact = access === 'owner' || access === 'responsible' || access === 'admin';
    const donor = donorMap.get(String(d.donor));
    const profile = profileMap.get(String(d.donor));
    const area = c.areas.get(String(d.pickup.area));
    const point = toLatLng(d.pickup.location)!;
    const ngo = d.ngo ? ngoMap.get(String(d.ngo)) : null;
    const questions = d.infoRequests.filter((q) => access === 'owner' || access === 'admin' || same(q.ngo, viewer.ngo?._id));
    const stage = viewer.ngo ? pipelineStage(d, viewer.ngo._id) : undefined;
    return {
      id: String(d._id),
      code: d.code,
      title: d.title,
      description: d.description ?? null,
      category: categoryRef(c, d.category),
      quantity: d.quantity,
      allocatedAmount: round2(d.allocatedAmount),
      remainingAmount: round2(d.quantity.amount - d.allocatedAmount),
      boxes: d.boxes ?? null,
      servings: d.servings ?? null,
      condition: d.condition,
      preparedAt: iso(d.preparedAt),
      safeUntil: iso(d.safeUntil),
      urgency: donationUrgency({ safeUntil: d.safeUntil, pickupBy: d.pickup.windowEnd }),
      pickup: {
        area: ref(c.areas, d.pickup.area),
        address: exact ? d.pickup.address : null,
        location: exact ? point : toLatLng(area?.center),
        exactLocation: exact && d.pickup.exact,
        windowStart: iso(d.pickup.windowStart)!,
        windowEnd: iso(d.pickup.windowEnd)!,
        contactPhone: exact ? (d.pickup.contactPhone ?? donor?.phone ?? null) : null,
        instructions: exact ? (d.pickup.instructions ?? null) : null,
      },
      donor: {
        id: String(d.donor),
        name: profile?.organizationName ?? donor?.name ?? 'Donor',
        phone: exact ? (donor?.phone ?? null) : null,
        type: profile?.donorType ?? null,
      },
      ngo: ngo ? { id: String(ngo._id), name: ngo.name, phone: ngo.phone } : null,
      status: d.status,
      ...(stage ? { stage } : {}),
      source: d.source,
      images: images.filter((i) => same(i.donation, d._id)).map(presentImage),
      infoRequests: questions.map((q) => ({
        id: String(q._id),
        ngo: ref(ngoMap, q.ngo),
        question: q.question,
        askedAt: iso(q.askedAt)!,
        answer: q.answer ?? null,
        answeredAt: iso(q.answeredAt),
      })),
      issue: d.issue && access !== 'open' ? { message: d.issue.message, at: iso(d.issue.at)! } : null,
      closedReason: d.closedReason ?? null,
      ...(base ? { distanceKm: Math.round(distanceKm(base, point) * 10) / 10 } : {}),
      isDemo: d.isDemo,
      createdAt: iso(d.createdAt)!,
      updatedAt: iso(d.updatedAt)!,
    };
  });
}

/* ------------------------------------------------------------------ Allocations inside a donation */

export async function presentAllocations(viewer: Session, rows: AllocationDoc[], donation: DonationDoc): Promise<AllocationDTO[]> {
  if (!rows.length) return [];
  const c = await catalog();
  const role = viewer.user.role;
  const maySeeHousehold = role === 'ngo' || role === 'admin';
  const ids = rows.map((a) => a._id);
  const [assignments, requests, users, proofs, reviews] = await Promise.all([
    VolunteerAssignment.find({ allocation: { $in: ids } }).sort({ createdAt: -1 }).lean<AssignmentDoc[]>(),
    maySeeHousehold
      ? BeneficiaryRequest.find({ _id: { $in: rows.map((a) => a.request) } }).select('code area').lean<BeneficiaryRequestDoc[]>()
      : Promise.resolve([] as BeneficiaryRequestDoc[]),
    maySeeHousehold
      ? User.find({ _id: { $in: rows.map((a) => a.beneficiary) } }).select('name').lean<UserDoc[]>()
      : Promise.resolve([] as UserDoc[]),
    DonationImage.find({ donation: donation._id, kind: 'delivery_proof' }).select('assignment').lean<DonationImageDoc[]>(),
    Review.find({ allocation: { $in: ids }, author: viewer.user._id }).lean<ReviewDoc[]>(),
  ]);
  const summaries = await summariseAssignments(viewer, assignments);
  const userMap = byId(users);
  const requestMap = byId(requests);
  return rows.map((a) => {
    const own = assignments.filter((x) => same(x.allocation, a._id));
    // Show the current delivery, or the latest one when it has ended without being replaced.
    const current = own.find((x) => x.open) ?? own.find((x) => x.status === 'delivered') ?? (a.status === 'failed' ? own[0] : undefined);
    const request = requestMap.get(String(a.request));
    const review = reviews.find((r) => same(r.allocation, a._id));
    return {
      id: String(a._id),
      donation: { id: String(donation._id), code: donation.code, title: donation.title },
      amount: round2(a.amount),
      unit: a.unit,
      status: a.status,
      household: {
        label: a.people === 1 ? 'Household of 1' : `Household of ${a.people}`,
        people: a.people,
        area: maySeeHousehold && request ? ref(c.areas, request.area) : null,
        ...(maySeeHousehold && request
          ? {
              requestId: String(request._id),
              requestCode: request.code,
              ...(role === 'ngo' ? { name: userMap.get(String(a.beneficiary))?.name ?? 'Beneficiary' } : {}),
            }
          : {}),
      },
      assignment: current ? (summaries.get(String(current._id)) ?? null) : null,
      beneficiaryConfirmedAt: iso(a.beneficiaryConfirmedAt),
      ngoVerifiedAt: iso(a.ngoVerifiedAt),
      hasDeliveryProof: proofs.some((p) => own.some((x) => same(x._id, p.assignment))),
      myReview: review ? { rating: review.rating, comment: review.comment ?? null } : null,
      createdAt: iso(a.createdAt)!,
    };
  });
}
async function summariseAssignments(viewer: Session, rows: AssignmentDoc[]): Promise<Map<string, AssignmentSummary>> {
  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: rows.map((a) => a.volunteer) } }).select('name phone').lean<UserDoc[]>(),
    VolunteerProfile.find({ user: { $in: rows.map((a) => a.volunteer) } }).select('user vehicle').lean<VolunteerProfileDoc[]>(),
  ]);
  const userMap = byId(users);
  const vehicles = new Map(profiles.map((p) => [String(p.user), p.vehicle]));
  const staff = viewer.user.role === 'ngo' || viewer.user.role === 'admin';
  return new Map(
    rows.map((a) => {
      const user = userMap.get(String(a.volunteer));
      // Donors can call the volunteer only while the pickup is being arranged.
      const mayCall = staff || ['accepted', 'en_route_pickup'].includes(a.status);
      return [
        String(a._id),
        {
          id: String(a._id),
          code: a.code,
          status: a.status,
          volunteer: {
            id: String(a.volunteer),
            name: staff ? (user?.name ?? 'Volunteer') : firstName(user?.name ?? 'Volunteer'),
            phone: mayCall ? (user?.phone ?? null) : null,
            vehicle: vehicles.get(String(a.volunteer)) ?? 'motorbike',
          },
          updatedAt: iso(a.updatedAt)!,
        },
      ];
    }),
  );
}

/* ------------------------------------------------------------------ Requests */

export type RequestAccess = 'owner' | 'responsible' | 'open' | 'admin';
export function requestAccess(viewer: Session, r: BeneficiaryRequestDoc): RequestAccess | null {
  const role = viewer.user.role;
  if (role === 'admin') return 'admin';
  if (role === 'beneficiary') return same(r.beneficiary, viewer.user._id) ? 'owner' : null;
  if (role === 'ngo' && viewer.ngo) {
    if (same(r.ngo, viewer.ngo._id)) return 'responsible';
    if (r.status === 'submitted' && viewer.ngo.verificationStatus === 'verified' && ngoCovers(viewer.ngo, r)) return 'open';
  }
  return null;
}

export const householdContact = (r: BeneficiaryRequestDoc, user: UserDoc | null | undefined): HouseholdContact => ({
  name: user?.name ?? 'Beneficiary',
  phone: user?.phone ?? '',
  address: r.address,
  location: r.exact ? toLatLng(r.location) : null,
  notes: r.notes ?? null,
});

export async function presentRequests(viewer: Session, rows: BeneficiaryRequestDoc[], from?: LatLng | null): Promise<RequestDTO[]> {
  const c = await catalog();
  const [users, ngos] = await Promise.all([
    User.find({ _id: { $in: rows.map((r) => r.beneficiary) } }).select('name phone').lean<UserDoc[]>(),
    NgoProfile.find({ _id: { $in: compact(rows.map((r) => r.ngo)) } }).select('name').lean<NgoProfileDoc[]>(),
  ]);
  const userMap = byId(users);
  const ngoMap = byId(ngos);
  const base = from ?? (viewer.ngo ? ngoBase(viewer.ngo, c) : null);
  return rows.map((r) => {
    const access = requestAccess(viewer, r);
    // Name, phone and address stay hidden until an NGO takes responsibility for the request.
    // Admins see the request, and open contact details one by one through openHouseholdContact.
    const full = access === 'owner' || access === 'responsible';
    const user = userMap.get(String(r.beneficiary));
    const center = toLatLng(c.areas.get(String(r.area))?.center);
    return {
      id: String(r._id),
      code: r.code,
      category: categoryRef(c, r.category),
      items: r.items,
      quantity: r.quantity,
      people: r.people,
      urgency: r.urgency,
      status: r.status,
      area: ref(c.areas, r.area),
      private: full ? householdContact(r, user) : null,
      ngo: r.ngo ? ref(ngoMap, r.ngo) : null,
      decisionNote: r.decisionNote ?? null,
      ...(base && center ? { distanceKm: Math.round(distanceKm(base, center) * 10) / 10 } : {}),
      isDemo: r.isDemo,
      createdAt: iso(r.createdAt)!,
      updatedAt: iso(r.updatedAt)!,
    };
  });
}

/* ------------------------------------------------------------------ Assignments */

const ACTIVE_FOR_VOLUNTEER = ['accepted', 'en_route_pickup', 'picked_up', 'en_route_delivery'];

export async function presentAssignments(viewer: Session, rows: AssignmentDoc[]): Promise<AssignmentDTO[]> {
  if (!rows.length) return [];
  const c = await catalog();
  const [donations, requests, allocations, ngos, volunteers, profiles, images] = await Promise.all([
    Donation.find({ _id: { $in: rows.map((a) => a.donation) } }).lean<DonationDoc[]>(),
    BeneficiaryRequest.find({ _id: { $in: rows.map((a) => a.request) } }).lean<BeneficiaryRequestDoc[]>(),
    Allocation.find({ _id: { $in: rows.map((a) => a.allocation) } }).lean<AllocationDoc[]>(),
    NgoProfile.find({ _id: { $in: rows.map((a) => a.ngo) } }).select('name phone').lean<NgoProfileDoc[]>(),
    User.find({ _id: { $in: rows.map((a) => a.volunteer) } }).select('name phone').lean<UserDoc[]>(),
    VolunteerProfile.find({ user: { $in: rows.map((a) => a.volunteer) } }).select('user vehicle').lean<VolunteerProfileDoc[]>(),
    DonationImage.find({
      $or: [{ donation: { $in: rows.map((a) => a.donation) }, kind: 'donation' }, { assignment: { $in: rows.map((a) => a._id) } }],
    })
      .sort({ createdAt: 1 })
      .lean<DonationImageDoc[]>(),
  ]);
  const people = await User.find({ _id: { $in: [...donations.map((d) => d.donor), ...requests.map((r) => r.beneficiary)] } })
    .select('name phone')
    .lean<UserDoc[]>();
  const donorProfiles = await DonorProfile.find({ user: { $in: donations.map((d) => d.donor) } }).lean<DonorProfileDoc[]>();
  const maps = {
    donation: byId(donations),
    request: byId(requests),
    allocation: byId(allocations),
    ngo: byId(ngos),
    volunteer: byId(volunteers),
    person: byId(people),
    donorProfile: new Map(donorProfiles.map((p) => [String(p.user), p])),
    vehicle: new Map(profiles.map((p) => [String(p.user), p.vehicle])),
  };

  return rows.flatMap((a) => {
    const d = maps.donation.get(String(a.donation));
    const r = maps.request.get(String(a.request));
    const al = maps.allocation.get(String(a.allocation));
    const ngo = maps.ngo.get(String(a.ngo));
    const volunteer = maps.volunteer.get(String(a.volunteer));
    if (!d || !r || !al || !ngo || !volunteer) return [];
    const { role } = viewer.user;
    // Volunteers see addresses and phone numbers only between accepting and finishing.
    const full = role !== 'volunteer' || ACTIVE_FOR_VOLUNTEER.includes(a.status);
    // Admins follow the delivery without the household's name, phone or address.
    const household = full && role !== 'admin';
    const donor = maps.person.get(String(d.donor));
    const beneficiary = maps.person.get(String(r.beneficiary));
    const category = categoryRef(c, d.category);
    const cover = images.find((i) => same(i.donation, d._id) && i.kind === 'donation');
    const own = images.filter((i) => same(i.assignment, a._id));
    const areaCenter = (id: unknown) => toLatLng(c.areas.get(String(id))?.center);
    return [
      {
        id: String(a._id),
        code: a.code,
        status: a.status,
        donation: {
          id: String(d._id),
          code: d.code,
          title: d.title,
          category: { name: category.name, icon: category.icon },
          safeUntil: iso(d.safeUntil),
          image: cover ? presentImage(cover) : null,
        },
        amount: round2(al.amount),
        unit: al.unit,
        boxes: d.boxes ?? null,
        ngo: { id: String(ngo._id), name: ngo.name, phone: ngo.phone },
        volunteer: {
          id: String(a.volunteer),
          name: volunteer.name,
          phone: volunteer.phone,
          vehicle: maps.vehicle.get(String(a.volunteer)) ?? 'motorbike',
        },
        pickup: {
          area: ref(c.areas, d.pickup.area),
          address: full ? d.pickup.address : null,
          location: full ? toLatLng(d.pickup.location) : areaCenter(d.pickup.area),
          exactLocation: full && d.pickup.exact,
          windowEnd: iso(d.pickup.windowEnd)!,
          contactName: full ? (maps.donorProfile.get(String(d.donor))?.organizationName ?? donor?.name ?? null) : null,
          contactPhone: full ? (d.pickup.contactPhone ?? donor?.phone ?? null) : null,
          instructions: full ? (d.pickup.instructions ?? null) : null,
        },
        dropoff: {
          area: ref(c.areas, r.area),
          people: r.people,
          name: household ? (beneficiary?.name ?? null) : null,
          address: household ? r.address : null,
          location: household ? toLatLng(r.location) : areaCenter(r.area),
          exactLocation: household && r.exact,
          phone: household ? (beneficiary?.phone ?? null) : null,
          notes: household ? (r.notes ?? null) : null,
        },
        ngoNote: a.ngoNote ?? null,
        notes: a.notes.map((n) => ({ id: String(n._id), text: n.text, at: iso(n.at)! })),
        failureReason: a.failureReason ?? null,
        history: a.history.map((h) => ({ status: h.status, at: iso(h.at)!, note: h.note ?? null })),
        pickupProofs: own.filter((i) => i.kind === 'pickup_proof').map(presentImage),
        deliveryProofs: own.filter((i) => i.kind === 'delivery_proof').map(presentImage),
        locationSharing: Boolean(a.locationConsentAt),
        lastLocation: a.lastLocation
          ? { lat: a.lastLocation.lat, lng: a.lastLocation.lng, accuracy: a.lastLocation.accuracy ?? null, recordedAt: iso(a.lastLocation.recordedAt)! }
          : null,
        beneficiaryConfirmedAt: iso(al.beneficiaryConfirmedAt),
        ngoVerifiedAt: iso(al.ngoVerifiedAt),
        createdAt: iso(a.createdAt)!,
        updatedAt: iso(a.updatedAt)!,
      },
    ];
  });
}
