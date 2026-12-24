import type { Request, Response } from 'express';
import { z } from 'zod';
import { AVAILABILITIES, VERIFICATION_STATUSES, verifySchema } from '@milbaant/shared';
import { actorOf, ngoActor } from '../middleware/auth';
import { listDocuments } from '../services/media';
import * as organisations from '../services/organisations';
import { donorOverview, ngoImpact, ngoOverview } from '../services/stats';
import { body, defined, idFilter, paging, param, query, search } from './helpers';

const near = {
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
};
const nearOf = (q: { lat?: number | undefined; lng?: number | undefined }) =>
  q.lat !== undefined && q.lng !== undefined ? { lat: q.lat, lng: q.lng } : undefined;

const ngoList = z.object({ ...near, area: idFilter, category: idFilter, status: z.enum(VERIFICATION_STATUSES).optional(), search, ...paging });
export async function listNgos(req: Request, res: Response) {
  const { lat, lng, ...rest } = query(req, ngoList);
  res.json(await organisations.listNgos(actorOf(req), defined({ ...rest, near: nearOf({ lat, lng }) })));
}
export async function getNgo(req: Request, res: Response) {
  res.json(await organisations.getNgo(actorOf(req), param(req), nearOf(query(req, z.object(near)))));
}
export async function verifyNgo(req: Request, res: Response) {
  const input = body(req, verifySchema);
  res.json(await organisations.verifyNgo(actorOf(req), param(req), input.decision, input.note));
}
export async function ngoDocuments(req: Request, res: Response) {
  res.json(await listDocuments({ ngo: param(req) }));
}

const volunteerList = z.object({
  assignable: z.enum(['true', 'false']).optional().transform((v) => (v === undefined ? undefined : v === 'true')),
  status: z.enum(VERIFICATION_STATUSES).optional(),
  availability: z.enum(AVAILABILITIES).optional(),
  area: idFilter,
  search,
  ...paging,
});
export async function listVolunteers(req: Request, res: Response) {
  res.json(await organisations.listVolunteers(actorOf(req), defined(query(req, volunteerList))));
}
export async function getVolunteer(req: Request, res: Response) {
  res.json(await organisations.getVolunteer(actorOf(req), param(req)));
}
export async function verifyVolunteer(req: Request, res: Response) {
  const input = body(req, verifySchema);
  res.json(await organisations.verifyVolunteer(actorOf(req), param(req), input.decision, input.note));
}
export async function volunteerDocuments(req: Request, res: Response) {
  const volunteer = await organisations.getVolunteer(actorOf(req), param(req));
  res.json(await listDocuments({ owner: volunteer.userId }));
}

export async function donorDashboard(req: Request, res: Response) {
  res.json(await donorOverview(actorOf(req)));
}
export async function ngoDashboard(req: Request, res: Response) {
  res.json(await ngoOverview(ngoActor(req)));
}
export async function ngoImpactReport(req: Request, res: Response) {
  res.json(await ngoImpact(ngoActor(req)));
}
