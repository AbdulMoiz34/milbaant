/**
 * DEMO DATA. Fictional people and organisations, each record marked with isDemo.
 * It fills every stage of the workflow so each dashboard has something to show.
 * No GPS positions are created: the app never shows invented locations.
 */
import { Types } from 'mongoose';
import {
  ACTIVE_DONATION_STATUSES,
  deriveDonationStatus,
  formatQuantity,
  type AllocationStatus,
  type AssignmentStatus,
  type Condition,
  type DonationStatus,
  type FailureReason,
  type RequestStatus,
  type RequestUrgency,
  type Role,
  type Unit,
} from '@milbaant/shared';
import {
  ActivityEvent,
  Allocation,
  AuditLog,
  BeneficiaryProfile,
  BeneficiaryRequest,
  Category,
  Complaint,
  Donation,
  DonationImage,
  DonorProfile,
  NgoProfile,
  Notification,
  Review,
  ServiceArea,
  User,
  VerificationDocument,
  VolunteerAssignment,
  VolunteerProfile,
  type CategoryDoc,
  type ServiceAreaDoc,
  type UserDoc,
} from '../models';
import { hashPassword } from '../services/accounts';
import { ALL_PARTIES } from '../services/workflow';
import { saveFile, type StoredFile } from '../storage';
import { logger } from '../utils/logger';
import { publicCode, toPoint } from '../utils/misc';
import { drawPicture, type PictureKind } from './pictures';

type Id = Types.ObjectId;
export const DEMO_PASSWORD = 'Demo1234';
const HOUR = 3_600_000;

const PEOPLE = {
  admin: { name: 'Nadia Rahman', email: 'admin@demo.test', role: 'admin' },
  sana: { name: 'Sana Qureshi', email: 'donor@demo.test', role: 'donor' },
  bilal: { name: 'Bilal Ahmed', email: 'hall@demo.test', role: 'donor' },
  hina: { name: 'Hina Farooq', email: 'bakery@demo.test', role: 'donor' },
  ayesha: { name: 'Ayesha Siddiqui', email: 'ngo@demo.test', role: 'ngo' },
  omar: { name: 'Omar Javed', email: 'coordinator@demo.test', role: 'ngo' },
  kamran: { name: 'Kamran Baig', email: 'ngo2@demo.test', role: 'ngo' },
  maria: { name: 'Maria Yousuf', email: 'pending-ngo@demo.test', role: 'ngo' },
  hamza: { name: 'Hamza Raza', email: 'volunteer@demo.test', role: 'volunteer' },
  fatima: { name: 'Fatima Noor', email: 'volunteer2@demo.test', role: 'volunteer' },
  usman: { name: 'Usman Tariq', email: 'volunteer3@demo.test', role: 'volunteer' },
  zainab: { name: 'Zainab Ali', email: 'pending-volunteer@demo.test', role: 'volunteer' },
  rukhsana: { name: 'Rukhsana Bibi', email: 'beneficiary@demo.test', role: 'beneficiary' },
  kareem: { name: 'Abdul Kareem', email: 'beneficiary2@demo.test', role: 'beneficiary' },
  shazia: { name: 'Shazia Parveen', email: 'beneficiary3@demo.test', role: 'beneficiary' },
  imran: { name: 'Imran Shah', email: 'beneficiary4@demo.test', role: 'beneficiary' },
  naseem: { name: 'Naseem Akhtar', email: 'beneficiary5@demo.test', role: 'beneficiary' },
} as const satisfies Record<string, { name: string; email: string; role: Role }>;
type Person = keyof typeof PEOPLE;

/** Accounts offered on the sign-in page. */
export const DEMO_LOGINS = [PEOPLE.sana, PEOPLE.ayesha, PEOPLE.hamza, PEOPLE.rukhsana, PEOPLE.admin];

export async function seedDemo(): Promise<void> {
  const now = Date.now();
  const ago = (hours: number) => new Date(now - hours * HOUR);
  const raw = { timestamps: false } as const;

  const categories = new Map((await Category.find().lean<CategoryDoc[]>()).map((c) => [c.slug, c]));
  const areas = new Map((await ServiceArea.find().lean<ServiceAreaDoc[]>()).map((a) => [a.slug, a]));
  const cat = (slug: string) => categories.get(slug)!._id;
  const area = (slug: string) => areas.get(slug)!;
  const near = (slug: string, dLat: number, dLng: number) => {
    const [lng, lat] = area(slug).center.coordinates;
    return toPoint({ lat: lat + dLat, lng: lng + dLng });
  };

  /* ---------- Accounts */
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const u = {} as Record<Person, UserDoc>;
  let phone = 0;
  for (const [key, p] of Object.entries(PEOPLE) as [Person, (typeof PEOPLE)[Person]][]) {
    phone++;
    const pending = key === 'maria' || key === 'zainab';
    const doc = new User({ ...p, phone: `0300 00000${String(phone).padStart(2, '0')}`, passwordHash, isDemo: true, createdAt: ago(pending ? 20 : 24 * 60), updatedAt: ago(pending ? 20 : 24 * 60) });
    await doc.save(raw);
    u[key] = doc.toObject() as UserDoc;
  }
  await DonorProfile.insertMany([
    { user: u.sana._id, donorType: 'individual', address: 'House 14, Block 5, Gulshan-e-Iqbal', area: area('gulshan-e-iqbal')._id, location: near('gulshan-e-iqbal', 0.004, -0.006) },
    { user: u.bilal._id, donorType: 'marriage_hall', organizationName: 'Noor Banquet Hall (demo)', address: 'Plot 22, main road, PECHS Block 6', area: area('pechs')._id, location: near('pechs', -0.003, 0.004) },
    { user: u.hina._id, donorType: 'restaurant', organizationName: 'Taaza Bakers (demo)', address: 'Shop 3, Block H, North Nazimabad', area: area('north-nazimabad')._id, location: near('north-nazimabad', 0.002, 0.005) },
  ]);

  const [harbour, blueDoor, lantern] = await NgoProfile.insertMany([
    {
      owner: u.ayesha._id,
      members: [
        { user: u.ayesha._id, role: 'owner', title: 'Director', joinedAt: ago(24 * 60) },
        { user: u.omar._id, role: 'coordinator', title: 'Operations', joinedAt: ago(24 * 50) },
      ],
      name: 'Harbour Meals Network (demo)',
      registrationNumber: 'DEMO-1001',
      description: 'Collects surplus meals from halls, restaurants and homes and brings them to families the same day.',
      phone: '021 00000001',
      email: 'ngo@demo.test',
      address: 'Office 5, Block 13, Gulshan-e-Iqbal',
      location: near('gulshan-e-iqbal', -0.004, 0.005),
      serviceAreas: ['gulshan-e-iqbal', 'gulistan-e-johar', 'federal-b-area', 'pechs', 'bahadurabad', 'liaquatabad', 'nazimabad'].map((s) => area(s)._id),
      categories: [],
      verificationStatus: 'verified',
      verifiedBy: u.admin._id,
      verifiedAt: ago(24 * 58),
      isDemo: true,
    },
    {
      owner: u.kamran._id,
      members: [{ user: u.kamran._id, role: 'owner', title: 'Founder', joinedAt: ago(24 * 60) }],
      name: 'Blue Door Welfare (demo)',
      registrationNumber: 'DEMO-1002',
      description: 'Ration support and cooked meals for families in the north of the city.',
      phone: '021 00000002',
      email: 'ngo2@demo.test',
      address: 'House 9, Sector 11, North Karachi',
      location: near('north-karachi', -0.003, 0.002),
      serviceAreas: ['north-karachi', 'north-nazimabad', 'nazimabad', 'surjani-town', 'orangi-town', 'gulshan-e-iqbal'].map((s) => area(s)._id),
      categories: [],
      verificationStatus: 'verified',
      verifiedBy: u.admin._id,
      verifiedAt: ago(24 * 57),
      isDemo: true,
    },
    {
      owner: u.maria._id,
      members: [{ user: u.maria._id, role: 'owner', title: 'Owner', joinedAt: ago(20) }],
      name: 'Lantern Relief Circle (demo)',
      registrationNumber: 'DEMO-1003',
      description: 'A new volunteer group that wants to serve Korangi and Landhi.',
      phone: '021 00000003',
      email: 'pending-ngo@demo.test',
      address: 'Street 7, Sector 33, Korangi',
      serviceAreas: ['korangi', 'landhi'].map((s) => area(s)._id),
      categories: [],
      isDemo: true,
      createdAt: ago(20),
    },
  ]);

  const volunteers = await VolunteerProfile.insertMany([
    { user: u.hamza._id, vehicle: 'motorbike', about: 'Evenings and weekends.', serviceAreas: ['gulshan-e-iqbal', 'gulistan-e-johar', 'federal-b-area', 'liaquatabad'].map((s) => area(s)._id), ngo: harbour!._id, availability: 'available', verificationStatus: 'verified', verifiedBy: u.ayesha._id, verifiedAt: ago(24 * 50), isDemo: true },
    { user: u.fatima._id, vehicle: 'car', about: 'Can carry larger loads.', serviceAreas: ['gulshan-e-iqbal', 'pechs', 'bahadurabad', 'liaquatabad', 'nazimabad'].map((s) => area(s)._id), ngo: null, availability: 'available', verificationStatus: 'verified', verifiedBy: u.admin._id, verifiedAt: ago(24 * 48), isDemo: true },
    { user: u.usman._id, vehicle: 'rickshaw', serviceAreas: ['north-karachi', 'north-nazimabad', 'orangi-town', 'surjani-town'].map((s) => area(s)._id), ngo: blueDoor!._id, availability: 'busy', verificationStatus: 'verified', verifiedBy: u.kamran._id, verifiedAt: ago(24 * 47), isDemo: true },
    { user: u.zainab._id, vehicle: 'motorbike', about: 'University student, free after 3 pm.', serviceAreas: ['gulistan-e-johar', 'gulshan-e-iqbal'].map((s) => area(s)._id), ngo: harbour!._id, verificationStatus: 'pending', isDemo: true, createdAt: ago(20) },
  ]);
  const profileOf = { hamza: volunteers[0]!, fatima: volunteers[1]!, usman: volunteers[2]! };

  const homes = {
    rukhsana: { people: 6, area: 'liaquatabad', address: 'House 221, Street 4, Liaquatabad No. 4' },
    kareem: { people: 4, area: 'gulistan-e-johar', address: 'Flat 12, Block 18, Gulistan-e-Johar' },
    shazia: { people: 7, area: 'federal-b-area', address: 'House 58, Block 14, Federal B Area' },
    imran: { people: 5, area: 'north-karachi', address: 'House 77, Sector 5, North Karachi' },
    naseem: { people: 3, area: 'orangi-town', address: 'House 9, Sector 11, Orangi Town' },
  } as const;
  type Home = keyof typeof homes;
  await BeneficiaryProfile.insertMany(
    (Object.keys(homes) as Home[]).map((k) => ({ user: u[k]._id, householdSize: homes[k].people, address: homes[k].address, area: area(homes[k].area)._id })),
  );

  /* ---------- Pictures: drawn once, reused by several demo records */
  const pictures = new Map<PictureKind, StoredFile & { size: number }>();
  for (const kind of ['boxes', 'pot', 'bread', 'fruit', 'grocery', 'blankets', 'handover', 'doorstep', 'doorstep_bag', 'document'] as PictureKind[]) {
    const art = await drawPicture(kind);
    pictures.set(kind, { ...(await saveFile(art.buffer, 'demo', 'webp')), size: art.buffer.length });
  }
  const addPicture = async (kind: PictureKind, use: 'donation' | 'pickup_proof' | 'delivery_proof', by: Id, donation: Id, assignment: Id | null, at: Date) => {
    const p = pictures.get(kind)!;
    const image = new DonationImage({ donation, assignment, uploadedBy: by, kind: use, provider: p.provider, storageKey: p.key, url: 'pending', mimeType: 'image/webp', sizeBytes: p.size, width: 960, height: 720, isDemo: true, createdAt: at, updatedAt: at });
    image.url = `/api/media/images/${String(image._id)}`;
    await image.save(raw);
  };
  await VerificationDocument.insertMany([
    { owner: u.maria._id, ngo: lantern!._id, type: 'registration_certificate', fileName: 'DEMO registration certificate.webp', mimeType: 'image/webp', sizeBytes: pictures.get('document')!.size, provider: pictures.get('document')!.provider, storageKey: pictures.get('document')!.key, isDemo: true },
    { owner: u.zainab._id, type: 'volunteer_id', fileName: 'DEMO identity document.webp', mimeType: 'image/webp', sizeBytes: pictures.get('document')!.size, provider: pictures.get('document')!.provider, storageKey: pictures.get('document')!.key, isDemo: true },
  ]);

  /* ---------- Small helpers that write complete records with believable times */
  const event = (e: Record<string, unknown>, by: UserDoc | null, at: Date, name?: string) =>
    ActivityEvent.create({ ...e, actor: by?._id ?? null, actorName: by?.role === 'beneficiary' ? null : (name ?? by?.name ?? null), actorRole: by?.role ?? 'system', at });

  interface RequestSpec {
    who: Home;
    category: string;
    items: string;
    amount: number;
    unit: Unit;
    urgency?: RequestUrgency;
    status: RequestStatus;
    ngo?: typeof harbour | null;
    at: Date;
    notes?: string;
    decisionNote?: string;
  }
  const addRequest = async (s: RequestSpec) => {
    const home = homes[s.who];
    const by = s.ngo ? (String(s.ngo._id) === String(harbour!._id) ? u.ayesha : u.kamran) : null;
    const approved = !['submitted', 'in_review', 'rejected', 'cancelled'].includes(s.status);
    const doc = new BeneficiaryRequest({
      code: publicCode('R'),
      beneficiary: u[s.who]._id,
      category: cat(s.category),
      items: s.items,
      quantity: { amount: s.amount, unit: s.unit },
      people: home.people,
      urgency: s.urgency ?? 'this_week',
      address: home.address,
      area: area(home.area)._id,
      location: area(home.area).center,
      notes: s.notes ?? null,
      status: s.status,
      ngo: s.ngo?._id ?? null,
      reviewedBy: by?._id ?? null,
      decisionNote: s.decisionNote ?? null,
      approvedAt: approved ? new Date(s.at.getTime() + 2 * HOUR) : null,
      isDemo: true,
      createdAt: s.at,
      updatedAt: s.at,
    });
    await doc.save(raw);
    const audience = ['beneficiary', 'ngo', 'admin'];
    await event({ request: doc._id, type: 'request.submitted', message: 'Request sent', audience }, u[s.who], s.at);
    if (s.ngo && by) {
      await event({ request: doc._id, type: 'request.in_review', message: `${s.ngo.name} started reviewing the request`, audience }, by, new Date(s.at.getTime() + HOUR), s.ngo.name);
      if (approved) await event({ request: doc._id, type: 'request.approved', message: `${s.ngo.name} approved the request`, audience }, by, new Date(s.at.getTime() + 2 * HOUR), s.ngo.name);
      if (s.status === 'rejected') await event({ request: doc._id, type: 'request.rejected', message: `${s.ngo.name} did not approve the request`, note: s.decisionNote, audience }, by, new Date(s.at.getTime() + 2 * HOUR), s.ngo.name);
    }
    return doc;
  };

  interface DonationSpec {
    donor: 'sana' | 'bilal' | 'hina';
    title: string;
    description?: string;
    category: string;
    amount: number;
    unit: Unit;
    boxes?: number;
    servings?: number;
    condition: Condition;
    picture: PictureKind;
    at: Date;
    /** Hours after posting. */
    safeFor: number | null;
    pickupWithin: number;
    source?: 'voice' | 'text' | 'form';
    transcript?: string;
    ngo?: typeof harbour | null;
    closed?: { status: 'cancelled' | 'expired' | 'failed'; reason: string; after: number };
  }
  const pickupPlaces = {
    sana: { address: 'House 14, Block 5, Gulshan-e-Iqbal', area: 'gulshan-e-iqbal', location: near('gulshan-e-iqbal', 0.004, -0.006) },
    bilal: { address: 'Noor Banquet Hall (demo), Plot 22, main road, PECHS Block 6', area: 'pechs', location: near('pechs', -0.003, 0.004) },
    hina: { address: 'Taaza Bakers (demo), Shop 3, Block H, North Nazimabad', area: 'north-nazimabad', location: near('north-nazimabad', 0.002, 0.005) },
  };
  const pictureOf = new Map<string, PictureKind>();
  const addDonation = async (s: DonationSpec) => {
    const place = pickupPlaces[s.donor];
    const cooked = s.category === 'cooked-meals';
    const accepted = s.ngo ? new Date(s.at.getTime() + 0.4 * HOUR) : null;
    const staff = s.ngo ? (String(s.ngo._id) === String(harbour!._id) ? u.ayesha : u.kamran) : null;
    const status: DonationStatus = s.closed?.status ?? (s.ngo ? 'accepted' : 'submitted');
    const doc = new Donation({
      code: publicCode('D'),
      donor: u[s.donor]._id,
      title: s.title,
      description: s.description ?? null,
      category: cat(s.category),
      quantity: { amount: s.amount, unit: s.unit },
      boxes: s.boxes ?? (s.unit === 'boxes' ? s.amount : null),
      servings: s.servings ?? null,
      condition: s.condition,
      preparedAt: cooked ? new Date(s.at.getTime() - 0.7 * HOUR) : null,
      safeUntil: s.safeFor === null ? null : new Date(s.at.getTime() + s.safeFor * HOUR),
      pickup: { address: place.address, area: area(place.area)._id, location: place.location, exact: true, windowStart: s.at, windowEnd: new Date(s.at.getTime() + s.pickupWithin * HOUR), instructions: s.donor === 'bilal' ? 'Use the kitchen gate at the back.' : null },
      status,
      ngo: s.ngo?._id ?? null,
      acceptedAt: accepted,
      acceptedBy: staff?._id ?? null,
      source: s.source ?? 'form',
      transcript: s.transcript ?? null,
      closedReason: s.closed?.reason ?? null,
      closedAt: s.closed ? new Date(s.at.getTime() + s.closed.after * HOUR) : null,
      isDemo: true,
      createdAt: s.at,
      updatedAt: s.at,
    });
    await doc.save(raw);
    await addPicture(s.picture, 'donation', u[s.donor]._id, doc._id, null, s.at);
    pictureOf.set(String(doc._id), s.picture);
    const audience = ['donor', 'ngo', 'admin'];
    await event({ donation: doc._id, type: 'donation.created', message: `Donation posted: ${formatQuantity(s.amount, s.unit)}`, audience }, u[s.donor], s.at);
    if (s.ngo && accepted) await event({ donation: doc._id, type: 'donation.accepted', message: `Accepted by ${s.ngo.name}`, audience }, staff, accepted, s.ngo.name);
    if (s.closed) {
      const message = { cancelled: 'Donation cancelled', expired: 'Donation expired', failed: 'Donation could not be delivered' }[s.closed.status];
      await event({ donation: doc._id, type: `donation.${s.closed.status}`, message, note: s.closed.reason, audience }, s.closed.status === 'cancelled' ? u[s.donor] : null, doc.closedAt!);
    }
    return doc;
  };

  type Stage = 'allocated' | 'assigned' | 'accepted' | 'en_route_pickup' | 'picked_up' | 'en_route_delivery' | 'delivered' | 'completed' | 'failed';
  const FLOW: AssignmentStatus[] = ['assigned', 'accepted', 'en_route_pickup', 'picked_up', 'en_route_delivery', 'delivered'];
  const ALLOCATION: Record<Stage, AllocationStatus> = { allocated: 'allocated', assigned: 'assigned', accepted: 'assigned', en_route_pickup: 'assigned', picked_up: 'picked_up', en_route_delivery: 'in_transit', delivered: 'delivered', completed: 'completed', failed: 'failed' };
  const REQUEST: Record<Stage, RequestStatus> = { allocated: 'matched', assigned: 'assigned', accepted: 'assigned', en_route_pickup: 'assigned', picked_up: 'assigned', en_route_delivery: 'out_for_delivery', delivered: 'delivered', completed: 'received', failed: 'matched' };

  const deliver = async (
    d: Awaited<ReturnType<typeof addDonation>>,
    r: Awaited<ReturnType<typeof addRequest>>,
    s: { amount: number; stage: Stage; volunteer?: keyof typeof profileOf; startAfter?: number; failure?: FailureReason; rating?: number },
  ) => {
    const ngo = String(d.ngo) === String(harbour!._id) ? harbour! : blueDoor!;
    const staff = String(d.ngo) === String(harbour!._id) ? u.ayesha : u.kamran;
    let at = new Date(d.createdAt.getTime() + (s.startAfter ?? 0.8) * HOUR);
    const step = (minutes: number) => (at = new Date(Math.min(at.getTime() + minutes * 60_000, now - 60_000)));
    const done = s.stage === 'completed';
    const base = { donation: d._id, request: r._id };
    const allocation = new Allocation({ donation: d._id, request: r._id, beneficiary: r.beneficiary, ngo: ngo._id, people: r.people, amount: s.amount, unit: d.quantity.unit, status: ALLOCATION[s.stage], open: !done, allocatedBy: staff._id, isDemo: true, createdAt: at, updatedAt: at });
    await event({ ...base, type: 'allocation.created', message: `${formatQuantity(s.amount, d.quantity.unit)} matched with a household of ${r.people}`, audience: ['donor', 'ngo', 'beneficiary', 'admin'] }, staff, at, ngo.name);
    if (s.volunteer) {
      const volunteer = u[s.volunteer];
      const name = volunteer.name.split(' ')[0]!;
      const last = s.stage === 'completed' ? 'delivered' : s.stage === 'failed' ? 'en_route_delivery' : (s.stage as AssignmentStatus);
      const steps = FLOW.slice(0, FLOW.indexOf(last) + 1);
      const history: { status: AssignmentStatus; at: Date; by: Id; note: string | null }[] = [];
      const messages: Record<string, string> = {
        assigned: `${name} was asked to deliver this`,
        accepted: `${name} accepted the delivery`,
        en_route_pickup: `${name} is on the way to the pickup`,
        picked_up: 'Food picked up',
        en_route_delivery: 'On the way to the household',
        delivered: 'Delivered, with photo proof',
      };
      const times: Partial<Record<AssignmentStatus, Date>> = {};
      const assignmentId = new Types.ObjectId();
      const wait: Partial<Record<AssignmentStatus, number>> = { assigned: 8, accepted: 6, en_route_pickup: 12, picked_up: 25, en_route_delivery: 6, delivered: 32 };
      for (const status of steps) {
        const when = step(wait[status]!);
        times[status] = when;
        history.push({ status, at: when, by: status === 'assigned' ? staff._id : volunteer._id, note: null });
        await event({ ...base, assignment: assignmentId, type: `assignment.${status}`, message: messages[status], audience: ALL_PARTIES }, status === 'assigned' ? staff : volunteer, when, status === 'assigned' ? ngo.name : undefined);
        const shown = pictureOf.get(String(d._id)) ?? 'boxes';
        const meal = shown === 'boxes' || shown === 'pot';
        if (status === 'picked_up') await addPicture(meal ? 'handover' : shown, 'pickup_proof', volunteer._id, d._id, assignmentId, when);
        if (status === 'delivered') await addPicture(meal ? 'doorstep' : 'doorstep_bag', 'delivery_proof', volunteer._id, d._id, assignmentId, when);
      }
      if (s.stage === 'failed') {
        const when = step(30);
        history.push({ status: 'failed', at: when, by: volunteer._id, note: 'Nobody was there to receive it' });
        await event({ ...base, assignment: assignmentId, type: 'assignment.failed', message: 'Delivery problem reported', note: 'Nobody was there to receive it', audience: ['donor', 'ngo', 'volunteer', 'admin'] }, volunteer, when);
      }
      const open = !['delivered', 'completed', 'failed'].includes(s.stage);
      await new VolunteerAssignment({
        _id: assignmentId,
        code: publicCode('V'),
        allocation: allocation._id,
        ...base,
        ngo: ngo._id,
        volunteer: volunteer._id,
        volunteerProfile: profileOf[s.volunteer]._id,
        status: s.stage === 'completed' ? 'delivered' : s.stage,
        open,
        history,
        assignedBy: staff._id,
        acceptedAt: times.accepted ?? null,
        pickedUpAt: times.picked_up ?? null,
        deliveredAt: times.delivered ?? null,
        failureReason: s.stage === 'failed' ? (s.failure ?? 'recipient_unavailable') : null,
        isDemo: true,
        createdAt: times.assigned,
        updatedAt: at,
      }).save(raw);
      await VolunteerProfile.updateOne({ _id: profileOf[s.volunteer]._id }, { $inc: { ...(open ? { activeTasks: 1 } : {}), ...(['delivered', 'completed'].includes(s.stage) ? { completedTasks: 1 } : {}) } });
      if (done) {
        const confirmed = step(20);
        allocation.beneficiaryConfirmedAt = confirmed;
        allocation.completedAt = confirmed;
        await event({ ...base, assignment: assignmentId, type: 'receipt.confirmed', message: 'The household confirmed receipt', audience: ALL_PARTIES }, u[(Object.keys(homes) as Home[]).find((k) => String(u[k]._id) === String(r.beneficiary))!], confirmed);
        if (s.rating) {
          await Review.create({ allocation: allocation._id, donation: d._id, author: r.beneficiary, authorRole: 'beneficiary', target: 'volunteer', targetId: profileOf[s.volunteer]._id, rating: s.rating, comment: null });
          await VolunteerProfile.updateOne({ _id: profileOf[s.volunteer]._id }, { $inc: { ratingSum: s.rating, ratingCount: 1 } });
        }
      }
    }
    allocation.updatedAt = at;
    await allocation.save(raw);
    await BeneficiaryRequest.updateOne({ _id: r._id }, { $set: { status: REQUEST[s.stage], receivedAt: done ? at : null, updatedAt: at } }, raw);
    // The donation's own status always follows from its deliveries, exactly as in the live app.
    const all = await Allocation.find({ donation: d._id }).select('status amount').lean<{ status: AllocationStatus; amount: number }[]>();
    const given = all.reduce((sum, a) => sum + a.amount, 0);
    const status = deriveDonationStatus(all.map((a) => a.status), d.quantity.amount - given);
    const pickedUp = !['accepted', 'allocated', 'assigned'].includes(status);
    await Donation.updateOne(
      { _id: d._id },
      { $set: { status, allocatedAmount: given, updatedAt: at, ...(pickedUp ? { pickedUpAt: new Date(d.createdAt.getTime() + 1.7 * HOUR) } : {}), ...(status === 'completed' ? { completedAt: at, closedAt: at } : {}), ...(s.stage === 'failed' ? { issue: { message: 'Nobody was there to receive it', at } } : {}) } },
      raw,
    );
    if (status === 'completed') await event({ donation: d._id, type: 'donation.completed', message: 'Donation completed', audience: ['donor', 'ngo', 'admin'] }, null, at);
  };

  /* ---------- History: completed deliveries over the last seven weeks */
  const past: [number, DonationSpec['donor'], string, string, number, Unit, Condition, PictureKind, Home, 'hamza' | 'fatima' | 'usman', number, 'h' | 'b'][] = [
    [46, 'bilal', 'Chicken qorma and naan', 'cooked-meals', 30, 'boxes', 'freshly_prepared', 'boxes', 'shazia', 'fatima', 5, 'h'],
    [41, 'hina', 'Bread and buns', 'bakery', 24, 'packs', 'sealed', 'bread', 'imran', 'usman', 4, 'b'],
    [36, 'sana', 'Vegetable biryani', 'cooked-meals', 10, 'boxes', 'freshly_prepared', 'boxes', 'rukhsana', 'hamza', 5, 'h'],
    [31, 'bilal', 'Beef pulao', 'cooked-meals', 40, 'boxes', 'freshly_prepared', 'pot', 'kareem', 'fatima', 5, 'h'],
    [27, 'hina', 'Biscuits and rusk', 'bakery', 18, 'packs', 'sealed', 'bread', 'naseem', 'usman', 5, 'b'],
    [22, 'sana', 'Seasonal fruit', 'fruit-vegetables', 12, 'kg', 'fresh_produce', 'fruit', 'kareem', 'hamza', 4, 'h'],
    [18, 'bilal', 'Chicken biryani', 'cooked-meals', 35, 'boxes', 'freshly_prepared', 'boxes', 'rukhsana', 'fatima', 5, 'h'],
    [14, 'sana', 'Ration bags', 'groceries', 4, 'bags', 'sealed', 'grocery', 'shazia', 'hamza', 5, 'h'],
    [11, 'hina', 'Sandwich packs', 'bakery', 20, 'packs', 'sealed', 'bread', 'imran', 'usman', 4, 'b'],
    [8, 'sana', 'Winter blankets', 'clothing-bedding', 6, 'pieces', 'new', 'blankets', 'kareem', 'hamza', 5, 'h'],
    [5, 'bilal', 'Daal chawal', 'cooked-meals', 25, 'boxes', 'freshly_prepared', 'boxes', 'shazia', 'fatima', 5, 'h'],
    [2, 'hina', 'Milk and juice packs', 'dairy-drinks', 16, 'litres', 'refrigerated', 'grocery', 'naseem', 'usman', 5, 'b'],
  ];
  /** Links the problem reports below to the deliveries they are about. */
  const about = new Map<string, { donation: Id; request: Id }>();
  for (const [days, donor, title, category, amount, unit, condition, picture, who, volunteer, rating, org] of past) {
    const ngo = org === 'h' ? harbour : blueDoor;
    const at = ago(days * 24 + 4);
    const r = await addRequest({ who, category, items: title, amount, unit, status: 'approved', ngo: ngo!, at: new Date(at.getTime() - 20 * HOUR) });
    const d = await addDonation({ donor, title, category, amount, unit, condition, picture, at, safeFor: category === 'cooked-meals' ? 6 : category === 'clothing-bedding' ? null : 72, pickupWithin: 4, ngo: ngo! });
    await deliver(d, r, { amount, stage: 'completed', volunteer, rating });
    about.set(`${donor}/${title}`, { donation: d._id, request: r._id });
  }
  await addDonation({ donor: 'hina', title: 'Cream cakes', category: 'bakery', amount: 12, unit: 'boxes', condition: 'refrigerated', picture: 'bread', at: ago(24 * 9), safeFor: 6, pickupWithin: 5, closed: { status: 'expired', reason: 'The pickup time passed before an NGO could collect it.', after: 5 } });
  await addDonation({ donor: 'bilal', title: 'Mixed salad trays', category: 'cooked-meals', amount: 8, unit: 'trays', condition: 'refrigerated', picture: 'boxes', at: ago(24 * 6), safeFor: 4, pickupWithin: 3, closed: { status: 'cancelled', reason: 'The event was postponed.', after: 1 } });

  /* ---------- Today: something at every step */
  // Open donations for NGOs to accept
  await addDonation({
    donor: 'sana', title: 'Chicken biryani', description: '15 boxes of chicken biryani with raita. Freshly prepared.', category: 'cooked-meals', amount: 15, unit: 'boxes', servings: 30, condition: 'freshly_prepared', picture: 'boxes', at: ago(0.4), safeFor: 7, pickupWithin: 5, source: 'voice',
    transcript: 'I have 15 boxes of chicken biryani with raita. Freshly prepared. Pickup from House 14, Block 5, Gulshan-e-Iqbal.',
  });
  await addDonation({ donor: 'hina', title: 'Bread and buns', description: 'End-of-day bread, baked this morning and sealed.', category: 'bakery', amount: 40, unit: 'packs', condition: 'sealed', picture: 'bread', at: ago(1.2), safeFor: 30, pickupWithin: 20, source: 'form' });
  await addDonation({ donor: 'bilal', title: 'Mutton qorma', description: 'Untouched food from a cancelled dinner booking.', category: 'cooked-meals', amount: 2, unit: 'pots', boxes: 2, servings: 120, condition: 'freshly_prepared', picture: 'pot', at: ago(0.7), safeFor: 4, pickupWithin: 2.4, source: 'text' });

  // Households waiting for help
  await addRequest({ who: 'kareem', category: 'cooked-meals', items: 'Dinner for four people', amount: 4, unit: 'boxes', urgency: 'today', status: 'submitted', at: ago(3) });
  await addRequest({ who: 'shazia', category: 'groceries', items: 'Flour, lentils and cooking oil', amount: 2, unit: 'bags', status: 'submitted', at: ago(30), notes: 'We have two small children.' });
  await addRequest({ who: 'naseem', category: 'clothing-bedding', items: 'Warm blankets', amount: 3, unit: 'pieces', status: 'submitted', at: ago(50) });
  await addRequest({ who: 'imran', category: 'hygiene-baby', items: 'Diapers and soap', amount: 4, unit: 'packs', status: 'in_review', ngo: blueDoor!, at: ago(26) });
  await addRequest({ who: 'rukhsana', category: 'cooked-meals', items: 'Cooked food for the family', amount: 6, unit: 'boxes', urgency: 'today', status: 'approved', ngo: harbour!, at: ago(9), notes: 'Please call before coming.' });
  await addRequest({ who: 'shazia', category: 'cooked-meals', items: 'Meals for seven people', amount: 7, unit: 'boxes', urgency: 'today', status: 'approved', ngo: harbour!, at: ago(12) });
  await addRequest({ who: 'naseem', category: 'school-supplies', items: 'Laptop for school', amount: 1, unit: 'pieces', status: 'rejected', ngo: blueDoor!, at: ago(24 * 5), decisionNote: 'We can help with books and bags, but not with electronics.' });

  // Accepted, waiting to be matched
  await addDonation({ donor: 'bilal', title: 'Vegetable pulao', category: 'cooked-meals', amount: 20, unit: 'boxes', servings: 40, condition: 'freshly_prepared', picture: 'pot', at: ago(1), safeFor: 8, pickupWithin: 5, ngo: harbour! });

  // A new assignment waiting for the volunteer to accept
  const dinner = await addDonation({ donor: 'sana', title: 'Daal, rice and roti', category: 'cooked-meals', amount: 8, unit: 'boxes', condition: 'freshly_prepared', picture: 'boxes', at: ago(1.3), safeFor: 7, pickupWithin: 4, source: 'voice', ngo: harbour! });
  const dinnerRequest = await addRequest({ who: 'kareem', category: 'cooked-meals', items: 'Cooked meals', amount: 8, unit: 'boxes', urgency: 'today', status: 'approved', ngo: harbour!, at: ago(20) });
  await deliver(dinner, dinnerRequest, { amount: 8, stage: 'assigned', volunteer: 'hamza', startAfter: 0.8 });

  // On the road
  const fruit = await addDonation({ donor: 'hina', title: 'Fruit boxes', category: 'fruit-vegetables', amount: 10, unit: 'kg', boxes: 3, condition: 'fresh_produce', picture: 'fruit', at: ago(3.2), safeFor: 40, pickupWithin: 6, ngo: blueDoor! });
  const fruitRequest = await addRequest({ who: 'imran', category: 'fruit-vegetables', items: 'Fruit for the children', amount: 10, unit: 'kg', status: 'approved', ngo: blueDoor!, at: ago(28) });
  await deliver(fruit, fruitRequest, { amount: 10, stage: 'en_route_delivery', volunteer: 'usman' });

  // Delivered, waiting for the household to confirm
  const lunch = await addDonation({ donor: 'bilal', title: 'Chicken karahi and naan', category: 'cooked-meals', amount: 6, unit: 'boxes', condition: 'freshly_prepared', picture: 'boxes', at: ago(5), safeFor: 7, pickupWithin: 4, ngo: harbour! });
  const lunchRequest = await addRequest({ who: 'rukhsana', category: 'cooked-meals', items: 'Lunch for six', amount: 6, unit: 'boxes', urgency: 'today', status: 'approved', ngo: harbour!, at: ago(26) });
  await deliver(lunch, lunchRequest, { amount: 6, stage: 'delivered', volunteer: 'fatima' });

  // A delivery that went wrong and needs a decision
  const bags = await addDonation({ donor: 'sana', title: 'Ration bags', category: 'groceries', amount: 3, unit: 'bags', condition: 'sealed', picture: 'grocery', at: ago(7), safeFor: 24 * 60, pickupWithin: 48, ngo: harbour! });
  const bagsRequest = await addRequest({ who: 'shazia', category: 'groceries', items: 'Monthly ration', amount: 3, unit: 'bags', status: 'approved', ngo: harbour!, at: ago(40) });
  await deliver(bags, bagsRequest, { amount: 3, stage: 'failed', volunteer: 'fatima' });

  /* ---------- Complaints, notifications and the first audit entry */
  await Complaint.insertMany([
    { code: publicCode('C'), raisedBy: u.imran._id, raisedRole: 'beneficiary', type: 'missing_items', subject: 'Two packs were missing', description: 'We received 18 packs but the message said 20.', ...about.get('hina/Sandwich packs'), ngo: blueDoor!._id, status: 'open', isDemo: true, createdAt: ago(30) },
    { code: publicCode('C'), raisedBy: u.bilal._id, raisedRole: 'donor', type: 'delivery_problem', subject: 'Volunteer came to the front gate', description: 'The kitchen gate is easier for loading large pots.', donation: about.get('bilal/Chicken biryani')!.donation, ngo: harbour!._id, status: 'resolved', resolution: 'Pickup instructions were added to the donation form, and the volunteer was informed.', handledBy: u.admin._id, resolvedAt: ago(24 * 10), isDemo: true, createdAt: ago(24 * 11) },
  ]);
  const note = (to: Person, type: string, title: string, body: string, link: string, hours: number, read = false) => ({ user: u[to]._id, type, title, body, link, createdAt: ago(hours), readAt: read ? ago(hours / 2) : null });
  await Notification.insertMany([
    note('admin', 'ngo.registered', 'New NGO registration', 'Lantern Relief Circle (demo) is waiting for verification.', `/admin/verifications/ngos/${String(lantern!._id)}`, 20),
    note('admin', 'volunteer.registered', 'New volunteer registration', 'Zainab Ali is waiting for verification.', `/admin/verifications/volunteers/${String(volunteers[3]!._id)}`, 20),
    note('admin', 'assignment.failed', 'Delivery problem reported', 'Nobody was there to receive it.', `/admin/donations/${String(bags._id)}`, 4),
    note('ayesha', 'volunteer.registered', 'New volunteer registration', 'Zainab Ali is waiting for verification.', '/ngo/volunteers', 20),
    note('ayesha', 'assignment.failed', 'Delivery problem reported', 'Nobody was there to receive the ration bags.', `/ngo/donations/${String(bags._id)}`, 4),
    note('sana', 'donation.accepted', 'Harbour Meals Network (demo) accepted your donation', 'They will match Daal, rice and roti with a household.', `/donor/donations/${String(dinner._id)}`, 1),
    note('hamza', 'assignment.new', 'New delivery for you', '8 boxes of Daal, rice and roti. Accept it to see the addresses.', '/volunteer', 0.4),
    note('rukhsana', 'request.delivered', 'Did everything arrive?', 'Please confirm that you received your delivery.', `/beneficiary/requests/${String(lunchRequest._id)}`, 2),
  ]);
  await AuditLog.insertMany([
    { actorName: 'System', actorRole: 'system', action: 'demo.loaded', entityType: 'platform', entityLabel: 'DEMO DATA', at: ago(0) },
    { actor: u.admin._id, actorName: u.admin.name, actorRole: 'admin', action: 'ngo.verified', entityType: 'ngo', entityId: harbour!._id, entityLabel: harbour!.name, at: ago(24 * 58) },
    { actor: u.admin._id, actorName: u.admin.name, actorRole: 'admin', action: 'ngo.verified', entityType: 'ngo', entityId: blueDoor!._id, entityLabel: blueDoor!.name, at: ago(24 * 57) },
    { actor: u.admin._id, actorName: u.admin.name, actorRole: 'admin', action: 'volunteer.verified', entityType: 'volunteer', entityId: profileOf.fatima._id, entityLabel: u.fatima.name, at: ago(24 * 48) },
  ]);
  await NgoProfile.updateOne({ _id: harbour!._id }, { $set: { ratingSum: 14, ratingCount: 3 } });
  await NgoProfile.updateOne({ _id: blueDoor!._id }, { $set: { ratingSum: 9, ratingCount: 2 } });

  const open = await Donation.countDocuments({ status: { $in: ACTIVE_DONATION_STATUSES } });
  logger.info(`DEMO DATA ready: ${Object.keys(PEOPLE).length} accounts, ${await Donation.countDocuments()} donations (${open} active). Every demo password is ${DEMO_PASSWORD}`);
}
