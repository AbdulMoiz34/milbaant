import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AssignmentDTO, DonationDetailDTO, RequestDTO } from '@milbaant/shared';
import { DeliveryTracking, VolunteerAssignment } from '../src/models';
import { startRealtime, stopRealtime } from '../src/realtime/socket';
import { PASSWORD, adminAgent, app, area, assignedDelivery, category, detail, donationBody, join, move, photo, requestBody, start, stop, task, verifiedNgo } from './helpers';

let server: Server;
let url: string;
beforeAll(async () => {
  await start();
  server = createServer(app);
  startRealtime(server);
  await new Promise<void>((r) => server.listen(0, r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await stopRealtime();
  server.close();
  await stop();
});

const SECRETS = ['Secret Street', 'Ring twice'];
const point = () => ({ lat: 24.92, lng: 67.09, accuracy: 12, recordedAt: new Date().toISOString() });

describe('household privacy', () => {
  it('never shows donors who receives the food', async () => {
    const x = await assignedDelivery();
    await move(x.volunteer.agent, x.assignment.id, 'accepted', 'en_route_pickup', 'picked_up', 'en_route_delivery', 'delivered');
    const seen = await detail(x.donor.agent, x.donation.id);
    const text = JSON.stringify(seen);
    for (const secret of [...SECRETS, x.home.me.name, x.wish.id, x.home.me.id]) expect(text).not.toContain(secret);
    expect(seen.allocations[0]!.household).toEqual({ label: 'Household of 5', people: 5, area: null });
    // Delivery photos may show a home, so the donor learns that proof exists but cannot open it.
    expect(seen.allocations[0]!.hasDeliveryProof).toBe(true);
    expect(seen.proofs.every((p) => p.kind === 'pickup_proof')).toBe(true);
    const staff = (await detail(x.ngo.agent, x.donation.id)) as DonationDetailDTO;
    const proof = staff.proofs.find((p) => p.kind === 'delivery_proof')!;
    await x.ngo.agent.get(proof.url).expect(200);
    await x.home.agent.get(proof.url).expect(200);
    await x.donor.agent.get(proof.url).expect(404);
    await request(app).get(proof.url).expect(401);
    // Confirming adds an event written by the household. It must not name them either.
    await x.home.agent.post(`/api/delivery/${x.assignment.id}/confirm`).send({ allGood: true }).expect(204);
    const done = JSON.stringify(await detail(x.donor.agent, x.donation.id));
    expect(done).toContain('receipt.confirmed');
    for (const secret of [...SECRETS, x.home.me.name, x.wish.id, x.home.me.id]) expect(done).not.toContain(secret);
  });

  it('shows NGOs only area-level facts until they take a request', async () => {
    const [ngo, other, home] = [await verifiedNgo(), await verifiedNgo(), await join('beneficiary')];
    const wish = (await home.agent.post('/api/requests').send(requestBody()).expect(201)).body as { id: string };
    const list = (await ngo.agent.get('/api/requests?scope=open').expect(200)).body.items as RequestDTO[];
    const row = list.find((r) => r.id === wish.id)!;
    expect(row.private).toBeNull();
    const page = (await ngo.agent.get(`/api/requests/${wish.id}`).expect(200)).text;
    for (const secret of [...SECRETS, home.me.name, home.me.id]) {
      expect(JSON.stringify(row)).not.toContain(secret);
      expect(page).not.toContain(secret);
    }
    await ngo.agent.patch(`/api/requests/${wish.id}/status`).send({ status: 'in_review' }).expect(200);
    expect(((await ngo.agent.get(`/api/requests/${wish.id}`)).body as RequestDTO).private?.address).toBe('House 7, Secret Street');
    await other.agent.get(`/api/requests/${wish.id}`).expect(404);
    await other.agent.patch(`/api/requests/${wish.id}/status`).send({ status: 'in_review' }).expect(404);
  });

  it('opens addresses to the volunteer only while the delivery is active', async () => {
    const x = await assignedDelivery();
    const hidden = (t: AssignmentDTO) => [t.pickup.address, t.dropoff.address, t.dropoff.name, t.dropoff.phone, t.pickup.contactPhone].every((v) => v === null);
    expect(hidden(await task(x.volunteer.agent, x.assignment.id))).toBe(true);
    await move(x.volunteer.agent, x.assignment.id, 'accepted');
    const open = await task(x.volunteer.agent, x.assignment.id);
    expect(open.dropoff.address).toBe('House 7, Secret Street');
    expect(open.pickup.address).toBe('House 14, Block 5');
    await move(x.volunteer.agent, x.assignment.id, 'en_route_pickup', 'picked_up', 'en_route_delivery', 'delivered');
    expect(hidden(await task(x.volunteer.agent, x.assignment.id))).toBe(true);
    const stranger = await verifiedNgo();
    await stranger.agent.get(`/api/assignments/${x.assignment.id}`).expect(404);
    await x.donor.agent.get(`/api/assignments/${x.assignment.id}`).expect(404);
  });

  it("hides a donor's exact address until an NGO accepts", async () => {
    const [donor, ngo, other] = [await join('donor'), await verifiedNgo(), await verifiedNgo()];
    const { id } = (await donor.agent.post('/api/donations').send(donationBody()).expect(201)).body as { id: string };
    const before = await detail(ngo.agent, id);
    expect(before.pickup.address).toBeNull();
    expect(before.donor.phone).toBeNull();
    await ngo.agent.post(`/api/donations/${id}/accept`).expect(200);
    expect((await detail(ngo.agent, id)).pickup.address).toBe('House 14, Block 5');
    await other.agent.get(`/api/donations/${id}`).expect(404);
  });

  it('keeps questions between one NGO and the donor', async () => {
    const [donor, ngo, other] = [await join('donor'), await verifiedNgo(), await verifiedNgo()];
    const { id } = (await donor.agent.post('/api/donations').send(donationBody()).expect(201)).body as { id: string };
    await ngo.agent.post(`/api/donations/${id}/questions`).send({ question: 'Does it contain nuts?' }).expect(201);
    const [question] = (await detail(donor.agent, id)).infoRequests;
    await donor.agent.post(`/api/donations/${id}/questions/${question!.id}/answer`).send({ answer: 'No nuts' }).expect(204);
    expect((await detail(ngo.agent, id)).infoRequests[0]!.answer).toBe('No nuts');
    const seen = await detail(other.agent, id);
    expect(seen.infoRequests).toHaveLength(0);
    expect(JSON.stringify(seen.timeline)).not.toContain('nuts');
  });

  it('gives admins contact details one request at a time, and records every time', async () => {
    const x = await assignedDelivery();
    const admin = await adminAgent();
    for (const path of ['/api/requests?pageSize=100', `/api/requests/${x.wish.id}`, `/api/donations/${x.donation.id}`, '/api/assignments?pageSize=100', `/api/assignments/${x.assignment.id}`]) {
      const { text } = await admin.get(path).expect(200);
      for (const secret of [...SECRETS, x.home.me.name]) expect(text).not.toContain(secret);
    }
    // Account management shows who the person is, but not where they live.
    expect((await admin.get(`/api/admin/users/${x.home.me.id}`).expect(200)).text).not.toContain('Secret Street');

    await x.ngo.agent.post(`/api/admin/requests/${x.wish.id}/contact`).expect(403);
    const opened = await admin.post(`/api/admin/requests/${x.wish.id}/contact`).expect(200);
    expect(opened.body).toMatchObject({ name: x.home.me.name, address: 'House 7, Secret Street' });
    const log = (await admin.get('/api/admin/audit-logs?action=request.contact_opened').expect(200)).body as { items: { entity: { id: string } }[] };
    expect(log.items.map((l) => l.entity.id)).toEqual([x.wish.id]);
  });

  it('leaves households out of exports', async () => {
    const x = await assignedDelivery();
    const admin = await adminAgent();
    for (const kind of ['donations', 'requests', 'deliveries']) {
      const { text } = await admin.get(`/api/admin/reports/export/${kind}`).expect(200);
      expect(text).toContain('Code');
      for (const secret of [...SECRETS, x.home.me.name]) expect(text).not.toContain(secret);
    }
  });
});

describe('live location', () => {
  it('needs consent and an active trip, and stops when the delivery ends', async () => {
    const x = await assignedDelivery();
    const send = () => x.volunteer.agent.post(`/api/delivery/${x.assignment.id}/location`).send(point());
    expect((await send()).status).toBe(409); // not accepted yet
    await move(x.volunteer.agent, x.assignment.id, 'accepted');
    expect((await x.volunteer.agent.post(`/api/delivery/${x.assignment.id}/location-consent`).send({ consent: true })).status).toBe(409); // not travelling
    await move(x.volunteer.agent, x.assignment.id, 'en_route_pickup');
    expect((await send()).status).toBe(403); // no consent
    expect((await task(x.ngo.agent, x.assignment.id)).lastLocation).toBeNull(); // and nothing invented

    await x.volunteer.agent.post(`/api/delivery/${x.assignment.id}/location-consent`).send({ consent: true }).expect(200);
    await send().then((r) => expect(r.status).toBe(201));
    expect((await send()).status).toBe(202); // too soon after the last one, ignored
    expect((await task(x.ngo.agent, x.assignment.id)).lastLocation).toMatchObject({ lat: 24.92, lng: 67.09 });
    expect((await x.ngo.agent.get(`/api/delivery/${x.assignment.id}/path`).expect(200)).body).toHaveLength(1);
    await x.donor.agent.get(`/api/delivery/${x.assignment.id}/path`).expect(403);
    expect(JSON.stringify(await detail(x.donor.agent, x.donation.id))).not.toContain('24.92,');

    // Turning it off removes the last position straight away.
    await x.volunteer.agent.post(`/api/delivery/${x.assignment.id}/location-consent`).send({ consent: false }).expect(200);
    expect((await task(x.ngo.agent, x.assignment.id)).lastLocation).toBeNull();
    await x.volunteer.agent.post(`/api/delivery/${x.assignment.id}/location-consent`).send({ consent: true }).expect(200);
    await send();
    await move(x.volunteer.agent, x.assignment.id, 'picked_up', 'en_route_delivery', 'delivered');
    expect((await send()).status).toBe(409);
    expect((await VolunteerAssignment.findById(x.assignment.id))!.lastLocation).toBeNull();
    const stored = await DeliveryTracking.findOne({ assignment: x.assignment.id });
    expect(stored!.expireAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('refuses old or impossible positions', async () => {
    const x = await assignedDelivery();
    await move(x.volunteer.agent, x.assignment.id, 'accepted', 'en_route_pickup');
    await x.volunteer.agent.post(`/api/delivery/${x.assignment.id}/location-consent`).send({ consent: true }).expect(200);
    const post = (extra: object) => x.volunteer.agent.post(`/api/delivery/${x.assignment.id}/location`).send({ ...point(), ...extra });
    expect((await post({ recordedAt: new Date(Date.now() - 3_600_000).toISOString() })).status).toBe(400);
    expect((await post({ lat: 124 })).status).toBe(400);
  });
});

describe('live updates', () => {
  const cookieFor = async (email: string) => {
    const res = await request(app).post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
    return (res.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
  };
  const connect = (cookie?: string) =>
    new Promise<Socket>((resolve, reject) => {
      const socket = io(url, { transports: ['websocket'], reconnection: false, ...(cookie ? { extraHeaders: { cookie } } : {}) });
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', (e) => {
        socket.close();
        reject(e);
      });
    });
  const next = (s: Socket, event: string) => new Promise<Record<string, unknown>>((r) => s.once(event, r));

  it('refuses connections without a session', async () => {
    await expect(connect()).rejects.toThrow(/unauthorized/);
  });

  it('tells the right people, and only them', async () => {
    const x = await assignedDelivery();
    const outsider = await verifiedNgo();
    const [donorSocket, ngoSocket, otherSocket] = [await connect(await cookieFor(x.donor.email)), await connect(await cookieFor(x.ngo.email)), await connect(await cookieFor(outsider.email))];
    const leaked: string[] = [];
    otherSocket.onAny((event: string) => leaked.push(event));
    const donorEvents: string[] = [];
    donorSocket.onAny((event: string) => donorEvents.push(event));

    const notified = next(donorSocket, 'notification:new');
    await move(x.volunteer.agent, x.assignment.id, 'accepted', 'en_route_pickup');
    expect(await notified).toMatchObject({ type: 'donation.pickup_started' });

    await x.volunteer.agent.post(`/api/delivery/${x.assignment.id}/location-consent`).send({ consent: true }).expect(200);
    const moved = next(ngoSocket, 'tracking:location');
    await x.volunteer.agent.post(`/api/delivery/${x.assignment.id}/location`).send(point()).expect(201);
    expect(await moved).toMatchObject({ assignmentId: x.assignment.id, point: { lat: 24.92 } });
    await new Promise((r) => setTimeout(r, 100));
    expect(donorEvents).not.toContain('tracking:location');
    expect(leaked).toEqual([]);
    for (const s of [donorSocket, ngoSocket, otherSocket]) s.close();
  });
});

it('blocks a photo from an unrelated volunteer', async () => {
  const x = await assignedDelivery();
  const stranger = await join('volunteer');
  const [image] = (await x.donor.agent.post('/api/media/images').attach('photos', await photo(), 'a.jpg').expect(201)).body as { url: string }[];
  await stranger.agent.get(image!.url).expect(404);
  expect(area('gulshan-e-iqbal') && category('bakery')).toBeTruthy();
});
