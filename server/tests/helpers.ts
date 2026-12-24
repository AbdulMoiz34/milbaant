import mongoose from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import type { AssignmentDTO, DonationDetailDTO, MeDTO, PublicMeta, RequestDetailDTO, Role } from '@milbaant/shared';
import { createApp } from '../src/app';
import { connectDatabase, disconnectDatabase } from '../src/db/connect';
import { NgoProfile, User, VolunteerProfile } from '../src/models';
import { hashPassword } from '../src/services/accounts';
import { ensureBasics } from '../src/services/bootstrap';
import { clearSettingsCache } from '../src/services/settings';

export const app = createApp();
export type Agent = ReturnType<typeof request.agent>;
export const PASSWORD = 'Passw0rd1';
export let meta: PublicMeta;

export async function start() {
  await connectDatabase();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
  clearSettingsCache();
  await ensureBasics();
  meta = (await request(app).get('/api/public/meta')).body as PublicMeta;
}
export const stop = () => disconnectDatabase();

export const category = (slug: string) => meta.categories.find((c) => c.slug === slug)!.id;
export const area = (slug: string) => meta.serviceAreas.find((a) => a.slug === slug)!.id;
export const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

let counter = 0;
export async function join(role: Exclude<Role, 'admin'>, extra: Record<string, unknown> = {}): Promise<{ agent: Agent; me: MeDTO; email: string }> {
  counter++;
  const email = `${role}${counter}@test.example`;
  const base = { role, name: `${role} Person ${counter}`, email, phone: '0300 1234567', password: PASSWORD };
  const details = {
    donor: { donorType: 'individual' },
    ngo: { organizationName: `NGO ${counter}`, registrationNumber: `REG-${counter}`, address: 'Office 1, Main road', serviceAreas: [area('gulshan-e-iqbal'), area('liaquatabad')] },
    volunteer: { vehicle: 'motorbike', serviceAreas: [area('gulshan-e-iqbal')] },
    beneficiary: { householdSize: 5, address: 'House 7, Secret Street', area: area('liaquatabad') },
  }[role];
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ ...base, ...details, ...extra });
  if (res.status !== 201) throw new Error(`Could not register ${role}: ${JSON.stringify(res.body)}`);
  return { agent, me: res.body as MeDTO, email };
}

export async function adminAgent(): Promise<Agent> {
  counter++;
  const email = `admin${counter}@test.example`;
  await User.create({ name: 'Test Admin', email, phone: '0300 1234567', passwordHash: await hashPassword(PASSWORD), role: 'admin' });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
  return agent;
}

export async function verifiedNgo(extra: Record<string, unknown> = {}) {
  const ngo = await join('ngo', extra);
  await NgoProfile.updateOne({ _id: ngo.me.ngo!.id }, { $set: { verificationStatus: 'verified' } });
  return { ...ngo, id: ngo.me.ngo!.id };
}
export async function readyVolunteer(ngoId?: string) {
  const v = await join('volunteer', ngoId ? { ngo: ngoId } : {});
  await VolunteerProfile.updateOne({ _id: v.me.volunteer!.id }, { $set: { verificationStatus: 'verified', availability: 'available' } });
  return { ...v, id: v.me.volunteer!.id };
}

export const donationBody = (extra: Record<string, unknown> = {}) => ({
  title: 'Chicken biryani',
  category: category('cooked-meals'),
  quantity: { amount: 15, unit: 'boxes' },
  condition: 'freshly_prepared',
  preparedAt: inHours(-1),
  safeUntil: inHours(6),
  pickup: { address: 'House 14, Block 5', area: area('gulshan-e-iqbal'), windowStart: inHours(0), windowEnd: inHours(4) },
  source: 'form',
  confirmed: true,
  ...extra,
});
export const requestBody = (extra: Record<string, unknown> = {}) => ({
  category: category('cooked-meals'),
  items: 'Dinner',
  quantity: { amount: 6, unit: 'boxes' },
  people: 5,
  urgency: 'today',
  address: 'House 7, Secret Street',
  area: area('liaquatabad'),
  notes: 'Ring twice',
  ...extra,
});

export const photo = () => sharp({ create: { width: 320, height: 240, channels: 3, background: '#4a7' } }).jpeg().toBuffer();

export const detail = async (agent: Agent, id: string) => (await agent.get(`/api/donations/${id}`).expect(200)).body as DonationDetailDTO;
export const requestDetail = async (agent: Agent, id: string) => (await agent.get(`/api/requests/${id}`).expect(200)).body as RequestDetailDTO;
export const task = async (agent: Agent, id: string) => (await agent.get(`/api/assignments/${id}`).expect(200)).body as AssignmentDTO;

/** Runs a donation up to a volunteer being assigned. */
export async function assignedDelivery(options: { amount?: number } = {}) {
  const [donor, ngo, home] = [await join('donor'), await verifiedNgo(), await join('beneficiary')];
  const volunteer = await readyVolunteer(ngo.id);
  const donation = (await donor.agent.post('/api/donations').send(donationBody()).expect(201)).body as { id: string };
  const wish = (await home.agent.post('/api/requests').send(requestBody()).expect(201)).body as { id: string };
  await ngo.agent.post(`/api/donations/${donation.id}/accept`).expect(200);
  await ngo.agent.patch(`/api/requests/${wish.id}/status`).send({ status: 'in_review' }).expect(200);
  await ngo.agent.patch(`/api/requests/${wish.id}/status`).send({ status: 'approved' }).expect(200);
  const allocation = (await ngo.agent.post('/api/allocations').send({ donationId: donation.id, requestId: wish.id, amount: options.amount ?? 15 }).expect(201)).body as { id: string };
  const assignment = (await ngo.agent.post('/api/assignments').send({ allocationId: allocation.id, volunteerId: volunteer.id }).expect(201)).body as { id: string };
  return { donor, ngo, home, volunteer, donation, wish, allocation, assignment };
}

export async function move(agent: Agent, assignmentId: string, ...steps: ('accepted' | 'en_route_pickup' | 'picked_up' | 'en_route_delivery' | 'delivered')[]) {
  for (const status of steps) {
    if (status === 'picked_up') await agent.post(`/api/delivery/${assignmentId}/pickup-proof`).attach('photos', await photo(), 'p.jpg').expect(201);
    if (status === 'delivered') await agent.post(`/api/delivery/${assignmentId}/delivery-proof`).attach('photos', await photo(), 'd.jpg').expect(201);
    await agent.patch(`/api/assignments/${assignmentId}/status`).send({ status }).expect(200);
  }
}
