/**
 * Rule-based ranking. It explains every score in plain words and never changes any data:
 * people make the decision, whether or not an AI key is configured.
 */
import {
  UNIT_LABEL,
  distanceKm,
  formatDistance,
  formatQuantity,
  type MatchSuggestion,
} from '@milbaant/shared';
import type { NgoActor } from '../middleware/auth';
import {
  Allocation,
  BeneficiaryRequest,
  Donation,
  NgoProfile,
  User,
  VolunteerProfile,
  type AllocationDoc,
  type BeneficiaryRequestDoc,
  type DonationDoc,
  type NgoProfileDoc,
  type UserDoc,
  type VolunteerProfileDoc,
} from '../models';
import { notFound } from '../utils/errors';
import { round2, same, toLatLng } from '../utils/misc';
import { catalog } from './catalog';
import { ngoBase } from './present';
import { getSettings } from './settings';

/** Facts about a candidate without any personal details. Safe to send to an AI provider. */
export interface Candidate extends MatchSuggestion {
  facts: Record<string, string | number | boolean>;
}

const nearness = (km: number, reach: number) => Math.max(0, 1 - km / reach);
const hoursLeft = (d: Date | null | undefined) => (d ? (d.getTime() - Date.now()) / 3_600_000 : null);

export async function rankRequests(actor: NgoActor, donationId: string): Promise<{ donation: DonationDoc; candidates: Candidate[] }> {
  const d = await Donation.findOne({ _id: donationId, ngo: actor.ngo._id }).lean<DonationDoc>();
  if (!d) throw notFound('This donation');
  const c = await catalog();
  const category = c.categories.get(String(d.category));
  const rows = await BeneficiaryRequest.find({ ngo: actor.ngo._id, status: 'approved' }).limit(200).lean<BeneficiaryRequestDoc[]>();
  const pickup = toLatLng(d.pickup.location)!;
  const remaining = round2(d.quantity.amount - d.allocatedAmount);
  const left = hoursLeft(d.safeUntil);

  const candidates = rows.flatMap((r): Candidate[] => {
    const wanted = c.categories.get(String(r.category));
    const sameCategory = same(r.category, d.category);
    if (!sameCategory && wanted?.group !== category?.group) return [];
    const reasons: string[] = [];
    const cautions: string[] = [];
    let score = 0;
    if (sameCategory) {
      score += 45;
      reasons.push(`Asked for ${wanted?.name.toLowerCase() ?? 'this category'}`);
    } else {
      score += 15;
      cautions.push(`Asked for ${wanted?.name.toLowerCase() ?? 'another category'}, this is ${category?.name.toLowerCase() ?? 'different'}`);
    }
    const km = distanceKm(pickup, toLatLng(r.location)!);
    score += 20 * nearness(km, 20);
    reasons.push(`${formatDistance(km)} from the pickup`);
    if (left !== null && left < 3 && km > 10) cautions.push('Far away for food that must be eaten soon');
    if (r.urgency === 'today') {
      score += 15;
      reasons.push('Needed today');
    } else score += r.urgency === 'this_week' ? 8 : 3;
    const waitingDays = (Date.now() - r.createdAt.getTime()) / 86_400_000;
    score += Math.min(10, waitingDays * 3);
    if (waitingDays >= 1) reasons.push(`Waiting ${Math.floor(waitingDays)} ${Math.floor(waitingDays) === 1 ? 'day' : 'days'}`);
    if (r.quantity.unit === d.quantity.unit) {
      if (r.quantity.amount <= remaining) {
        score += 10;
        reasons.push(`Needs ${formatQuantity(r.quantity.amount, r.quantity.unit)}, which is available`);
      } else {
        score += 5;
        cautions.push(`Needs ${formatQuantity(r.quantity.amount, r.quantity.unit)}, ${formatQuantity(remaining, d.quantity.unit)} left`);
      }
    } else {
      score += 4;
      cautions.push(`Asked in ${UNIT_LABEL[r.quantity.unit].many}, donated in ${UNIT_LABEL[d.quantity.unit].many}. Choose the amount yourself.`);
    }
    return [
      {
        id: String(r._id),
        score: Math.round(Math.min(100, score)),
        reasons,
        cautions,
        facts: {
          sameCategory,
          wants: wanted?.name ?? '',
          amountNeeded: r.quantity.amount,
          unitNeeded: r.quantity.unit,
          people: r.people,
          urgency: r.urgency,
          distanceKm: Math.round(km * 10) / 10,
          waitingHours: Math.round(waitingDays * 24),
        },
      },
    ];
  });
  return { donation: d, candidates: candidates.sort((a, b) => b.score - a.score).slice(0, 12) };
}

export async function rankNgos(d: DonationDoc): Promise<Candidate[]> {
  const c = await catalog();
  const pickup = toLatLng(d.pickup.location)!;
  const area = c.areas.get(String(d.pickup.area));
  const ngos = await NgoProfile.find({
    verificationStatus: 'verified',
    serviceAreas: d.pickup.area,
    $or: [{ categories: { $size: 0 } }, { categories: d.category }],
  }).lean<NgoProfileDoc[]>();
  const load = await Donation.aggregate<{ _id: unknown; open: number; done: number }>([
    { $match: { ngo: { $in: ngos.map((n) => n._id) } } },
    {
      $group: {
        _id: '$ngo',
        open: { $sum: { $cond: [{ $in: ['$status', ['accepted', 'allocated', 'assigned', 'picked_up', 'in_transit']] }, 1, 0] } },
        done: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
      },
    },
  ]);
  return ngos
    .map((n): Candidate => {
      const stats = load.find((l) => same(l._id, n._id)) ?? { open: 0, done: 0 };
      const base = ngoBase(n, c);
      const km = base ? distanceKm(pickup, base) : null;
      const declined = d.ngoResponses.some((r) => same(r.ngo, n._id) && r.decision === 'declined');
      const average = n.ratingCount ? n.ratingSum / n.ratingCount : null;
      const reasons = [`Works in ${area?.name ?? 'this area'}`];
      const cautions: string[] = [];
      if (km !== null) reasons.push(`${formatDistance(km)} away`);
      if (stats.done) reasons.push(`${stats.done} completed ${stats.done === 1 ? 'donation' : 'donations'}`);
      if (average) reasons.push(`Rated ${average.toFixed(1)} out of 5`);
      if (stats.open >= 5) cautions.push(`Handling ${stats.open} donations right now`);
      if (declined) cautions.push('Has declined this donation');
      const score = 40 + (km === null ? 8 : 25 * nearness(km, 20)) + Math.min(15, stats.done * 3) + (average ? average * 2 : 5) + Math.max(0, 10 - stats.open * 2) - (declined ? 60 : 0);
      return {
        id: String(n._id),
        score: Math.round(Math.max(0, Math.min(100, score))),
        reasons,
        cautions,
        facts: { distanceKm: km === null ? -1 : Math.round(km * 10) / 10, openDonations: stats.open, completedDonations: stats.done, declined },
      };
    })
    .sort((a, b) => b.score - a.score);
}

export async function rankVolunteers(actor: NgoActor, allocationId: string): Promise<Candidate[]> {
  const a = await Allocation.findOne({ _id: allocationId, ngo: actor.ngo._id }).lean<AllocationDoc>();
  if (!a) throw notFound('This match');
  const [d, r, settings, c] = await Promise.all([
    Donation.findById(a.donation).lean<DonationDoc>(),
    BeneficiaryRequest.findById(a.request).lean<BeneficiaryRequestDoc>(),
    getSettings(),
    catalog(),
  ]);
  const rows = await VolunteerProfile.find({
    verificationStatus: 'verified',
    availability: 'available',
    activeTasks: { $lt: settings.maxActiveTasksPerVolunteer },
    $or: [{ ngo: actor.ngo._id }, { ngo: null }],
  }).lean<VolunteerProfileDoc[]>();
  const active = new Set(
    (await User.find({ _id: { $in: rows.map((v) => v.user) }, status: 'active' }).select('_id').lean<UserDoc[]>()).map((u) => String(u._id)),
  );
  const heavy = (a.unit === 'kg' && a.amount > 15) || (['boxes', 'bags', 'packs', 'trays'].includes(a.unit) && a.amount > 20) || a.unit === 'pots';
  return rows
    .filter((v) => active.has(String(v.user)))
    .map((v): Candidate => {
      const reasons: string[] = [];
      const cautions: string[] = [];
      let score = 10;
      const covers = (area: unknown) => v.serviceAreas.some((x) => same(x, area));
      const pickupArea = c.areas.get(String(d?.pickup.area));
      const dropArea = c.areas.get(String(r?.area));
      if (covers(d?.pickup.area)) {
        score += 20;
        reasons.push(`Covers ${pickupArea?.name ?? 'the pickup area'}`);
      }
      if (covers(r?.area) && !same(d?.pickup.area, r?.area)) {
        score += 15;
        reasons.push(`Covers ${dropArea?.name ?? 'the delivery area'}`);
      } else if (covers(r?.area)) score += 15;
      if (!reasons.length) cautions.push('Usually works in other areas');
      if (v.activeTasks === 0) {
        score += 25;
        reasons.push('No other delivery right now');
      } else {
        score += Math.max(0, 15 - v.activeTasks * 5);
        cautions.push(`${v.activeTasks} active ${v.activeTasks === 1 ? 'delivery' : 'deliveries'}`);
      }
      if (v.completedTasks) reasons.push(`${v.completedTasks} completed ${v.completedTasks === 1 ? 'delivery' : 'deliveries'}`);
      score += Math.min(10, v.completedTasks * 2);
      if (same(v.ngo, actor.ngo._id)) score += 10;
      if (v.ratingCount) score += (v.ratingSum / v.ratingCount) * 2;
      if (heavy) {
        if (['car', 'van', 'rickshaw'].includes(v.vehicle)) {
          score += 10;
          reasons.push('Vehicle fits this load');
        } else cautions.push(`${formatQuantity(a.amount, a.unit)} may be too much for this vehicle`);
      }
      return {
        id: String(v._id),
        score: Math.round(Math.min(100, score)),
        reasons,
        cautions,
        facts: { activeTasks: v.activeTasks, completedTasks: v.completedTasks, vehicle: v.vehicle, coversPickup: covers(d?.pickup.area), coversDelivery: covers(r?.area) },
      };
    })
    .sort((x, y) => y.score - x.score);
}
