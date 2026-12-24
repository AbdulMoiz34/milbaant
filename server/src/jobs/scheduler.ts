import { type DonationDoc, Donation, DonationImage, VolunteerAssignment, type AssignmentDoc, type DonationImageDoc } from '../models';
import { expireDonation } from '../services/donations';
import { getSettings } from '../services/settings';
import { runWorkflow } from '../services/workflow';
import { removeFile } from '../storage';
import { logger } from '../utils/logger';
import { same } from '../utils/misc';

/** Food that passed its time is closed, so nobody travels for a meal that is no longer safe. */
export async function expireOverdueDonations(now = new Date()): Promise<number> {
  const overdue = await Donation.find({
    $or: [
      { status: 'submitted', $or: [{ 'pickup.windowEnd': { $lte: now } }, { safeUntil: { $lte: now, $ne: null } }] },
      { status: { $in: ['accepted', 'allocated', 'assigned'] }, safeUntil: { $lte: now, $ne: null } },
    ],
  })
    .limit(100)
    .lean<DonationDoc[]>();
  let closed = 0;
  for (const d of overdue) if (await expireDonation(d)) closed++;
  return closed;
}

export async function sendPickupReminders(now = new Date()): Promise<number> {
  const { pickupReminderMinutes } = await getSettings();
  const waiting = await VolunteerAssignment.find({ open: true, status: { $in: ['assigned', 'accepted', 'en_route_pickup'] }, remindedAt: null }).limit(200).lean<AssignmentDoc[]>();
  if (!waiting.length) return 0;
  const soon = new Date(now.getTime() + pickupReminderMinutes * 60_000);
  const donations = await Donation.find({ _id: { $in: waiting.map((a) => a.donation) }, 'pickup.windowEnd': { $gt: now, $lte: soon } }).lean<DonationDoc[]>();
  let sent = 0;
  for (const a of waiting) {
    const d = donations.find((x) => same(x._id, a.donation));
    if (!d) continue;
    const minutes = Math.max(1, Math.round((d.pickup.windowEnd.getTime() - now.getTime()) / 60_000));
    await runWorkflow(null, async (fx) => {
      const claimed = await VolunteerAssignment.updateOne({ _id: a._id, remindedAt: null }, { $set: { remindedAt: now } }, { timestamps: false });
      if (!claimed.modifiedCount) return;
      await fx.notify([a.volunteer], {
        type: 'assignment.reminder',
        title: 'Pickup reminder',
        body: `${d.title} must be collected in the next ${minutes} minutes.`,
        link: `/volunteer/tasks/${String(a._id)}`,
      });
      sent++;
    });
  }
  return sent;
}

/** Photos that were uploaded but never posted. */
export async function removeUnusedPhotos(now = new Date()): Promise<number> {
  const old = await DonationImage.find({ donation: null, assignment: null, createdAt: { $lte: new Date(now.getTime() - 86_400_000) } }).limit(100).lean<DonationImageDoc[]>();
  for (const image of old) {
    await removeFile({ provider: image.provider, key: image.storageKey }).catch((error: unknown) => logger.warn({ error: String(error) }, 'Could not delete an unused photo'));
    await DonationImage.deleteOne({ _id: image._id });
  }
  return old.length;
}

let timer: NodeJS.Timeout | null = null;
let running = false;

export function startScheduler(): void {
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const expired = await expireOverdueDonations();
      const reminded = await sendPickupReminders();
      await removeUnusedPhotos();
      if (expired || reminded) logger.info({ expired, reminded }, 'Scheduled checks');
    } catch (error) {
      logger.error({ err: error }, 'Scheduled checks failed');
    } finally {
      running = false;
    }
  };
  timer = setInterval(() => void tick(), 60_000);
  void tick();
}
export function stopScheduler(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
