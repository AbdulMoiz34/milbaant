import { DEFAULT_SETTINGS, type PlatformSettings } from '@milbaant/shared';
import type { Actor } from '../middleware/auth';
import { PlatformSetting, type PlatformSettingDoc } from '../models';
import { runWorkflow } from './workflow';

const TTL = 10_000;
let cached: { value: PlatformSettings; at: number } | null = null;

const pick = (d: PlatformSettings): PlatformSettings => ({
  allowRegistration: d.allowRegistration,
  requireNgoVerification: d.requireNgoVerification,
  requirePickupProof: d.requirePickupProof,
  maxActiveTasksPerVolunteer: d.maxActiveTasksPerVolunteer,
  maxDonationPhotos: d.maxDonationPhotos,
  pickupReminderMinutes: d.pickupReminderMinutes,
  trackingRetentionDays: d.trackingRetentionDays,
});

export async function getSettings(): Promise<PlatformSettings> {
  if (cached && Date.now() - cached.at < TTL) return cached.value;
  const doc = await PlatformSetting.findOne({ key: 'platform' }).lean<PlatformSettingDoc>();
  const value = pick({ ...DEFAULT_SETTINGS, ...(doc ?? {}) });
  cached = { value, at: Date.now() };
  return value;
}

export async function updateSettings(actor: Actor, input: PlatformSettings): Promise<PlatformSettings> {
  const before = await getSettings();
  await runWorkflow(actor, async (fx) => {
    await PlatformSetting.updateOne({ key: 'platform' }, { $set: input }, { upsert: true });
    const changes = Object.fromEntries(
      (Object.keys(input) as (keyof PlatformSettings)[])
        .filter((k) => before[k] !== input[k])
        .map((k) => [k, { from: before[k], to: input[k] }]),
    );
    await fx.audit('settings.updated', { type: 'settings', label: 'Platform settings' }, changes);
  });
  cached = null;
  return getSettings();
}
export const clearSettingsCache = () => {
  cached = null;
};
