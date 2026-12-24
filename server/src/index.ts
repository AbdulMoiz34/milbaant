import { createServer } from 'node:http';
import { IS_BUILD, env } from './config/env';
import { connectDatabase, disconnectDatabase } from './db/connect';
import { createApp } from './app';
import { startScheduler, stopScheduler } from './jobs/scheduler';
import { User } from './models';
import { startRealtime, stopRealtime } from './realtime/socket';
import { ensureBasics, ensureFirstAdmin } from './services/bootstrap';
import { logger } from './utils/logger';

async function main() {
  await connectDatabase();
  await ensureBasics();
  if (env.demoMode && !(await User.exists({}))) {
    logger.info('The database is empty. Adding DEMO DATA.');
    const { seedDemo } = await import('./seed');
    await seedDemo();
  }
  await ensureFirstAdmin();

  const server = createServer(createApp());
  startRealtime(server);
  server.on('error', (error: NodeJS.ErrnoException) => {
    logger.error(error.code === 'EADDRINUSE' ? `Port ${env.PORT} is already in use. Stop the other program or change PORT in .env.` : String(error));
    process.exit(1);
  });
  server.listen(env.PORT, () => {
    logger.info(`${IS_BUILD ? 'App and API' : 'API'} ready on http://localhost:${env.PORT}`);
    logger.info(`AI: ${env.aiEnabled ? env.GEMINI_MODEL : 'built-in parser and rules'} | Storage: ${env.STORAGE_PROVIDER} | Demo data: ${env.demoMode ? 'on' : 'off'}`);
  });
  if (env.isProduction && !env.https) logger.warn('CLIENT_URL does not start with https://. Voice input, location sharing and secure cookies need HTTPS once this is online.');
  startScheduler();

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    stopScheduler();
    await stopRealtime();
    server.close();
    await disconnectDatabase();
    process.exit(0);
  };
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());
}

main().catch((error: unknown) => {
  logger.error(env.isProduction ? { err: error } : {}, `The server could not start. ${error instanceof Error ? error.message : String(error)}`);
  setTimeout(() => process.exit(1), 200);
});
