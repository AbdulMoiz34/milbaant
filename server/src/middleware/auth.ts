import type { NextFunction, Request, Response } from 'express';
import { PERMISSIONS, permissionNeedsVerification, roleCan, type Permission } from '@milbaant/shared';
import { isAllowedOrigin } from '../config/env';
import type { NgoProfileDoc, VolunteerProfileDoc } from '../models';
import { COOKIE_NAME, resolveSession, type Session } from '../services/session';
import { forbidden, unauthorized } from '../utils/errors';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      session?: Session;
    }
  }
}

/** Everything a service needs to know about who is acting. */
export interface Actor extends Session {
  ip: string | null;
  userAgent: string | null;
}
export interface NgoActor extends Actor {
  ngo: NgoProfileDoc;
}
export interface VolunteerActor extends Actor {
  volunteer: VolunteerProfileDoc;
}

export async function attachSession(req: Request, _res: Response, next: NextFunction) {
  const token = (req.cookies as Record<string, string> | undefined)?.[COOKIE_NAME];
  if (token) req.session = (await resolveSession(token)) ?? undefined;
  next();
}

export function requireSignIn(req: Request, _res: Response, next: NextFunction) {
  if (!req.session) throw unauthorized();
  next();
}

/** Allows the request when the signed-in role holds at least one of the permissions. */
export function authorize(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const session = req.session;
    if (!session) throw unauthorized();
    const allowed = permissions.filter((p) => roleCan(session.user.role, p));
    if (!allowed.length) {
      throw forbidden(`Only ${[...new Set(permissions.flatMap((p) => PERMISSIONS[p].roles))].join(' or ')} accounts can do this`);
    }
    if (allowed.every(permissionNeedsVerification)) assertVerified(session);
    next();
  };
}

export function assertVerified(session: Session) {
  if (session.user.role === 'ngo' && session.ngo?.verificationStatus !== 'verified') {
    throw forbidden('Your organisation must be verified by an admin before you can do this');
  }
  if (session.user.role === 'volunteer' && session.volunteer?.verificationStatus !== 'verified') {
    throw forbidden('Your volunteer account must be verified before you can do this');
  }
}

/** Blocks other websites from using a signed-in visitor's cookie. */
export function sameSiteOnly(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (!origin || isAllowedOrigin(origin)) return next();
  try {
    if (new URL(origin).host === req.headers.host) return next();
  } catch {
    // fall through to the error below
  }
  throw forbidden('This request came from another website');
}

export function actorOf(req: Request): Actor {
  if (!req.session) throw unauthorized();
  return { ...req.session, ip: req.ip ?? null, userAgent: req.headers['user-agent']?.slice(0, 200) ?? null };
}
export function ngoActor(req: Request): NgoActor {
  const actor = actorOf(req);
  if (!actor.ngo) throw forbidden('This needs an NGO account');
  return actor as NgoActor;
}
export function volunteerActor(req: Request): VolunteerActor {
  const actor = actorOf(req);
  if (!actor.volunteer) throw forbidden('This needs a volunteer account');
  return actor as VolunteerActor;
}
