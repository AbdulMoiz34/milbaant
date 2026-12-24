import type { Request, Response } from 'express';
import { z } from 'zod';
import { REQUEST_STATUSES, REQUEST_URGENCIES, requestInputSchema, requestStatusSchema } from '@milbaant/shared';
import { actorOf } from '../middleware/auth';
import * as requests from '../services/requests';
import { body, defined, idFilter, oneOrMore, paging, param, query, search } from './helpers';

const listSchema = z.object({
  scope: z.enum(['open', 'mine']).optional(),
  group: z.enum(['active', 'closed']).optional(),
  status: oneOrMore(REQUEST_STATUSES),
  category: idFilter,
  area: idFilter,
  urgency: z.enum(REQUEST_URGENCIES).optional(),
  search,
  ...paging,
});

export async function create(req: Request, res: Response) {
  res.status(201).json(await requests.createRequest(actorOf(req), body(req, requestInputSchema)));
}
export async function list(req: Request, res: Response) {
  res.json(await requests.listRequests(actorOf(req), defined(query(req, listSchema))));
}
export async function get(req: Request, res: Response) {
  res.json(await requests.getRequest(actorOf(req), param(req)));
}
export async function setStatus(req: Request, res: Response) {
  const input = body(req, requestStatusSchema);
  res.json(await requests.setRequestStatus(actorOf(req), param(req), input.status, input.note));
}
export async function contact(req: Request, res: Response) {
  res.json(await requests.openHouseholdContact(actorOf(req), param(req)));
}
