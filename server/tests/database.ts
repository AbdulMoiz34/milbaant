import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

/** One private MongoDB replica set for the whole run, so transactions behave as in production. */
export default async function setup() {
  const uploads = mkdtempSync(path.join(tmpdir(), 'milbaant-test-'));
  process.env.UPLOAD_DIR = uploads;
  let server: MongoMemoryReplSet | null = null;
  if (process.env.MONGODB_URI_TEST) process.env.MONGODB_URI = process.env.MONGODB_URI_TEST;
  else {
    server = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    process.env.MONGODB_URI = server.getUri();
  }
  return async () => {
    await server?.stop();
    rmSync(uploads, { recursive: true, force: true });
  };
}
