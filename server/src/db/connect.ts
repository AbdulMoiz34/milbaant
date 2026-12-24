import { mkdirSync } from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { DATA_DIR, env } from '../config/env';
import { logger } from '../utils/logger';

const DB_NAME = 'milbaant';
const LOCAL_PORT = 27117;
const REPLICA_SET = 'milbaant';
const LOCAL_URI = `mongodb://127.0.0.1:${LOCAL_PORT}/?replicaSet=${REPLICA_SET}`;

// Every query inside a transaction picks up its session automatically.
mongoose.set('transactionAsyncLocalStorage', true);
mongoose.set('strictQuery', true);

interface Stoppable {
  stop(): Promise<unknown>;
}
let localServer: Stoppable | null = null;
let transactions: boolean | null = null;

async function reachable(uri: string): Promise<boolean> {
  const probe = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 700 });
  try {
    await probe.asPromise();
    return true;
  } catch {
    return false;
  } finally {
    await probe.close().catch(() => undefined);
  }
}

/** Starts a private MongoDB for development so nothing has to be installed first. */
async function startLocalDatabase(): Promise<string> {
  if (await reachable(LOCAL_URI)) return LOCAL_URI;
  logger.info('No MONGODB_URI set. Starting a local MongoDB. The first start downloads it once, which can take a few minutes.');
  const { MongoMemoryReplSet } = await import('mongodb-memory-server');
  const dbPath = path.join(DATA_DIR, 'db');
  mkdirSync(dbPath, { recursive: true });
  const server = new MongoMemoryReplSet({
    replSet: { name: REPLICA_SET, count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ port: LOCAL_PORT, dbPath, storageEngine: 'wiredTiger' }],
  });
  try {
    await server.start();
    await server.waitUntilRunning();
  } catch (error) {
    throw new Error(
      'The local MongoDB could not start. Check your internet connection, because it is downloaded the first time. ' +
        'If it does not run on this computer, create a free MongoDB Atlas database and put its address into .env as MONGODB_URI.',
      { cause: error },
    );
  }
  localServer = { stop: () => server.stop({ doCleanup: false }) };
  return LOCAL_URI;
}

export async function connectDatabase(uri = env.MONGODB_URI): Promise<void> {
  const target = uri ?? (await startLocalDatabase());
  await mongoose.connect(target, { dbName: DB_NAME, serverSelectionTimeoutMS: 15_000, autoIndex: false });
  transactions = await supportsTransactions();
  if (!transactions) {
    const message = 'This MongoDB is not a replica set, so transactions are unavailable.';
    if (env.isProduction) throw new Error(`${message} Use MongoDB Atlas or start mongod with --replSet.`);
    logger.warn(`${message} Fine for trying things out, not for real use.`);
  }
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
  logger.info(`Database ready (${uri ? 'MONGODB_URI' : 'local development database'})`);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  await localServer?.stop();
  localServer = null;
}

async function supportsTransactions(): Promise<boolean> {
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  return Boolean(hello.setName) || hello.msg === 'isdbgrid';
}

/** All changes inside `work` are saved together or not at all. The callback may run again if MongoDB asks for a retry. */
export async function withTransaction<T>(work: () => Promise<T>): Promise<T> {
  if (transactions === null) transactions = await supportsTransactions();
  if (!transactions) return work();
  let result!: T;
  await mongoose.connection.transaction(async () => {
    result = await work();
  });
  return result;
}
