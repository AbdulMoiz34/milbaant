import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type {
  InviteDTO,
  LoginInput,
  MeDTO,
  RegisterInput,
  TeamMemberDTO,
  acceptInviteSchema,
  beneficiaryProfileSchema,
  donorProfileSchema,
  ngoProfileSchema,
  updateAccountSchema,
  volunteerProfileSchema,
} from '@milbaant/shared';
import { env } from '../config/env';
import type { Actor, NgoActor } from '../middleware/auth';
import {
  AccessToken,
  BeneficiaryProfile,
  DonorProfile,
  NgoProfile,
  User,
  VolunteerProfile,
  type AccessTokenDoc,
  type BeneficiaryProfileDoc,
  type DonorProfileDoc,
  type NgoProfileDoc,
  type UserDoc,
} from '../models';
import { disconnectUser, rooms } from '../realtime/socket';
import { AppError, badRequest, conflict, forbidden, notFound } from '../utils/errors';
import { iso, same, secretToken, toLatLng, toPoint, type Id } from '../utils/misc';
import { activeArea, activeAreas, catalog } from './catalog';
import { adminIds, ngoMemberIds } from './people';
import { presentNgo, presentUser, presentVolunteers } from './present';
import { loadProfiles, type Session } from './session';
import { getSettings } from './settings';
import { Effects, runWorkflow } from './workflow';

const ROUNDS = env.isTest ? 4 : env.isProduction ? 12 : 10;
export const hashPassword = (password: string) => bcrypt.hash(password, ROUNDS);
const emailTaken = () => new AppError(409, 'conflict', 'An account with this email already exists', { email: 'An account with this email already exists. Sign in instead.' });

/* ------------------------------------------------------------------ Sign-up and sign-in */

type Meta = { ip: string | null; userAgent: string | null };
const newActor = (user: UserDoc, meta: Meta): Actor => ({ user, ngo: null, ngoRole: null, volunteer: null, ...meta });

export async function register(input: RegisterInput, meta: Meta): Promise<UserDoc> {
  if (!(await getSettings()).allowRegistration) throw forbidden('New accounts are closed at the moment');
  if (await User.exists({ email: input.email })) throw emailTaken();
  // Everything the browser sent is checked against the database before it is used.
  if (input.role === 'ngo') {
    await activeAreas(input.serviceAreas);
    if (await NgoProfile.exists({ registrationNumber: input.registrationNumber }).collation({ locale: 'en', strength: 2 })) {
      throw new AppError(409, 'conflict', 'This registration number is already in use', { registrationNumber: 'This number is already registered. Ask the owner to invite you to the team.' });
    }
  }
  if (input.role === 'volunteer') {
    await activeAreas(input.serviceAreas);
    if (input.ngo && !(await NgoProfile.exists({ _id: input.ngo, verificationStatus: 'verified' }))) {
      throw badRequest('Choose an NGO from the list', { ngo: 'Choose an NGO from the list' });
    }
  }
  if (input.role === 'beneficiary') await activeArea(input.area);
  if (input.role === 'donor' && input.area) await activeArea(input.area);
  const passwordHash = await hashPassword(input.password);

  return runWorkflow(null, async (outer) => {
    const [doc] = await User.create([
      { name: input.name, email: input.email, phone: input.phone, passwordHash, role: input.role, lastLoginAt: new Date() },
    ]).catch((error: { code?: number }) => {
      throw error.code === 11000 ? emailTaken() : error;
    });
    const user = doc!.toObject() as UserDoc;
    const fx = new Effects(newActor(user, meta));
    await fx.audit('account.created', { type: 'user', id: user._id, label: user.name }, { role: user.role });

    if (input.role === 'donor') {
      await DonorProfile.create([{ user: user._id, donorType: input.donorType, organizationName: input.organizationName ?? null, address: input.address ?? null, area: input.area ?? null }]);
    }
    if (input.role === 'beneficiary') {
      await BeneficiaryProfile.create([{ user: user._id, householdSize: input.householdSize, address: input.address, area: input.area }]);
    }
    if (input.role === 'ngo') {
      const [ngo] = await NgoProfile.create([
        {
          owner: user._id,
          members: [{ user: user._id, role: 'owner', title: 'Owner', joinedAt: new Date() }],
          name: input.organizationName,
          registrationNumber: input.registrationNumber,
          description: input.description ?? null,
          phone: input.phone,
          email: input.email,
          address: input.address,
          serviceAreas: input.serviceAreas,
        },
      ]);
      await outer.notify(await adminIds(), { type: 'ngo.registered', title: 'New NGO registration', body: `${input.organizationName} is waiting for verification.`, link: `/admin/verifications/ngos/${String(ngo!._id)}` });
    }
    if (input.role === 'volunteer') {
      const [volunteer] = await VolunteerProfile.create([{ user: user._id, vehicle: input.vehicle, serviceAreas: input.serviceAreas, ngo: input.ngo ?? null }]);
      const message = { type: 'volunteer.registered', title: 'New volunteer registration', body: `${user.name} is waiting for verification.` };
      await outer.notify(await adminIds(), { ...message, link: `/admin/verifications/volunteers/${String(volunteer!._id)}` });
      if (input.ngo) await outer.notify(await ngoMemberIds(input.ngo), { ...message, link: '/ngo/volunteers' });
    }
    return user;
  });
}

// Comparing against a real hash even for unknown emails keeps response times alike.
const DUMMY_HASH = bcrypt.hashSync('no such account', ROUNDS);

export async function login(input: LoginInput, meta: Meta): Promise<UserDoc> {
  const user = await User.findOne({ email: input.email }).select('+passwordHash').lean<UserDoc>();
  const matches = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !matches) throw new AppError(401, 'wrong_credentials', 'That email and password do not match');
  if (user.status !== 'active') {
    throw forbidden(user.suspendedReason ? `This account is suspended: ${user.suspendedReason}` : 'This account is suspended. Contact the platform team.');
  }
  const now = new Date();
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: now } }, { timestamps: false });
  if (user.role === 'admin') await new Effects(newActor(user, meta)).audit('admin.signed_in', { type: 'user', id: user._id, label: user.name });
  return { ...user, lastLoginAt: now };
}

/* ------------------------------------------------------------------ My account */

export async function me(session: Session): Promise<MeDTO> {
  const { user, ngo, ngoRole, volunteer } = session;
  const base: MeDTO = presentUser(user);
  const c = await catalog();
  const area = (id: Id | null | undefined) => {
    const found = id ? c.areas.get(String(id)) : null;
    return found ? { id: String(found._id), name: found.name } : null;
  };
  if (user.role === 'donor') {
    const p = await DonorProfile.findOne({ user: user._id }).lean<DonorProfileDoc>();
    base.donor = {
      donorType: p?.donorType ?? 'individual',
      organizationName: p?.organizationName ?? null,
      address: p?.address ?? null,
      area: area(p?.area),
      location: toLatLng(p?.location),
    };
  }
  if (user.role === 'beneficiary') {
    const p = await BeneficiaryProfile.findOne({ user: user._id }).lean<BeneficiaryProfileDoc>();
    if (p) base.beneficiary = { householdSize: p.householdSize, address: p.address, area: area(p.area), location: toLatLng(p.location) };
  }
  if (ngo && ngoRole) {
    base.ngo = await presentNgo(ngo);
    base.ngoRole = ngoRole;
  }
  if (volunteer) {
    const [dto] = await presentVolunteers([volunteer]);
    if (dto) base.volunteer = dto;
  }
  return base;
}

export async function refreshSession(actor: Session): Promise<Session> {
  const user = (await User.findById(actor.user._id).lean<UserDoc>())!;
  return { user, ...(await loadProfiles(user._id, user.role)) };
}

export async function updateAccount(actor: Actor, input: z.output<typeof updateAccountSchema>) {
  await User.updateOne({ _id: actor.user._id }, { $set: input });
}

export async function updateDonorProfile(actor: Actor, input: z.output<typeof donorProfileSchema>) {
  if (input.area) await activeArea(input.area);
  const { location, ...rest } = input;
  await DonorProfile.updateOne(
    { user: actor.user._id },
    { $set: { ...rest, ...(location ? { location: toPoint(location) } : {}) }, ...(location === null ? { $unset: { location: 1 } } : {}) },
    { upsert: true },
  );
}

export async function updateBeneficiaryProfile(actor: Actor, input: z.output<typeof beneficiaryProfileSchema>) {
  if (input.area) await activeArea(input.area);
  const { location, ...rest } = input;
  await BeneficiaryProfile.updateOne(
    { user: actor.user._id },
    { $set: { ...rest, ...(location ? { location: toPoint(location) } : {}) }, ...(location === null ? { $unset: { location: 1 } } : {}) },
  );
}

/** Changing the legal identity of a verified NGO sends it back to an admin for checking. */
export async function updateNgoProfile(actor: NgoActor, input: z.output<typeof ngoProfileSchema>) {
  if (actor.ngoRole !== 'owner') throw forbidden('Only the owner can edit the organisation profile');
  if (input.serviceAreas) await activeAreas(input.serviceAreas);
  const identityChanged =
    (input.organizationName !== undefined && input.organizationName !== actor.ngo.name) ||
    (input.registrationNumber !== undefined && input.registrationNumber !== actor.ngo.registrationNumber);
  const recheck = identityChanged && actor.ngo.verificationStatus === 'verified';
  const { location, organizationName, ...rest } = input;
  await runWorkflow(actor, async (fx) => {
    await NgoProfile.updateOne(
      { _id: actor.ngo._id },
      {
        $set: {
          ...rest,
          ...(organizationName ? { name: organizationName } : {}),
          ...(location ? { location: toPoint(location) } : {}),
          ...(recheck ? { verificationStatus: 'pending', verificationNote: 'The name or registration number changed, so an admin needs to check it again.' } : {}),
          // An application that was turned down can be corrected and sent again.
          ...(actor.ngo.verificationStatus === 'rejected' ? { verificationStatus: 'pending' } : {}),
        },
        ...(location === null ? { $unset: { location: 1 } } : {}),
      },
    ).catch((error: { code?: number }) => {
      if (error.code === 11000) throw new AppError(409, 'conflict', 'This registration number is already in use', { registrationNumber: 'This registration number is already in use' });
      throw error;
    });
    await fx.audit('ngo.updated', { type: 'ngo', id: actor.ngo._id, label: organizationName ?? actor.ngo.name }, { fields: Object.keys(input) });
    if (recheck || actor.ngo.verificationStatus === 'rejected') {
      await fx.notify(await adminIds(), { type: 'ngo.registered', title: 'NGO needs another check', body: `${organizationName ?? actor.ngo.name} changed its details.`, link: `/admin/verifications/ngos/${String(actor.ngo._id)}` });
      fx.send([rooms.ngo(actor.ngo._id)], 'verification:changed', { status: 'pending' });
    }
  });
}

export async function updateVolunteerProfile(actor: Actor, input: z.output<typeof volunteerProfileSchema>) {
  if (input.serviceAreas) await activeAreas(input.serviceAreas);
  await VolunteerProfile.updateOne({ user: actor.user._id }, { $set: input });
}

export async function changePassword(actor: Actor, currentPassword: string, newPassword: string): Promise<UserDoc> {
  const user = (await User.findById(actor.user._id).select('+passwordHash').lean<UserDoc>())!;
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw badRequest('Your current password is not correct', { currentPassword: 'This is not your current password' });
  }
  return setPassword(actor, user._id, newPassword, 'account.password_changed');
}

/** Ends every other session of the account. */
async function setPassword(actor: Actor | null, userId: Id, password: string, action: string): Promise<UserDoc> {
  const passwordHash = await hashPassword(password);
  const user = await runWorkflow(actor, async (fx) => {
    const u = (await User.findByIdAndUpdate(userId, { $set: { passwordHash }, $inc: { tokenVersion: 1 } }, { returnDocument: 'after' }).lean<UserDoc>())!;
    await fx.audit(action, { type: 'user', id: u._id, label: u.name });
    return u;
  });
  disconnectUser(userId);
  return user;
}

/* ------------------------------------------------------------------ One-time links */

const digest = (token: string) => createHash('sha256').update(token).digest('hex');

async function findToken(kind: AccessTokenDoc['kind'], token: string): Promise<AccessTokenDoc> {
  const doc = await AccessToken.findOne({ kind, tokenHash: digest(token), usedAt: null, expiresAt: { $gt: new Date() } }).lean<AccessTokenDoc>();
  if (!doc) throw new AppError(410, 'link_expired', 'This link has expired or was already used. Ask for a new one.');
  return doc;
}

export async function teamOf(ngo: NgoProfileDoc): Promise<{ members: TeamMemberDTO[]; invites: InviteDTO[] }> {
  const [users, invites] = await Promise.all([
    User.find({ _id: { $in: ngo.members.map((m) => m.user) } }).lean<UserDoc[]>(),
    AccessToken.find({ kind: 'ngo_invite', ngo: ngo._id, usedAt: null, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).lean<AccessTokenDoc[]>(),
  ]);
  return {
    members: ngo.members.flatMap((m) => {
      const u = users.find((x) => same(x._id, m.user));
      return u ? [{ id: String(u._id), name: u.name, email: u.email, phone: u.phone, title: m.title ?? null, role: m.role, joinedAt: iso(m.joinedAt)! }] : [];
    }),
    invites: invites.map((i) => ({ id: String(i._id), email: i.email ?? '', title: i.title ?? null, expiresAt: iso(i.expiresAt)! })),
  };
}

function ownerOnly(actor: NgoActor) {
  if (actor.ngoRole !== 'owner') throw forbidden('Only the owner can manage the team');
}

/** Returns a link the owner shares personally. No email service is needed. */
export async function inviteMember(actor: NgoActor, email: string, title?: string): Promise<{ url: string; expiresAt: string }> {
  ownerOnly(actor);
  if (await User.exists({ email })) throw new AppError(409, 'conflict', 'This email already has an account', { email: 'This email already has an account' });
  const token = secretToken();
  const expiresAt = new Date(Date.now() + 7 * 86_400_000);
  await runWorkflow(actor, async (fx) => {
    await AccessToken.deleteMany({ kind: 'ngo_invite', ngo: actor.ngo._id, email });
    await AccessToken.create([{ kind: 'ngo_invite', tokenHash: digest(token), email, title: title ?? null, ngo: actor.ngo._id, createdBy: actor.user._id, expiresAt }]);
    await fx.audit('team.invited', { type: 'ngo', id: actor.ngo._id, label: actor.ngo.name }, { email });
  });
  return { url: `${env.clientOrigins[0]}/join/${token}`, expiresAt: expiresAt.toISOString() };
}
export async function cancelInvite(actor: NgoActor, id: string): Promise<void> {
  ownerOnly(actor);
  const result = await AccessToken.deleteOne({ _id: id, kind: 'ngo_invite', ngo: actor.ngo._id });
  if (!result.deletedCount) throw notFound('This invitation');
}
export async function readInvite(token: string): Promise<{ email: string; ngoName: string }> {
  const invite = await findToken('ngo_invite', token);
  const ngo = await NgoProfile.findById(invite.ngo).select('name').lean<NgoProfileDoc>();
  return { email: invite.email ?? '', ngoName: ngo?.name ?? '' };
}
export async function acceptInvite(token: string, input: z.output<typeof acceptInviteSchema>, meta: Meta): Promise<UserDoc> {
  const invite = await findToken('ngo_invite', token);
  const email = invite.email!;
  if (await User.exists({ email })) throw emailTaken();
  const passwordHash = await hashPassword(input.password);
  return runWorkflow(null, async (outer) => {
    const used = await AccessToken.updateOne({ _id: invite._id, usedAt: null }, { $set: { usedAt: new Date() } });
    if (!used.modifiedCount) throw conflict('This link was already used');
    const [doc] = await User.create([{ name: input.name, email, phone: input.phone, passwordHash, role: 'ngo', lastLoginAt: new Date() }]);
    const user = doc!.toObject() as UserDoc;
    const ngo = (await NgoProfile.findByIdAndUpdate(
      invite.ngo,
      { $push: { members: { user: user._id, role: 'coordinator', title: invite.title ?? null, joinedAt: new Date() } } },
      { returnDocument: 'after' },
    ).lean<NgoProfileDoc>())!;
    await new Effects(newActor(user, meta)).audit('team.joined', { type: 'ngo', id: ngo._id, label: ngo.name }, { email: user.email });
    await outer.notify([ngo.owner], { type: 'team.joined', title: `${user.name} joined your team`, body: 'They can now work on donations and requests.', link: '/ngo/team' });
    return user;
  });
}
export async function removeMember(actor: NgoActor, userId: string): Promise<void> {
  ownerOnly(actor);
  if (same(userId, actor.ngo.owner)) throw conflict('The owner cannot be removed');
  if (!actor.ngo.members.some((m) => same(m.user, userId))) throw notFound('This team member');
  await runWorkflow(actor, async (fx) => {
    await NgoProfile.updateOne({ _id: actor.ngo._id }, { $pull: { members: { user: userId } } });
    // Without a team the account has nothing to work on, so it is closed.
    const user = await User.findByIdAndUpdate(userId, { $set: { status: 'suspended', suspendedReason: `Removed from ${actor.ngo.name}` }, $inc: { tokenVersion: 1 } }).lean<UserDoc>();
    await fx.audit('team.removed', { type: 'ngo', id: actor.ngo._id, label: actor.ngo.name }, { member: user?.name });
  });
  disconnectUser(userId);
}

export async function createResetLink(actor: Actor, userId: string): Promise<{ url: string; expiresAt: string }> {
  const user = await User.findById(userId).lean<UserDoc>();
  if (!user) throw notFound('This account');
  const token = secretToken();
  const expiresAt = new Date(Date.now() + 24 * 3_600_000);
  await runWorkflow(actor, async (fx) => {
    await AccessToken.deleteMany({ kind: 'password_reset', user: user._id });
    await AccessToken.create([{ kind: 'password_reset', tokenHash: digest(token), user: user._id, createdBy: actor.user._id, expiresAt }]);
    await fx.audit('account.reset_link_created', { type: 'user', id: user._id, label: user.name });
  });
  return { url: `${env.clientOrigins[0]}/reset/${token}`, expiresAt: expiresAt.toISOString() };
}
export async function resetPassword(token: string, password: string): Promise<void> {
  const reset = await findToken('password_reset', token);
  const used = await AccessToken.updateOne({ _id: reset._id, usedAt: null }, { $set: { usedAt: new Date() } });
  if (!used.modifiedCount || !reset.user) throw conflict('This link was already used');
  await setPassword(null, reset.user, password, 'account.password_reset');
}
