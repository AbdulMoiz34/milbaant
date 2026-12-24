import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parseDonationText } from '@milbaant/shared';
import { mergeDraft } from '../src/ai/voice';
import { env } from '../src/config/env';
import { adminAgent, assignedDelivery, category, donationBody, join, requestBody, start, stop, verifiedNgo } from './helpers';

/** A stand-in for Gemini, so the real request and response handling is tested without a key. */
let stub: Server;
let reply: (body: { generationConfig: Record<string, unknown>; contents: { parts: { text: string }[] }[] }) => { status?: number; json?: unknown; text?: string };
const seen: { path: string; key: string | undefined; body: { generationConfig: Record<string, unknown>; contents: { parts: { text: string }[] }[] } }[] = [];

beforeAll(async () => {
  await start();
  stub = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = JSON.parse(raw);
      seen.push({ path: req.url!, key: req.headers['x-goog-api-key'] as string | undefined, body });
      const r = reply(body);
      res.writeHead(r.status ?? 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: r.text ?? JSON.stringify(r.json ?? {}) }] } }] }));
    });
  });
  await new Promise<void>((r) => stub.listen(0, r));
  env.GEMINI_BASE_URL = `http://127.0.0.1:${(stub.address() as AddressInfo).port}/v1beta`;
});
afterAll(async () => {
  stub.close();
  await stop();
});
afterEach(() => {
  env.aiEnabled = false;
  seen.length = 0;
});
const enable = () => {
  env.aiEnabled = true;
  env.GEMINI_API_KEY = 'test-key';
};
const nothing = { itemName: null, category: null, quantityAmount: null, quantityUnit: null, boxes: null, servings: null, condition: null, preparedAt: null, safeUntil: null, pickupAddress: null, area: null, pickupStart: null, pickupBy: null };

describe('voice with Gemini', () => {
  it('fills gaps with words that were really said', async () => {
    enable();
    reply = () => ({ json: { ...nothing, itemName: { value: 'Haleem with fresh lemon', evidence: 'haleem with lemon' }, pickupAddress: { value: 'Behind City School, Gulshan', evidence: 'behind city school gulshan' } } });
    const donor = await join('donor');
    const { body } = await donor.agent.post('/api/ai/voice-to-donation').send({ transcript: '10 boxes haleem with lemon, pickup behind city school gulshan before 11:59 pm' }).expect(200);
    expect(body.source).toBe('ai');
    expect(body.draft.itemName.value).toBe('Haleem with fresh lemon');
    expect(body.draft.pickupAddress.value).toBe('Behind City School, Gulshan');
    expect(seen[0]!.path).toBe(`/v1beta/models/${env.GEMINI_MODEL}:generateContent`);
    expect(seen[0]!.key).toBe('test-key');
  });

  it('throws away invented quantities, times and conditions', async () => {
    enable();
    reply = () => ({
      json: {
        ...nothing,
        quantityAmount: { value: 40, evidence: 'some biryani' },
        quantityUnit: { value: 'boxes', evidence: 'some biryani' },
        servings: { value: 80, evidence: 'feeds 80' },
        safeUntil: { value: '2099-01-01T22:00', evidence: 'fresh biryani' },
        preparedAt: { value: '2026-01-01T12:00', evidence: 'cooked at noon' },
        condition: { value: 'refrigerated', evidence: 'kept in the fridge' },
      },
    });
    const donor = await join('donor');
    const { body } = await donor.agent.post('/api/ai/voice-to-donation').send({ transcript: 'we have some biryani in clifton' }).expect(200);
    for (const key of ['quantity', 'servings', 'safeUntil', 'preparedAt', 'condition']) expect(body.draft[key].value, key).toBeNull();
    expect(body.missing).toEqual(expect.arrayContaining(['quantity', 'safeUntil', 'preparedAt', 'condition']));
  });

  it('keeps the spoken number when the AI disagrees', () => {
    const text = '15 boxes of rice from Saddar before 11 pm';
    const rules = parseDonationText(text, { now: new Date('2026-12-25T09:00:00Z') }).draft;
    const merged = mergeDraft(rules, { ...nothing, quantityAmount: { value: 50, evidence: '15 boxes' }, quantityUnit: { value: 'boxes', evidence: '15 boxes' } }, text, 'Asia/Karachi', { categories: new Set(), areas: new Set() });
    expect(merged.quantity.value).toEqual({ amount: 15, unit: 'boxes' });
  });

  it('retries with the older request format', async () => {
    enable();
    reply = (b) => ('responseFormat' in b.generationConfig ? { status: 400 } : { json: nothing });
    const donor = await join('donor');
    const { body } = await donor.agent.post('/api/ai/voice-to-donation').send({ transcript: '5 boxes of rice' }).expect(200);
    expect(body.source).toBe('ai');
    expect(seen).toHaveLength(2);
    expect(seen[1]!.body.generationConfig).toHaveProperty('responseMimeType', 'application/json');
  });

  it('falls back quietly when Gemini fails or answers nonsense', async () => {
    enable();
    const donor = await join('donor');
    for (const r of [{ status: 500 }, { text: 'not json' }, { json: { unexpected: true } }]) {
      reply = () => r;
      const { body } = await donor.agent.post('/api/ai/voice-to-donation').send({ transcript: '5 boxes of biryani' }).expect(200);
      expect(body.source).toBe('rules');
      expect(body.draft.quantity.value).toEqual({ amount: 5, unit: 'boxes' });
    }
  });
});

describe('descriptions, matching and insights', () => {
  it('describes a donation from its facts and rejects new numbers', async () => {
    const donor = await join('donor');
    const input = { title: 'Chicken biryani', quantity: { amount: 15, unit: 'boxes' }, condition: 'freshly_prepared' };
    const plain = await donor.agent.post('/api/ai/donation-description').send(input).expect(200);
    expect(plain.body).toEqual({ description: '15 boxes of chicken biryani. Freshly prepared.', source: 'rules' });
    enable();
    reply = () => ({ json: { description: 'Fifteen boxes of fresh chicken biryani that will feed 45 people.' } });
    expect((await donor.agent.post('/api/ai/donation-description').send(input)).body.source).toBe('rules');
    reply = () => ({ json: { description: '15 boxes of chicken biryani, freshly prepared and ready to collect.' } });
    expect((await donor.agent.post('/api/ai/donation-description').send(input)).body.source).toBe('ai');
  });

  it('never sends household details to the AI provider', async () => {
    const [donor, ngo] = [await join('donor'), await verifiedNgo()];
    const { id } = (await donor.agent.post('/api/donations').send(donationBody()).expect(201)).body as { id: string };
    await ngo.agent.post(`/api/donations/${id}/accept`).expect(200);
    const names: string[] = [];
    for (let i = 0; i < 2; i++) {
      const home = await join('beneficiary');
      names.push(home.me.name);
      const w = (await home.agent.post('/api/requests').send(requestBody()).expect(201)).body as { id: string };
      await ngo.agent.patch(`/api/requests/${w.id}/status`).send({ status: 'in_review' }).expect(200);
      await ngo.agent.patch(`/api/requests/${w.id}/status`).send({ status: 'approved' }).expect(200);
    }
    enable();
    reply = () => ({ json: { order: ['B', 'A'], summary: 'The first suggestion is close and needs food today.' } });
    const { body } = await ngo.agent.post('/api/ai/matching-suggestions').send({ kind: 'requests', donationId: id }).expect(200);
    expect(body.source).toBe('ai');
    expect(body.suggestions).toHaveLength(2);
    expect(body.suggestions[0]).not.toHaveProperty('facts');
    const sent = JSON.stringify(seen);
    for (const secret of [...names, 'Secret Street', 'Ring twice', '0300 1234567', body.suggestions[0].id]) expect(sent).not.toContain(secret);
    // An answer that drops or repeats candidates is not used.
    reply = () => ({ json: { order: ['A', 'A'], summary: 'Bad answer here.' } });
    expect((await ngo.agent.post('/api/ai/matching-suggestions').send({ kind: 'requests', donationId: id })).body.source).toBe('rules');
  });

  it('suggests volunteers and NGOs with reasons', async () => {
    const x = await assignedDelivery();
    await x.ngo.agent.patch(`/api/assignments/${x.assignment.id}/status`).send({ status: 'cancelled' }).expect(200);
    const volunteers = await x.ngo.agent.post('/api/ai/matching-suggestions').send({ kind: 'volunteers', donationId: x.donation.id, allocationId: x.allocation.id }).expect(200);
    expect(volunteers.body.suggestions[0].id).toBe(x.volunteer.id);
    expect(volunteers.body.suggestions[0].reasons.length).toBeGreaterThan(0);
    const ngos = await x.donor.agent.post('/api/ai/matching-suggestions').send({ kind: 'ngos', donationId: x.donation.id }).expect(200);
    expect(ngos.body.suggestions.map((s: { id: string }) => s.id)).toContain(x.ngo.id);
    await x.home.agent.post('/api/ai/matching-suggestions').send({ kind: 'ngos', donationId: x.donation.id }).expect(403);
  });

  it('writes admin insights from counted facts only', async () => {
    const admin = await adminAgent();
    const plain = (await admin.get('/api/admin/insights').expect(200)).body;
    expect(plain.source).toBe('rules');
    expect(plain.summary).toMatch(/last 7 days/);
    enable();
    reply = () => ({ json: { summary: 'An amazing 98765 families were fed this week.' } });
    expect((await admin.get('/api/admin/insights')).body.source).toBe('rules');
  });
});

it('keeps the catalogue tidy', async () => {
  const admin = await adminAgent();
  const input = { name: 'Eid gifts', group: 'essentials', requiresExpiry: false, requiresPreparedAt: false, defaultUnit: 'packs' };
  const created = (await admin.post('/api/admin/categories').send(input).expect(201)).body as { id: string; slug: string };
  expect(created.slug).toBe('eid-gifts');
  await admin.delete(`/api/admin/categories/${created.id}`).expect(204);
  const used = await admin.delete(`/api/admin/categories/${category('cooked-meals')}`);
  expect(used.status).toBe(409);
  const areaInput = { name: 'Garden', city: 'Karachi', center: { lat: 24.874, lng: 67.023 }, radiusKm: 3, aliases: ['garden east'] };
  await admin.post('/api/admin/service-areas').send(areaInput).expect(201);
  const logs = (await admin.get('/api/admin/audit-logs?action=category').expect(200)).body.items as { action: string }[];
  expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(['category.created', 'category.deleted']));
});
