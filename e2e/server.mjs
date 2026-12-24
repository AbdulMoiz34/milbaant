/** Starts the finished build with a fresh, temporary database, so tests never touch your own data. */
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.E2E_PORT ?? 4300);
export const URL_BASE = `http://localhost:${PORT}`;

export function build() {
  const done = spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'pipe', shell: process.platform === 'win32' });
  if (done.status !== 0) throw new Error(`The build failed:\n${done.stdout}\n${done.stderr}`);
}

export async function startServer() {
  const require = createRequire(path.join(ROOT, 'server', 'package.json'));
  const { MongoMemoryReplSet } = require('mongodb-memory-server');
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  const uploads = mkdtempSync(path.join(os.tmpdir(), 'milbaant-e2e-'));
  let log = '';
  const child = spawn(process.execPath, ['dist/index.js'], {
    cwd: path.join(ROOT, 'server'),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(PORT),
      CLIENT_URL: URL_BASE,
      MONGODB_URI: db.getUri(),
      JWT_SECRET: randomBytes(32).toString('hex'),
      DEMO_MODE: 'true',
      STORAGE_PROVIDER: 'local',
      UPLOAD_DIR: uploads,
      GEMINI_API_KEY: '',
      GEOCODER: 'off',
      // One machine signs in many times here. The limits themselves are covered by the server tests.
      RATE_LIMIT: 'false',
    },
  });
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  const stop = async () => {
    child.kill('SIGTERM');
    await new Promise((r) => (child.exitCode === null ? child.once('exit', r) : r()));
    await db.stop();
    rmSync(uploads, { recursive: true, force: true });
  };
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    const up = await fetch(`${URL_BASE}/api/health`).then((r) => r.ok, () => false);
    if (up) return { stop, log: () => log };
    await new Promise((r) => setTimeout(r, 500));
  }
  await stop();
  throw new Error(`The server did not start:\n${log}`);
}
