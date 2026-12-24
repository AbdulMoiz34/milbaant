import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AdminOverview, DonorOverview, PublicImpact } from '@milbaant/shared';
import { expireOverdueDonations, sendPickupReminders } from '../src/jobs/scheduler';
import { ActivityEvent, Allocation, Donation, DonationImage, Notification, VolunteerAssignment, VolunteerProfile } from '../src/models';
import {
  adminAgent,
  app,
  area,
  assignedDelivery,
  category,
  detail,
  donationBody,
  inHours,
  join,
  move,
  photo,
  readyVolunteer,
  requestBody,
  requestDetail,
  start,
  stop,
  task,
  verifiedNgo,
} from './helpers';
import request from 'supertest';

beforeAll(start);
afterAll(stop);

describe('the complete journey from the brief', () => {
  it('goes from a donor to a household with proof at every step', async () => {
    const admin = await adminAgent();
    const before = (await admin.get('/api/admin/overview').expect(200)).body as AdminOverview;
    const donor = await join('donor');
    const ngo = await verifiedNgo();
    const volunteer = await readyVolunteer(ngo.id);
    const home = await join('beneficiary');

    // 1-3. The donor speaks, checks the draft, adds a photo and confirms.
    const spoken = 'I have 15 food boxes available. Rice, chicken and vegetables. They are freshly prepared. Pickup from Gulshan-e-Iqbal Karachi before 11:59 PM.';
    const draft = (await donor.agent.post('/api/ai/voice-to-donation').send({ transcript: spoken }).expect(200)).body;
    expect(draft.draft.quantity.value).toEqual({ amount: 15, unit: 'boxes' });
    expect(draft.missing).toEqual(expect.arrayContaining(['preparedAt', 'safeUntil']));
    const [image] = (await donor.agent.post('/api/media/images').attach('photos', await photo(), 'food.jpg').expect(201)).body as { id: string; url: string }[];
    const unconfirmed = donationBody({ imageIds: [image!.id], source: 'voice', transcript: spoken, confirmed: false });
    await donor.agent.post('/api/donations').send(unconfirmed).expect(400);
    const donation = (await donor.agent.post('/api/donations').send({ ...unconfirmed, confirmed: true }).expect(201)).body as { id: string; images: unknown[]; status: string };
    expect(donation).toMatchObject({ status: 'submitted' });
    expect(donation.images).toHaveLength(1);

    // 4-5. The NGO finds it, opens it and accepts it.
    const available = (await ngo.agent.get('/api/donations?scope=available&stage=new').expect(200)).body.items as { id: string }[];
    expect(available.map((d) => d.id)).toContain(donation.id);
    expect((await detail(ngo.agent, donation.id)).stage).toBe('review');
    await ngo.agent.post(`/api/donations/${donation.id}/accept`).expect(200);

    // 6. A household asks, the NGO approves and matches.
    const wish = (await home.agent.post('/api/requests').send(requestBody()).expect(201)).body as { id: string };
    await ngo.agent.patch(`/api/requests/${wish.id}/status`).send({ status: 'approved' }).expect(409); // review comes first
    await ngo.agent.patch(`/api/requests/${wish.id}/status`).send({ status: 'in_review' }).expect(200);
    await ngo.agent.patch(`/api/requests/${wish.id}/status`).send({ status: 'approved' }).expect(200);
    const matches = (await ngo.agent.post('/api/ai/matching-suggestions').send({ kind: 'requests', donationId: donation.id }).expect(200)).body;
    expect(matches.suggestions[0].id).toBe(wish.id);
    expect((await requestDetail(home.agent, wish.id)).status).toBe('approved'); // suggestions change nothing
    const { id: allocationId } = (await ngo.agent.post('/api/allocations').send({ donationId: donation.id, requestId: wish.id, amount: 15 }).expect(201)).body as { id: string };

    // 7. A volunteer is chosen.
    const { id: taskId } = (await ngo.agent.post('/api/assignments').send({ allocationId, volunteerId: volunteer.id }).expect(201)).body as { id: string };
    expect((await detail(donor.agent, donation.id)).status).toBe('assigned');

    // 8-11. Pickup and delivery, one step at a time, with photos.
    await volunteer.agent.patch(`/api/assignments/${taskId}/status`).send({ status: 'delivered' }).expect(409);
    await move(volunteer.agent, taskId, 'accepted', 'en_route_pickup');
    await volunteer.agent.patch(`/api/assignments/${taskId}/status`).send({ status: 'picked_up' }).expect(400); // no photo yet
    await move(volunteer.agent, taskId, 'picked_up');
    expect((await detail(donor.agent, donation.id)).status).toBe('picked_up');
    await move(volunteer.agent, taskId, 'en_route_delivery');
    expect((await requestDetail(home.agent, wish.id)).status).toBe('out_for_delivery');
    await volunteer.agent.patch(`/api/assignments/${taskId}/status`).send({ status: 'delivered' }).expect(400);
    await move(volunteer.agent, taskId, 'delivered');
    expect((await detail(donor.agent, donation.id)).status).toBe('delivered');

    // 12. The household confirms.
    await home.agent.post(`/api/delivery/${taskId}/confirm`).send({ allGood: true }).expect(204);
    await home.agent.post(`/api/delivery/${taskId}/confirm`).send({ allGood: true }).expect(409);
    expect((await requestDetail(home.agent, wish.id)).status).toBe('received');

    // 13. The donor sees a completed donation with the whole story.
    const final = await detail(donor.agent, donation.id);
    expect(final.status).toBe('completed');
    expect(final.timeline.map((e) => e.type)).toEqual([
      'donation.created',
      'donation.accepted',
      'allocation.created',
      'assignment.assigned',
      'assignment.accepted',
      'assignment.en_route_pickup',
      'assignment.picked_up',
      'assignment.en_route_delivery',
      'assignment.delivered',
      'receipt.confirmed',
      'donation.completed',
    ]);
    expect(final.timeline.every((e) => !Number.isNaN(Date.parse(e.at)))).toBe(true);
    const types = (await Notification.find({ user: donor.me.id }).sort({ createdAt: 1, _id: 1 })).map((n) => n.type);
    expect(types).toEqual(expect.arrayContaining(['donation.submitted', 'donation.accepted', 'donation.assigned', 'donation.picked_up', 'donation.delivered', 'donation.completed']));

    // 14. Statistics follow from the records.
    const after = (await admin.get('/api/admin/overview').expect(200)).body as AdminOverview;
    expect(after.totals.completedDeliveries).toBe(before.totals.completedDeliveries + 1);
    expect(after.totals.donations).toBe(before.totals.donations + 1);
    expect(((await donor.agent.get('/api/dashboard/donor')).body as DonorOverview).counts).toMatchObject({ completed: 1, householdsHelped: 1 });
    expect(((await request(app).get('/api/public/impact')).body as PublicImpact).completedDeliveries).toBe(after.totals.completedDeliveries);
    const profile = await VolunteerProfile.findById(volunteer.id);
    expect(profile).toMatchObject({ activeTasks: 0, completedTasks: 1 });

    // Ratings only from people who took part, and only once.
    await donor.agent.post('/api/reviews').send({ allocationId, target: 'ngo', rating: 5 }).expect(201);
    await donor.agent.post('/api/reviews').send({ allocationId, target: 'ngo', rating: 1 }).expect(409);
    await (await join('donor')).agent.post('/api/reviews').send({ allocationId, target: 'ngo', rating: 1 }).expect(403);
  });

  it('splits one donation between two households and tracks each delivery', async () => {
    const x = await assignedDelivery({ amount: 6 });
    const second = await join('beneficiary');
    const wish2 = (await second.agent.post('/api/requests').send(requestBody()).expect(201)).body as { id: string };
    await x.ngo.agent.patch(`/api/requests/${wish2.id}/status`).send({ status: 'in_review' }).expect(200);
    await x.ngo.agent.patch(`/api/requests/${wish2.id}/status`).send({ status: 'approved' }).expect(200);
    const tooMuch = await x.ngo.agent.post('/api/allocations').send({ donationId: x.donation.id, requestId: wish2.id, amount: 10 });
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.body.error.message).toBe('Only 9 boxes are left');
    const { id: allocation2 } = (await x.ngo.agent.post('/api/allocations').send({ donationId: x.donation.id, requestId: wish2.id, amount: 9 }).expect(201)).body as { id: string };

    await move(x.volunteer.agent, x.assignment.id, 'accepted', 'en_route_pickup', 'picked_up', 'en_route_delivery', 'delivered');
    await x.home.agent.post(`/api/delivery/${x.assignment.id}/confirm`).send({}).expect(204);
    // One home is done, the other still waits, so the donation is not shown as delivered.
    expect((await detail(x.donor.agent, x.donation.id)).status).toBe('allocated');

    const helper = await readyVolunteer();
    const { id: task2 } = (await x.ngo.agent.post('/api/assignments').send({ allocationId: allocation2, volunteerId: helper.id }).expect(201)).body as { id: string };
    await move(helper.agent, task2, 'accepted', 'en_route_pickup', 'picked_up', 'en_route_delivery', 'delivered');
    await second.agent.post(`/api/delivery/${task2}/confirm`).send({}).expect(204);
    const done = await detail(x.donor.agent, x.donation.id);
    expect(done.status).toBe('completed');
    expect(done.allocations).toHaveLength(2);
  });

  it('asks the NGO to check when the household reports a problem', async () => {
    const x = await assignedDelivery();
    await move(x.volunteer.agent, x.assignment.id, 'accepted', 'en_route_pickup', 'picked_up', 'en_route_delivery', 'delivered');
    await x.home.agent.post(`/api/delivery/${x.assignment.id}/confirm`).send({ allGood: false }).expect(400);
    await x.home.agent.post(`/api/delivery/${x.assignment.id}/confirm`).send({ allGood: false, issueType: 'missing_items', note: 'Two boxes were missing' }).expect(204);
    expect((await detail(x.donor.agent, x.donation.id)).status).toBe('delivered');
    expect((await x.home.agent.get('/api/complaints')).body.items[0]).toMatchObject({ type: 'missing_items', status: 'open' });
    await x.ngo.agent.post(`/api/delivery/${x.assignment.id}/confirm`).send({ note: 'Called the family, sorted out' }).expect(204);
    expect((await detail(x.donor.agent, x.donation.id)).status).toBe('completed');
  });

  it('waits for the NGO when the platform setting requires it', async () => {
    const admin = await adminAgent();
    const settings = (await admin.get('/api/admin/settings').expect(200)).body;
    await admin.put('/api/admin/settings').send({ ...settings, requireNgoVerification: true }).expect(200);
    const x = await assignedDelivery();
    await move(x.volunteer.agent, x.assignment.id, 'accepted', 'en_route_pickup', 'picked_up', 'en_route_delivery', 'delivered');
    await x.home.agent.post(`/api/delivery/${x.assignment.id}/confirm`).send({}).expect(204);
    expect((await detail(x.donor.agent, x.donation.id)).status).toBe('delivered');
    await x.ngo.agent.post(`/api/delivery/${x.assignment.id}/confirm`).send({}).expect(204);
    expect((await detail(x.donor.agent, x.donation.id)).status).toBe('completed');
    await admin.put('/api/admin/settings').send({ ...settings, requireNgoVerification: false }).expect(200);
  });
});

describe('when things go wrong', () => {
  it('reassigns after a volunteer declines', async () => {
    const x = await assignedDelivery();
    await x.volunteer.agent.patch(`/api/assignments/${x.assignment.id}/status`).send({ status: 'declined', note: 'Bike broke down' }).expect(200);
    expect((await detail(x.ngo.agent, x.donation.id)).allocations[0]!.status).toBe('allocated');
    expect((await VolunteerProfile.findById(x.volunteer.id))!.activeTasks).toBe(0);
    const helper = await readyVolunteer(x.ngo.id);
    await x.ngo.agent.post('/api/assignments').send({ allocationId: x.allocation.id, volunteerId: helper.id }).expect(201);
  });

  it('records a failed delivery and lets the NGO arrange it again', async () => {
    const x = await assignedDelivery();
    await move(x.volunteer.agent, x.assignment.id, 'accepted', 'en_route_pickup', 'picked_up', 'en_route_delivery');
    await x.volunteer.agent.patch(`/api/assignments/${x.assignment.id}/status`).send({ status: 'failed' }).expect(400);
    await x.volunteer.agent.patch(`/api/assignments/${x.assignment.id}/status`).send({ status: 'failed', failureReason: 'recipient_unavailable' }).expect(200);
    const seen = await detail(x.donor.agent, x.donation.id);
    expect(seen.issue?.message).toMatch(/Nobody was there/);
    const again = await x.ngo.agent.post('/api/assignments').send({ allocationId: x.allocation.id, volunteerId: x.volunteer.id }).expect(201);
    await move(x.volunteer.agent, again.body.id, 'accepted', 'en_route_pickup', 'picked_up', 'en_route_delivery', 'delivered');
    await x.ngo.agent.post(`/api/delivery/${again.body.id}/confirm`).send({}).expect(204); // the NGO verifies when nobody confirms
    expect((await detail(x.donor.agent, x.donation.id)).status).toBe('completed');
  });

  it('frees the household and the volunteer when a donor cancels', async () => {
    const x = await assignedDelivery();
    await x.donor.agent.post(`/api/donations/${x.donation.id}/cancel`).send({ reason: 'Already given to neighbours' }).expect(204);
    expect((await requestDetail(x.home.agent, x.wish.id)).status).toBe('approved');
    expect((await task(x.volunteer.agent, x.assignment.id)).status).toBe('cancelled');
    expect((await VolunteerProfile.findById(x.volunteer.id))!.activeTasks).toBe(0);
    await x.donor.agent.post(`/api/donations/${x.donation.id}/cancel`).send({ reason: 'Again' }).expect(409);
  });

  it('does not allow cancelling once the food is on the road', async () => {
    const x = await assignedDelivery();
    await move(x.volunteer.agent, x.assignment.id, 'accepted', 'en_route_pickup', 'picked_up');
    await x.donor.agent.post(`/api/donations/${x.donation.id}/cancel`).send({ reason: 'Too late' }).expect(409);
    await x.ngo.agent.post(`/api/allocations/${x.allocation.id}/release`).send({ reason: 'Too late' }).expect(409);
    await x.ngo.agent.patch(`/api/assignments/${x.assignment.id}/status`).send({ status: 'cancelled' }).expect(409);
  });

  it('expires food whose safe time has passed and stops the volunteer', async () => {
    const x = await assignedDelivery();
    await Donation.updateOne({ _id: x.donation.id }, { $set: { safeUntil: new Date(Date.now() - 60_000) } });
    const refused = await x.volunteer.agent.patch(`/api/assignments/${x.assignment.id}/status`).send({ status: 'accepted' });
    expect(refused.status).toBe(409);
    expect(refused.body.error.message).toMatch(/safe-until/);
    expect(await expireOverdueDonations()).toBeGreaterThanOrEqual(1);
    expect((await detail(x.donor.agent, x.donation.id)).status).toBe('expired');
    expect((await requestDetail(x.home.agent, x.wish.id)).status).toBe('approved');
    expect((await task(x.volunteer.agent, x.assignment.id)).status).toBe('cancelled');
  });

  it('reminds the volunteer once before the pickup deadline', async () => {
    const x = await assignedDelivery();
    await Donation.updateOne({ _id: x.donation.id }, { $set: { 'pickup.windowEnd': new Date(Date.now() + 20 * 60_000) } });
    expect(await sendPickupReminders()).toBe(1);
    expect(await sendPickupReminders()).toBe(0);
    expect(await Notification.countDocuments({ user: x.volunteer.me.id, type: 'assignment.reminder' })).toBe(1);
  });

  it('lets an admin cancel a request only with a reason the household can read', async () => {
    const [admin, ngo, home] = [await adminAgent(), await verifiedNgo(), await join('beneficiary')];
    const { id } = (await home.agent.post('/api/requests').send(requestBody()).expect(201)).body as { id: string };
    await ngo.agent.patch(`/api/requests/${id}/status`).send({ status: 'in_review' }).expect(200);
    await admin.patch(`/api/requests/${id}/status`).send({ status: 'approved' }).expect(403);
    await admin.patch(`/api/requests/${id}/status`).send({ status: 'cancelled' }).expect(400);
    await admin.patch(`/api/requests/${id}/status`).send({ status: 'cancelled', note: 'Sent twice by mistake' }).expect(200);
    const seen = (await home.agent.get(`/api/requests/${id}`).expect(200)).body as { status: string; decisionNote: string };
    expect(seen).toMatchObject({ status: 'cancelled', decisionNote: 'Sent twice by mistake' });
    for (const agent of [home.agent, ngo.agent]) {
      const { items } = (await agent.get('/api/notifications').expect(200)).body as { items: { type: string; body: string }[] };
      expect(items.find((n) => n.type === 'request.cancelled')?.body).toBe('Sent twice by mistake');
    }
  });

  it('gives a donation back to other NGOs', async () => {
    const [donor, ngo, other] = [await join('donor'), await verifiedNgo(), await verifiedNgo()];
    const donation = (await donor.agent.post('/api/donations').send(donationBody()).expect(201)).body as { id: string };
    await ngo.agent.post(`/api/donations/${donation.id}/accept`).expect(200);
    await ngo.agent.post(`/api/donations/${donation.id}/release`).send({ reason: 'No driver today' }).expect(204);
    await ngo.agent.get(`/api/donations?scope=available`).expect(200).expect((r) => expect(r.body.items.map((d: { id: string }) => d.id)).not.toContain(donation.id));
    await other.agent.post(`/api/donations/${donation.id}/accept`).expect(200);
  });
});

describe('validation', () => {
  it('requires food safety details and sensible times', async () => {
    const donor = await join('donor');
    const post = async (extra: Record<string, unknown>) => (await donor.agent.post('/api/donations').send(donationBody(extra))).body.error?.fields as Record<string, string>;
    expect(await post({ safeUntil: null })).toHaveProperty('safeUntil');
    expect(await post({ preparedAt: null })).toHaveProperty('preparedAt');
    expect(await post({ safeUntil: inHours(-2) })).toHaveProperty('safeUntil');
    expect(await post({ safeUntil: inHours(2) })).toHaveProperty(['pickup.windowEnd']);
    expect(await post({ condition: 'good_used' })).toHaveProperty('condition');
    expect(await post({ quantity: { amount: 2.5, unit: 'boxes' } })).toHaveProperty(['quantity.amount']);
    const pickup = { ...donationBody().pickup, area: '0'.repeat(24) };
    expect(await post({ pickup })).toHaveProperty(['pickup.area']);
  });
  it('does not need an expiry for blankets', async () => {
    const donor = await join('donor');
    await donor.agent.post('/api/donations').send(donationBody({ title: 'Blankets', category: category('clothing-bedding'), condition: 'new', quantity: { amount: 5, unit: 'pieces' }, preparedAt: null, safeUntil: null })).expect(201);
  });
  it("does not accept someone else's photos", async () => {
    const [a, b] = [await join('donor'), await join('donor')];
    const [image] = (await a.agent.post('/api/media/images').attach('photos', await photo(), 'a.jpg').expect(201)).body as { id: string }[];
    const before = await Donation.countDocuments();
    const events = await ActivityEvent.countDocuments();
    await b.agent.post('/api/donations').send(donationBody({ imageIds: [image!.id] })).expect(400);
    // The whole workflow was rolled back, not only the photo step.
    expect(await Donation.countDocuments()).toBe(before);
    expect(await ActivityEvent.countDocuments()).toBe(events);
    expect((await DonationImage.findById(image!.id))!.donation).toBeNull();
  });
  it('lets a donor edit only until an NGO accepts', async () => {
    const [donor, ngo] = [await join('donor'), await verifiedNgo()];
    const { id } = (await donor.agent.post('/api/donations').send(donationBody()).expect(201)).body as { id: string };
    expect((await donor.agent.patch(`/api/donations/${id}`).send({ title: 'Beef biryani' }).expect(200)).body.title).toBe('Beef biryani');
    await ngo.agent.post(`/api/donations/${id}/accept`).expect(200);
    await donor.agent.patch(`/api/donations/${id}`).send({ title: 'Changed' }).expect(409);
  });
});

describe('people acting at the same moment', () => {
  it('gives a donation to exactly one NGO', async () => {
    const donor = await join('donor');
    const ngos = [await verifiedNgo(), await verifiedNgo(), await verifiedNgo(), await verifiedNgo()];
    const { id } = (await donor.agent.post('/api/donations').send(donationBody()).expect(201)).body as { id: string };
    const results = await Promise.all(ngos.map((n) => n.agent.post(`/api/donations/${id}/accept`)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);
    expect(await ActivityEvent.countDocuments({ donation: id, type: 'donation.accepted' })).toBe(1);
  });

  it('never promises more boxes than there are', async () => {
    const [donor, ngo] = [await join('donor'), await verifiedNgo()];
    const { id } = (await donor.agent.post('/api/donations').send(donationBody()).expect(201)).body as { id: string };
    await ngo.agent.post(`/api/donations/${id}/accept`).expect(200);
    const wishes: string[] = [];
    for (let i = 0; i < 4; i++) {
      const home = await join('beneficiary');
      const w = (await home.agent.post('/api/requests').send(requestBody()).expect(201)).body as { id: string };
      await ngo.agent.patch(`/api/requests/${w.id}/status`).send({ status: 'in_review' }).expect(200);
      await ngo.agent.patch(`/api/requests/${w.id}/status`).send({ status: 'approved' }).expect(200);
      wishes.push(w.id);
    }
    const results = await Promise.all(wishes.map((requestId) => ngo.agent.post('/api/allocations').send({ donationId: id, requestId, amount: 6 })));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect((await Donation.findById(id))!.allocatedAmount).toBe(12);
    expect(await Allocation.countDocuments({ donation: id })).toBe(2);
  });

  it('never gives one delivery to two volunteers', async () => {
    const x = await assignedDelivery();
    await x.ngo.agent.patch(`/api/assignments/${x.assignment.id}/status`).send({ status: 'cancelled', note: 'Changed plan' }).expect(200);
    const helpers = [await readyVolunteer(x.ngo.id), await readyVolunteer(x.ngo.id), await readyVolunteer(x.ngo.id)];
    const results = await Promise.all(helpers.map((v) => x.ngo.agent.post('/api/assignments').send({ allocationId: x.allocation.id, volunteerId: v.id })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await VolunteerAssignment.countDocuments({ allocation: x.allocation.id, open: true })).toBe(1);
    const busy = await VolunteerProfile.countDocuments({ _id: { $in: helpers.map((h) => h.id) }, activeTasks: 1 });
    expect(busy).toBe(1);
  });

  it('refuses volunteers who are unverified, offline, busy or from another NGO', async () => {
    const x = await assignedDelivery();
    await x.ngo.agent.patch(`/api/assignments/${x.assignment.id}/status`).send({ status: 'cancelled' }).expect(200);
    const assign = (volunteerId: string) => x.ngo.agent.post('/api/assignments').send({ allocationId: x.allocation.id, volunteerId });
    const v = await readyVolunteer(x.ngo.id);
    await VolunteerProfile.updateOne({ _id: v.id }, { $set: { verificationStatus: 'pending' } });
    expect((await assign(v.id)).body.error.message).toMatch(/not verified/);
    await VolunteerProfile.updateOne({ _id: v.id }, { $set: { verificationStatus: 'verified', availability: 'offline' } });
    expect((await assign(v.id)).status).toBe(409);
    await VolunteerProfile.updateOne({ _id: v.id }, { $set: { availability: 'available', activeTasks: 3 } });
    expect((await assign(v.id)).body.error.message).toMatch(/already has 3/);
    const elsewhere = await readyVolunteer((await verifiedNgo()).id);
    expect((await assign(elsewhere.id)).status).toBe(403);
  });
});

it('uses the right areas', () => expect(area('liaquatabad')).toBeTruthy());
