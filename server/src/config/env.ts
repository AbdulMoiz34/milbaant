import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

/** Folder of the server package, both when running from src and from dist. */
function findServerRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const file = path.join(dir, 'package.json');
    if (existsSync(file) && (JSON.parse(readFileSync(file, 'utf8')) as { name?: string }).name === 'server') return dir;
    dir = path.dirname(dir);
  }
  return process.cwd();
}

export const SERVER_ROOT = findServerRoot();
export const REPO_ROOT = path.dirname(SERVER_ROOT);
export const DATA_DIR = path.join(SERVER_ROOT, '.data');
/** True for "npm start", false while developing with "npm run dev". */
export const IS_BUILD = path.dirname(fileURLToPath(import.meta.url)).startsWith(path.join(SERVER_ROOT, 'dist'));

if (process.env.NODE_ENV !== 'test') dotenv.config({ path: path.join(REPO_ROOT, '.env'), quiet: true });

/** Where local storage keeps files. Point it at a persistent disk when hosting. */
export const UPLOAD_DIR = process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.join(SERVER_ROOT, 'uploads');

const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const flag = (fallback: boolean) =>
  z.preprocess(blank, z.enum(['true', 'false', '1', '0']).optional()).transform((v) => (v ? v === 'true' || v === '1' : fallback));
const optional = z.preprocess(blank, z.string().trim().optional());

const schema = z.object({
  NODE_ENV: z.preprocess(blank, z.enum(['development', 'test', 'production']).default('development')),
  PORT: z.preprocess(blank, z.coerce.number().int().default(4000)),
  /** The finished build delivers the web app itself. During development Vite does. */
  CLIENT_URL: z.preprocess(blank, z.string().optional()),
  TRUST_PROXY: z.preprocess(blank, z.coerce.number().int().min(0).default(0)),
  MONGODB_URI: optional,
  JWT_SECRET: optional,
  JWT_EXPIRES_DAYS: z.preprocess(blank, z.coerce.number().min(1).max(90).default(7)),
  COOKIE_SAMESITE: z.preprocess(blank, z.enum(['lax', 'strict', 'none']).default('lax')),
  ADMIN_NAME: optional,
  ADMIN_EMAIL: optional,
  ADMIN_PASSWORD: optional,
  /** Defaults to on during development and off everywhere else. */
  DEMO_MODE: z.preprocess(blank, z.enum(['true', 'false', '1', '0']).optional()),
  STORAGE_PROVIDER: z.preprocess(blank, z.enum(['local', 'cloudinary']).default('local')),
  CLOUDINARY_CLOUD_NAME: optional,
  CLOUDINARY_API_KEY: optional,
  CLOUDINARY_API_SECRET: optional,
  MAX_UPLOAD_MB: z.preprocess(blank, z.coerce.number().min(1).max(25).default(8)),
  GEMINI_API_KEY: optional,
  GEMINI_MODEL: z.preprocess(blank, z.string().default('gemini-3.8-flash')),
  GEMINI_BASE_URL: z.preprocess(blank, z.string().default('https://generativelanguage.googleapis.com/v1beta')),
  GEOCODER: z.preprocess(blank, z.enum(['nominatim', 'off']).default('nominatim')),
  NOMINATIM_URL: z.preprocess(blank, z.string().default('https://nominatim.openstreetmap.org')),
  CONTACT_EMAIL: optional,
  RATE_LIMIT: flag(true),
  LOG_LEVEL: z.preprocess(blank, z.string().default('info')),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const list = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Invalid environment settings:\n${list}\nSee .env.example.`);
}
const raw = parsed.data;
const isProduction = raw.NODE_ENV === 'production';

/** Local development keeps one generated secret so sign-ins survive restarts. */
function developmentSecret(): string {
  const file = path.join(DATA_DIR, 'jwt-secret');
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  mkdirSync(DATA_DIR, { recursive: true });
  const secret = randomBytes(48).toString('hex');
  writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

if (isProduction) {
  const problems: string[] = [];
  if (!raw.JWT_SECRET || raw.JWT_SECRET.length < 32) problems.push('JWT_SECRET must be set and at least 32 characters');
  if (!raw.MONGODB_URI) problems.push('MONGODB_URI must be set');
  if (raw.STORAGE_PROVIDER === 'cloudinary' && !(raw.CLOUDINARY_CLOUD_NAME && raw.CLOUDINARY_API_KEY && raw.CLOUDINARY_API_SECRET)) {
    problems.push('Cloudinary storage needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET');
  }
  if (problems.length) throw new Error(`Cannot start in production:\n  ${problems.join('\n  ')}`);
}

const clientOrigins = (raw.CLIENT_URL ?? `http://localhost:${IS_BUILD ? raw.PORT : 5173}`).split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);

export const env = {
  ...raw,
  isProduction,
  isTest: raw.NODE_ENV === 'test',
  demoMode: raw.DEMO_MODE ? raw.DEMO_MODE === 'true' || raw.DEMO_MODE === '1' : raw.NODE_ENV === 'development',
  jwtSecret: raw.JWT_SECRET ?? developmentSecret(),
  clientOrigins,
  /** Whether people reach the app over HTTPS. Decides how strict cookies and security headers can be. */
  https: clientOrigins.length > 0 && clientOrigins.every((o) => o.startsWith('https://')),
  aiEnabled: Boolean(raw.GEMINI_API_KEY),
};

/** Browser origins that may use the API with a signed-in cookie. */
export function isAllowedOrigin(origin: string): boolean {
  if (env.clientOrigins.includes(origin)) return true;
  if (isProduction) return false;
  // During development also allow this machine and phones on the same network.
  return /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(origin);
}
