import type { CookieOptions } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@milbaant/shared';
import { env } from '../config/env';
import { NgoProfile, User, VolunteerProfile, type NgoProfileDoc, type UserDoc, type VolunteerProfileDoc } from '../models';

export const COOKIE_NAME = 'milbaant_session';

export interface Session {
  user: UserDoc;
  ngo: NgoProfileDoc | null;
  ngoRole: 'owner' | 'coordinator' | null;
  volunteer: VolunteerProfileDoc | null;
}
interface TokenPayload {
  sub: string;
  v: number;
}

export function signSession(user: Pick<UserDoc, '_id' | 'tokenVersion'>): string {
  const payload: TokenPayload = { sub: String(user._id), v: user.tokenVersion };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.JWT_EXPIRES_DAYS * 86_400, algorithm: 'HS256' });
}

export function cookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: env.COOKIE_SAMESITE,
    secure: env.isProduction || env.COOKIE_SAMESITE === 'none',
    path: '/',
  };
}

/**
 * Reads the account behind a token. Role, status and memberships always come from the
 * database, so suspending someone or changing a role takes effect on the next request.
 */
export async function resolveSession(token: string): Promise<Session | null> {
  let payload: TokenPayload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }) as unknown as TokenPayload;
  } catch {
    return null;
  }
  const user = await User.findById(payload.sub).lean<UserDoc>();
  if (!user || user.status !== 'active' || user.tokenVersion !== payload.v) return null;
  return { user, ...(await loadProfiles(user._id, user.role)) };
}

export async function loadProfiles(userId: UserDoc['_id'], role: Role) {
  let ngo: NgoProfileDoc | null = null;
  let ngoRole: Session['ngoRole'] = null;
  let volunteer: VolunteerProfileDoc | null = null;
  if (role === 'ngo') {
    ngo = await NgoProfile.findOne({ 'members.user': userId }).lean<NgoProfileDoc>();
    ngoRole = ngo?.members.find((m) => String(m.user) === String(userId))?.role ?? null;
  } else if (role === 'volunteer') {
    volunteer = await VolunteerProfile.findOne({ user: userId }).lean<VolunteerProfileDoc>();
  }
  return { ngo, ngoRole, volunteer };
}
