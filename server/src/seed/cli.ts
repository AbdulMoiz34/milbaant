import { rm } from 'node:fs/promises';
import mongoose from 'mongoose';
import { UPLOAD_DIR, env } from '../config/env';
import { connectDatabase, disconnectDatabase } from '../db/connect';
import { User } from '../models';
import { ensureBasics } from '../services/bootstrap';
import { logger } from '../utils/logger';
import { seedDemo } from '.';

const reset = process.argv.includes('--reset');
try {
  if (env.isProduction && !process.argv.includes('--force')) {
    throw new Error('Demo data is for development. To load it in production anyway, add --force.');
  }
  await connectDatabase();
  if (reset) {
    logger.warn('Deleting every record in this database');
    for (const m of Object.values(mongoose.models)) await m.deleteMany({});
    if (env.STORAGE_PROVIDER === 'local') await rm(UPLOAD_DIR, { recursive: true, force: true });
  } else if (await User.exists({})) {
    logger.info('This database already has accounts, so nothing was added. Use "npm run seed:reset" to start again.');
    await disconnectDatabase();
    process.exit(0);
  }
  await ensureBasics();
  await seedDemo();
  await disconnectDatabase();
  process.exit(0);
} catch (error) {
  logger.error({ err: error }, 'Seeding failed');
  setTimeout(() => process.exit(1), 200);
}
