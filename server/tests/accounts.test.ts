import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NgoDTO, VolunteerDTO } from '@milbaant/shared';
import { AuditLog, NgoProfile, Notification, User } from '../src/models';
import { PASSWORD, adminAgent, app, area, join, photo, start, stop, verifiedNgo } from './helpers';

beforeAll(start);
afterAll(stop);

describe('accounts', () => {
  it('registers, signs out and signs in', async () => {
    const { agent, email } = await join('donor');
    expect((await agent.get('/api/auth/me')).body.role).toBe('donor');
    await agent.post('/api/auth/logout').expect(204);
    expect((await agent.get('/api/auth/me')).body).toBeNull();
    await agent.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
    await agent.post('/api/auth/login').send({ email, password: 'wrong-password1' }).expect(401);
  });

  it('never creates an admin from the public form', async () => {
    const res = await request(app).post('/api/auth/register').send({ role: 'admin', name: 'Eve Eve', email: 'eve@test.example', phone: '0300 1234567', password: PASSWORD });
    expect(res.status).toBe(400);
    expect(await User.exists({ email: 'eve@test.example' })).toBeNull();
  });

  it('ignores extra fields such as status or isDemo', async () => {
    const { me } = await join('donor', { status: 'suspended', isDemo: true, tokenVersion: 9 });
    expect(me).toMatchObject({ status: 'active', isDemo: false });
  });

  it('explains weak passwords and duplicate emails', async () => {
    const { email } = await join('donor');
    const base = { role: 'donor', donorType: 'individual', name: 'Some One', phone: '0300 1234567' };
    const weak = await request(app).post('/api/auth/register').send({ ...base, email: 'new@test.example', password: 'short' });
    expect(weak.body.error.fields.password).toMatch(/8 characters/);
    const twice = await request(app).post('/api/auth/register').send({ ...base, email: email.toUpperCase(), password: PASSWORD });
    expect(twice.status).toBe(409);
    expect(twice.body.error.fields.email).toBeTruthy();
  });

  it('never sends password hashes', async () => {
    const { agent } = await join('donor');
    expect(JSON.stringify((await agent.get('/api/auth/me')).body)).not.toMatch(/hash|\$2/i);
  });

  it('ends other sessions when the password changes', async () => {
    const { agent, email } = await join('donor');
    const other = request.agent(app);
    await other.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
    await agent.post('/api/auth/change-password').send({ currentPassword: PASSWORD, newPassword: 'Different99' }).expect(204);
    expect((await agent.get('/api/auth/me')).body.email).toBe(email);
    expect((await other.get('/api/auth/me')).body).toBeNull();
  });

  it('refuses requests sent from another website', async () => {
    const { agent } = await join('donor');
    await agent.patch('/api/auth/me').set('Origin', 'https://evil.example').send({ name: 'Changed Name' }).expect(403);
    await agent.patch('/api/auth/me').set('Origin', 'http://localhost:5173').send({ name: 'Changed Name' }).expect(200);
  });
});

describe('roles and verification', () => {
  it('keeps each role inside its own area', async () => {
    const [donor, home] = [await join('donor'), await join('beneficiary')];
    await donor.agent.get('/api/admin/overview').expect(403);
    await donor.agent.get('/api/requests').expect(403);
    await home.agent.get('/api/donations').expect(403);
    await home.agent.post('/api/donations').send({}).expect(403);
    await request(app).get('/api/donations').expect(401);
  });

  it('lets an NGO work only after an admin verifies it', async () => {
    const [admin, ngo] = [await adminAgent(), await join('ngo')];
    const id = ngo.me.ngo!.id;
    const donor = await join('donor');
    const { donationBody } = await import('./helpers');
    const donation = (await donor.agent.post('/api/donations').send(donationBody()).expect(201)).body as { id: string };
    expect((await ngo.agent.get('/api/donations?scope=available').expect(200)).body.items).toHaveLength(0);
    await ngo.agent.post(`/api/donations/${donation.id}/accept`).expect(403);
    await ngo.agent.patch(`/api/ngos/${id}/verify`).send({ decision: 'verified' }).expect(403);

    await admin.patch(`/api/ngos/${id}/verify`).send({ decision: 'rejected' }).expect(400); // a reason is required
    const verified = (await admin.patch(`/api/ngos/${id}/verify`).send({ decision: 'verified' }).expect(200)).body as NgoDTO;
    expect(verified.verificationStatus).toBe('verified');
    await ngo.agent.post(`/api/donations/${donation.id}/accept`).expect(200);
    expect(await AuditLog.exists({ action: 'ngo.verified', entityId: id })).toBeTruthy();
    expect(await Notification.exists({ user: ngo.me.id, type: 'ngo.verified' })).toBeTruthy();
  });

  it('sends a verified NGO back for checking when its legal details change', async () => {
    const ngo = await verifiedNgo();
    await ngo.agent.patch('/api/auth/me/profile').send({ description: 'New text' }).expect(200);
    expect((await NgoProfile.findById(ngo.id))!.verificationStatus).toBe('verified');
    await ngo.agent.patch('/api/auth/me/profile').send({ registrationNumber: 'REG-CHANGED' }).expect(200);
    expect((await NgoProfile.findById(ngo.id))!.verificationStatus).toBe('pending');
  });

  it('lets an NGO verify only volunteers who joined it', async () => {
    const [mine, other] = [await verifiedNgo(), await verifiedNgo()];
    const volunteer = await join('volunteer', { ngo: mine.id });
    const id = volunteer.me.volunteer!.id;
    await volunteer.agent.patch('/api/auth/me/availability').send({ availability: 'available' }).expect(403);
    expect([403, 404]).toContain((await other.agent.patch(`/api/volunteers/${id}/verify`).send({ decision: 'verified' })).status);
    const res = await mine.agent.patch(`/api/volunteers/${id}/verify`).send({ decision: 'verified' }).expect(200);
    expect((res.body as VolunteerDTO).verificationStatus).toBe('verified');
    await volunteer.agent.patch('/api/auth/me/availability').send({ availability: 'available' }).expect(200);
  });

  it('keeps verification documents private', async () => {
    const [ngo, stranger, admin] = [await join('ngo'), await verifiedNgo(), await adminAgent()];
    const saved = (await ngo.agent.post('/api/media/documents').field('type', 'registration_certificate').attach('file', Buffer.from('%PDF-1.4 test'), 'paper.pdf').expect(201)).body as { url: string };
    await ngo.agent.get(saved.url).expect(200);
    await admin.get(saved.url).expect(200);
    await stranger.agent.get(saved.url).expect(404);
    await request(app).get(saved.url).expect(401);
    await ngo.agent.post('/api/media/documents').field('type', 'other').attach('file', Buffer.from('not a pdf'), { filename: 'x.pdf', contentType: 'application/pdf' }).expect(400);
  });

  it('suspends an account at once', async () => {
    const [admin, donor] = [await adminAgent(), await join('donor')];
    await admin.patch(`/api/admin/users/${donor.me.id}/status`).send({ status: 'suspended', reason: 'Test' }).expect(200);
    expect((await donor.agent.get('/api/auth/me')).body).toBeNull();
    const again = await request(app).post('/api/auth/login').send({ email: donor.email, password: PASSWORD });
    expect(again.status).toBe(403);
  });

  it('protects the last admin and resets passwords with a one-time link', async () => {
    await User.deleteMany({ role: 'admin' });
    const admin = await adminAgent();
    const self = (await admin.get('/api/auth/me')).body as { id: string };
    await admin.patch(`/api/admin/users/${self.id}/role`).send({ role: 'donor' }).expect(409);
    const donor = await join('donor');
    const { url } = (await admin.post(`/api/admin/users/${donor.me.id}/reset-link`).expect(201)).body as { url: string };
    const token = url.split('/').pop()!;
    await request(app).post(`/api/auth/reset/${token}`).send({ password: 'Brandnew77' }).expect(204);
    await request(app).post(`/api/auth/reset/${token}`).send({ password: 'Brandnew78' }).expect(410);
    await request(app).post('/api/auth/login').send({ email: donor.email, password: 'Brandnew77' }).expect(200);
  });

  it('invites a colleague to the NGO team', async () => {
    const ngo = await verifiedNgo();
    const { url } = (await ngo.agent.post('/api/team/invites').send({ email: 'colleague@test.example', title: 'Driver lead' }).expect(201)).body as { url: string };
    const token = url.split('/').pop()!;
    expect((await request(app).get(`/api/auth/invites/${token}`)).body.email).toBe('colleague@test.example');
    const colleague = request.agent(app);
    await colleague.post(`/api/auth/invites/${token}`).send({ name: 'New Colleague', phone: '0300 1234567', password: PASSWORD }).expect(201);
    const team = (await ngo.agent.get('/api/team').expect(200)).body as { members: { id: string; email: string }[] };
    expect(team.members.map((m) => m.email)).toContain('colleague@test.example');
    // A coordinator can work, but cannot manage the team.
    await colleague.get('/api/donations?scope=available').expect(200);
    await colleague.post('/api/team/invites').send({ email: 'x@test.example' }).expect(403);
    const member = team.members.find((m) => m.email === 'colleague@test.example')!;
    await ngo.agent.delete(`/api/team/members/${member.id}`).expect(204);
    expect((await colleague.get('/api/auth/me')).body).toBeNull();
  });
});

describe('uploads', () => {
  it('accepts real pictures and refuses disguised files', async () => {
    const donor = await join('donor');
    const ok = await donor.agent.post('/api/media/images').attach('photos', await photo(), 'a.jpg').attach('photos', await photo(), 'b.jpg').expect(201);
    expect(ok.body).toHaveLength(2);
    await donor.agent.post('/api/media/images').attach('photos', Buffer.from('<script>alert(1)</script>'), { filename: 'a.png', contentType: 'image/png' }).expect(400);
    await donor.agent.post('/api/media/images').attach('photos', Buffer.from('x'), { filename: 'a.svg', contentType: 'image/svg+xml' }).expect(400);
    const stranger = await join('donor');
    await stranger.agent.get(ok.body[0].url).expect(404);
    await donor.agent.delete(`/api/media/images/${ok.body[0].id}`).expect(204);
  });
  it('removes hidden location data from photos', async () => {
    const sharp = (await import('sharp')).default;
    const donor = await join('donor');
    const withGps = await sharp(await photo()).withExif({ IFD0: { Copyright: 'secret-owner' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '24/1 55/1 0/1' } }).jpeg().toBuffer();
    expect((await sharp(withGps).metadata()).exif).toBeTruthy();
    const [saved] = (await donor.agent.post('/api/media/images').attach('photos', withGps, 'gps.jpg').expect(201)).body as { url: string }[];
    const file = await donor.agent.get(saved!.url).buffer(true).parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
    expect((await sharp(file.body as Buffer).metadata()).exif).toBeUndefined();
  });
});

it('has working areas in the test data', () => expect(area('gulshan-e-iqbal')).toBeTruthy());
