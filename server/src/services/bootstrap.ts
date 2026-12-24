import { DEFAULT_CATEGORIES, KARACHI_AREAS } from '@milbaant/shared';
import { env } from '../config/env';
import { Category, PlatformSetting, ServiceArea, User } from '../models';
import { logger } from '../utils/logger';
import { toPoint } from '../utils/misc';
import { hashPassword } from './accounts';
import { clearCatalogCache } from './catalog';

/** Categories, areas and settings every installation needs. Safe to run on each start. */
export async function ensureBasics(): Promise<void> {
  if (!(await Category.exists({}))) {
    await Category.insertMany(DEFAULT_CATEGORIES.map((c, i) => ({ ...c, order: i + 1 })));
  }
  if (!(await ServiceArea.exists({}))) {
    await ServiceArea.insertMany(KARACHI_AREAS.map(({ center, ...a }) => ({ ...a, center: toPoint(center) })));
  }
  await PlatformSetting.updateOne({ key: 'platform' }, { $setOnInsert: { key: 'platform' } }, { upsert: true });
  clearCatalogCache();
}

/** Creates the first super admin from the environment. Never touches an existing admin. */
export async function ensureFirstAdmin(): Promise<void> {
  if (await User.exists({ role: 'admin' })) return;
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    if (!env.demoMode) logger.warn('There is no admin account yet. Set ADMIN_EMAIL and ADMIN_PASSWORD and restart.');
    return;
  }
  if (env.ADMIN_PASSWORD.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters');
  await User.create({
    name: env.ADMIN_NAME ?? 'Platform admin',
    email: env.ADMIN_EMAIL,
    phone: '0000000000',
    passwordHash: await hashPassword(env.ADMIN_PASSWORD),
    role: 'admin',
  });
  logger.info(`Created the first admin account: ${env.ADMIN_EMAIL}`);
}
