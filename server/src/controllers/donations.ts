import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  DONATION_STATUSES,
  PIPELINE_STAGES,
  cancelSchema,
  donationInputSchema,
  donationUpdateSchema,
  infoAnswerSchema,
  infoRequestSchema,
  rejectDonationSchema,
} from '@milbaant/shared';
import { actorOf, ngoActor } from '../middleware/auth';
import * as donations from '../services/donations';
import { body, defined, idFilter, oneOrMore, paging, param, query, search } from './helpers';

const listSchema = z.object({
  scope: z.enum(['available', 'mine']).optional(),
  group: z.enum(['active', 'closed']).optional(),
  status: oneOrMore(DONATION_STATUSES),
  stage: z.enum(PIPELINE_STAGES).optional(),
  category: idFilter,
  area: idFilter,
  ngo: idFilter,
  donor: idFilter,
  urgency: z.enum(['critical', 'soon', 'normal']).optional(),
  minAmount: z.coerce.number().positive().optional(),
  maxDistanceKm: z.coerce.number().positive().max(200).optional(),
  search,
  sort: z.enum(['urgent', 'newest', 'nearest', 'quantity']).optional(),
  ...paging,
});

export async function create(req: Request, res: Response) {
  res.status(201).json(await donations.createDonation(actorOf(req), body(req, donationInputSchema)));
}
export async function list(req: Request, res: Response) {
  res.json(await donations.listDonations(actorOf(req), defined(query(req, listSchema))));
}
export async function get(req: Request, res: Response) {
  res.json(await donations.getDonation(actorOf(req), param(req)));
}
export async function update(req: Request, res: Response) {
  res.json(await donations.updateDonation(actorOf(req), param(req), body(req, donationUpdateSchema)));
}
export async function accept(req: Request, res: Response) {
  res.json(await donations.acceptDonation(ngoActor(req), param(req)));
}
export async function reject(req: Request, res: Response) {
  await donations.declineDonation(ngoActor(req), param(req), body(req, rejectDonationSchema).reason);
  res.status(204).end();
}
export async function release(req: Request, res: Response) {
  await donations.releaseDonation(ngoActor(req), param(req), body(req, rejectDonationSchema).reason);
  res.status(204).end();
}
export async function finish(req: Request, res: Response) {
  await donations.finishDonation(ngoActor(req), param(req), body(req, cancelSchema).reason);
  res.status(204).end();
}
export async function cancel(req: Request, res: Response) {
  await donations.cancelDonation(actorOf(req), param(req), body(req, cancelSchema).reason);
  res.status(204).end();
}
export async function ask(req: Request, res: Response) {
  await donations.askDonor(ngoActor(req), param(req), body(req, infoRequestSchema).question);
  res.status(201).end();
}
export async function answer(req: Request, res: Response) {
  await donations.answerQuestion(actorOf(req), param(req), param(req, 'questionId'), body(req, infoAnswerSchema).answer);
  res.status(204).end();
}
