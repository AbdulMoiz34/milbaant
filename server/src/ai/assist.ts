import { DateTime } from 'luxon';
import { z } from 'zod';
import {
  BRAND,
  CONDITION_LABEL,
  FAILURE_REASON_LABEL,
  formatQuantity,
  numbersIn,
  type DescribeDonationInput,
  type InsightsResult,
  type MatchingResult,
} from '@milbaant/shared';
import type { NgoActor } from '../middleware/auth';
import type { DonationDoc } from '../models';
import { rankNgos, rankRequests, rankVolunteers, type Candidate } from '../services/matching';
import { adminOverview, adminReport } from '../services/stats';
import { askGemini } from './gemini';

/** AI text may only repeat numbers that were in the facts it was given. */
function onlyKnownNumbers(text: string, facts: string): boolean {
  const allowed = numbersIn(facts);
  return [...numbersIn(text)].every((n) => allowed.has(n));
}

/* ------------------------------------------------------------------ Donation description */

export async function describeDonation(input: DescribeDonationInput): Promise<{ description: string; source: 'ai' | 'rules' }> {
  const zone = input.timeZone && DateTime.local().setZone(input.timeZone).isValid ? input.timeZone : BRAND.timeZone;
  const when = (iso: string) => {
    const t = DateTime.fromISO(iso).setZone(zone);
    const today = DateTime.now().setZone(zone).startOf('day');
    const days = Math.round(t.startOf('day').diff(today, 'days').days);
    const day = days === 0 ? 'today' : days === 1 ? 'tomorrow' : days === -1 ? 'yesterday' : `on ${t.toFormat('d MMMM')}`;
    return `${t.toFormat('h:mm a')} ${day}`;
  };
  const title = input.title.trim();
  const lower = title.charAt(0).toLowerCase() + title.slice(1);
  const sentences: string[] = [];
  sentences.push(input.quantity ? `${formatQuantity(input.quantity.amount, input.quantity.unit)} of ${lower}.` : `${title}.`);
  if (input.boxes && input.quantity?.unit !== 'boxes') sentences.push(`Packed in ${input.boxes} ${input.boxes === 1 ? 'package' : 'packages'}.`);
  if (input.condition) sentences.push(`${CONDITION_LABEL[input.condition]}${input.preparedAt ? `, prepared at ${when(input.preparedAt)}` : ''}.`);
  else if (input.preparedAt) sentences.push(`Prepared at ${when(input.preparedAt)}.`);
  if (input.safeUntil) sentences.push(`Safe to eat until ${when(input.safeUntil)}.`);
  if (input.servings) sentences.push(`Enough for about ${input.servings} people.`);
  if (input.notes) sentences.push(/[.!?]$/.test(input.notes) ? input.notes : `${input.notes}.`);
  const plain = sentences.join(' ');

  const answer = await askGemini({
    system:
      'You write a short, clear description of a donation for NGOs that will collect it. Two or three plain sentences in English, under 60 words. Use only the facts given. Never add ingredients, allergens, quantities, times or promises about safety that are not in the facts. No marketing language.',
    prompt: `Facts:\n${plain}`,
    schema: { type: 'object', properties: { description: { type: 'string' } }, required: ['description'] },
    validate: z.object({ description: z.string().min(10).max(600) }),
  });
  if (answer && onlyKnownNumbers(answer.description, plain)) return { description: answer.description.trim(), source: 'ai' };
  return { description: plain, source: 'rules' };
}

/* ------------------------------------------------------------------ Matching */

const strip = (candidates: Candidate[]) => candidates.map(({ facts: _facts, ...rest }) => rest);

/** Candidates are sent as A, B, C with area-level facts. No names, phones, addresses or ids leave the server. */
async function reorder(kind: string, context: string, candidates: Candidate[]): Promise<{ order: Candidate[]; summary: string } | null> {
  if (candidates.length < 2) return null;
  const letters = candidates.map((_, i) => String.fromCharCode(65 + i));
  const facts = candidates.map((c, i) => `${letters[i]}: ${JSON.stringify({ ...c.facts, ruleScore: c.score })}`).join('\n');
  const prompt = `${context}\n\nCandidates (${kind}):\n${facts}`;
  const answer = await askGemini({
    system:
      'You help an NGO decide where a donation should go. Order the candidates from best to worst fit using category, quantity, distance, urgency, waiting time and workload. Then explain in one or two short sentences why the first one fits best. Refer to it as "The first suggestion". Use only the facts given. A person makes the final decision, so do not say that anything is approved or assigned.',
    prompt,
    schema: {
      type: 'object',
      properties: { order: { type: 'array', items: { type: 'string', enum: letters } }, summary: { type: 'string' } },
      required: ['order', 'summary'],
    },
    validate: z.object({ order: z.array(z.string()), summary: z.string().min(5).max(400) }),
  });
  if (!answer) return null;
  const complete = new Set(answer.order).size === letters.length && answer.order.length === letters.length && answer.order.every((l) => letters.includes(l));
  if (!complete || !onlyKnownNumbers(answer.summary, prompt)) return null;
  return { order: answer.order.map((l) => candidates[letters.indexOf(l)]!), summary: answer.summary.trim() };
}

function plainSummary(best: Candidate | undefined, empty: string): string {
  if (!best) return empty;
  return `The first suggestion fits best: ${best.reasons.slice(0, 3).map((r) => r.charAt(0).toLowerCase() + r.slice(1)).join(', ')}.`;
}

async function finish(kind: MatchingResult['kind'], context: string, candidates: Candidate[], empty: string): Promise<MatchingResult> {
  const ai = await reorder(kind, context, candidates);
  return ai
    ? { kind, source: 'ai', summary: ai.summary, suggestions: strip(ai.order) }
    : { kind, source: 'rules', summary: plainSummary(candidates[0], empty), suggestions: strip(candidates) };
}

export async function suggestRequests(actor: NgoActor, donationId: string): Promise<MatchingResult> {
  const { donation, candidates } = await rankRequests(actor, donationId);
  const left = formatQuantity(donation.quantity.amount - donation.allocatedAmount, donation.quantity.unit);
  return finish('requests', `Donation: ${donation.title}, ${left} left to give out.`, candidates, 'No approved requests match this donation yet. Review open requests first.');
}
export async function suggestNgos(donation: DonationDoc): Promise<MatchingResult> {
  return finish('ngos', `Donation: ${donation.title}, ${formatQuantity(donation.quantity.amount, donation.quantity.unit)}.`, await rankNgos(donation), 'No verified NGO covers this area and category yet.');
}
export async function suggestVolunteers(actor: NgoActor, allocationId: string): Promise<MatchingResult> {
  return finish('volunteers', 'Choosing a volunteer to collect and deliver one food parcel.', await rankVolunteers(actor, allocationId), 'No verified volunteer is available right now.');
}

/* ------------------------------------------------------------------ Admin insights */

const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
const duration = (minutes: number) => (minutes < 90 ? `${minutes} minutes` : `${Math.round((minutes / 60) * 10) / 10} hours`);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function adminInsights(): Promise<InsightsResult> {
  const to = new Date();
  const week = 7 * 86_400_000;
  const [now, before, overview] = await Promise.all([
    adminReport(new Date(to.getTime() - week), to),
    adminReport(new Date(to.getTime() - 2 * week), new Date(to.getTime() - week)),
    adminOverview(),
  ]);
  const points: InsightsResult['points'] = [];
  const add = (tone: InsightsResult['points'][number]['tone'], title: string, detail: string) => points.push({ tone, title, detail });

  const { pending } = overview;
  if (pending.ngos) add('act', `${plural(pending.ngos, 'NGO')} waiting for verification`, 'They cannot accept donations until an admin checks their documents.');
  if (now.donations.expired) {
    add('act', `${plural(now.donations.expired, 'donation')} expired this week`, `That is ${share(now.donations.expired, now.donations.posted)}% of what was posted. Look at which areas had no NGO able to collect in time.`);
  }
  const failures = now.failureReasons.reduce((s, r) => s + r.count, 0);
  if (failures) add('watch', `${plural(failures, 'failed delivery', 'failed deliveries')} this week`, `Most common reason: ${FAILURE_REASON_LABEL[now.failureReasons[0]!.reason].toLowerCase()}.`);
  if (pending.volunteers) add('act', `${plural(pending.volunteers, 'volunteer')} waiting for verification`, 'More verified volunteers means faster pickups.');
  if (pending.complaints) add('watch', `${plural(pending.complaints, 'open report')} from users`, 'Answer the oldest first.');
  if (now.medianMinutes.toAccept !== null) {
    const slower = before.medianMinutes.toAccept !== null && now.medianMinutes.toAccept > before.medianMinutes.toAccept * 1.25;
    add(
      slower ? 'watch' : 'good',
      `NGOs accept in ${duration(now.medianMinutes.toAccept)}`,
      before.medianMinutes.toAccept === null ? 'This is the typical (median) time this week.' : `Typical time this week. It was ${duration(before.medianMinutes.toAccept)} the week before.`,
    );
  }
  const gap = now.byArea.find((a) => a.requests > a.donations && a.requests >= 2);
  if (gap) add('watch', `More need than supply in ${gap.name}`, `${plural(gap.requests, 'request')} against ${plural(gap.donations, 'donation')} this week.`);
  if (now.donations.completed) add('good', `${plural(now.donations.completed, 'donation')} completed this week`, before.donations.completed ? `${before.donations.completed} the week before.` : 'Every one confirmed with photo proof.');
  if (!points.length) add('watch', 'Not enough activity yet', 'Insights appear once donations, requests and deliveries are recorded.');

  const plain =
    now.donations.posted === 0
      ? 'No donations were posted in the last 7 days.'
      : `In the last 7 days ${plural(now.donations.posted, 'donation was', 'donations were')} posted, ${now.donations.accepted} accepted and ${now.donations.completed} completed. ${overview.totals.activeDonations} are active right now.`;
  const facts = JSON.stringify({ last7Days: { ...now, range: undefined, ngos: now.ngos.length }, previous7Days: { donations: before.donations, medianMinutes: before.medianMinutes }, totals: overview.totals, pending, summary: plain, findings: points });
  const answer = await askGemini({
    system:
      'You brief the operations lead of a food donation platform. Write two or three plain sentences: what happened this week, the main bottleneck, and what to do first. Use only the numbers given and do not calculate new ones. If there is little data, say so. Never claim deliveries or results that are not in the facts.',
    prompt: facts,
    schema: { type: 'object', properties: { summary: { type: 'string' } }, required: ['summary'] },
    validate: z.object({ summary: z.string().min(10).max(700) }),
  });
  const usable = answer && onlyKnownNumbers(answer.summary, facts);
  return { source: usable ? 'ai' : 'rules', summary: usable ? answer.summary.trim() : plain, points: points.slice(0, 6), generatedAt: new Date().toISOString() };
}
