import type { Request, Response } from 'express';
import {
  acceptInviteSchema,
  availabilitySchema,
  beneficiaryProfileSchema,
  changePasswordSchema,
  donorProfileSchema,
  inviteMemberSchema,
  loginSchema,
  ngoProfileSchema,
  registerSchema,
  setPasswordSchema,
  updateAccountSchema,
  volunteerProfileSchema,
} from '@milbaant/shared';
import { env } from '../config/env';
import { actorOf, ngoActor } from '../middleware/auth';
import type { UserDoc } from '../models';
import * as accounts from '../services/accounts';
import { setAvailability } from '../services/organisations';
import { COOKIE_NAME, cookieOptions, loadProfiles, signSession } from '../services/session';
import { forbidden } from '../utils/errors';
import { body, meta, param } from './helpers';

function startSession(res: Response, user: UserDoc) {
  res.cookie(COOKIE_NAME, signSession(user), { ...cookieOptions(), maxAge: env.JWT_EXPIRES_DAYS * 86_400_000 });
}
const profileOf = async (user: UserDoc) => accounts.me({ user, ...(await loadProfiles(user._id, user.role)) });

export async function register(req: Request, res: Response) {
  const user = await accounts.register(body(req, registerSchema), meta(req));
  startSession(res, user);
  res.status(201).json(await profileOf(user));
}
export async function login(req: Request, res: Response) {
  const user = await accounts.login(body(req, loginSchema), meta(req));
  startSession(res, user);
  res.json(await profileOf(user));
}
export function logout(_req: Request, res: Response) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.status(204).end();
}
export async function me(req: Request, res: Response) {
  res.json(req.session ? await accounts.me(req.session) : null);
}
async function sendMe(req: Request, res: Response) {
  res.json(await accounts.me(await accounts.refreshSession(actorOf(req))));
}

export async function updateAccount(req: Request, res: Response) {
  await accounts.updateAccount(actorOf(req), body(req, updateAccountSchema));
  await sendMe(req, res);
}
export async function updateProfile(req: Request, res: Response) {
  const actor = actorOf(req);
  switch (actor.user.role) {
    case 'donor':
      await accounts.updateDonorProfile(actor, body(req, donorProfileSchema));
      break;
    case 'beneficiary':
      await accounts.updateBeneficiaryProfile(actor, body(req, beneficiaryProfileSchema));
      break;
    case 'ngo':
      await accounts.updateNgoProfile(ngoActor(req), body(req, ngoProfileSchema));
      break;
    case 'volunteer':
      await accounts.updateVolunteerProfile(actor, body(req, volunteerProfileSchema));
      break;
    default:
      throw forbidden('This account has no profile to edit');
  }
  await sendMe(req, res);
}
export async function updateAvailability(req: Request, res: Response) {
  await setAvailability(actorOf(req), body(req, availabilitySchema).availability);
  await sendMe(req, res);
}
export async function changePassword(req: Request, res: Response) {
  const input = body(req, changePasswordSchema);
  const user = await accounts.changePassword(actorOf(req), input.currentPassword, input.newPassword);
  startSession(res, user);
  res.status(204).end();
}

export async function team(req: Request, res: Response) {
  res.json(await accounts.teamOf(ngoActor(req).ngo));
}
export async function invite(req: Request, res: Response) {
  const input = body(req, inviteMemberSchema);
  res.status(201).json(await accounts.inviteMember(ngoActor(req), input.email, input.title));
}
export async function cancelInvite(req: Request, res: Response) {
  await accounts.cancelInvite(ngoActor(req), param(req));
  res.status(204).end();
}
export async function removeMember(req: Request, res: Response) {
  await accounts.removeMember(ngoActor(req), param(req));
  res.status(204).end();
}
export async function readInvite(req: Request, res: Response) {
  res.json(await accounts.readInvite(String(req.params.token)));
}
export async function acceptInvite(req: Request, res: Response) {
  const user = await accounts.acceptInvite(String(req.params.token), body(req, acceptInviteSchema), meta(req));
  startSession(res, user);
  res.status(201).json(await profileOf(user));
}
export async function resetPassword(req: Request, res: Response) {
  await accounts.resetPassword(String(req.params.token), body(req, setPasswordSchema).password);
  res.status(204).end();
}
