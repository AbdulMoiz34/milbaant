import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  ASSIGNMENT_STATUSES,
  allocationSchema,
  assignmentSchema,
  assignmentStatusSchema,
  confirmDeliverySchema,
  deliveryNoteSchema,
  locationConsentSchema,
  locationSchema,
  releaseSchema,
} from '@milbaant/shared';
import { actorOf, ngoActor, volunteerActor } from '../middleware/auth';
import * as deliveries from '../services/deliveries';
import { body, defined, idFilter, oneOrMore, paging, param, query } from './helpers';

export async function allocate(req: Request, res: Response) {
  res.status(201).json({ id: await deliveries.allocate(ngoActor(req), body(req, allocationSchema)) });
}
export async function releaseAllocation(req: Request, res: Response) {
  await deliveries.releaseAllocation(ngoActor(req), param(req), body(req, releaseSchema).reason);
  res.status(204).end();
}
export async function assign(req: Request, res: Response) {
  res.status(201).json(await deliveries.assignVolunteer(ngoActor(req), body(req, assignmentSchema)));
}

const listSchema = z.object({
  group: z.enum(['active', 'closed']).optional(),
  status: oneOrMore(ASSIGNMENT_STATUSES),
  donation: idFilter,
  ...paging,
});
export async function list(req: Request, res: Response) {
  res.json(await deliveries.listAssignments(actorOf(req), defined(query(req, listSchema))));
}
export async function get(req: Request, res: Response) {
  res.json(await deliveries.getAssignment(actorOf(req), param(req)));
}
export async function setStatus(req: Request, res: Response) {
  res.json(await deliveries.setAssignmentStatus(actorOf(req), param(req), body(req, assignmentStatusSchema)));
}
export async function addNote(req: Request, res: Response) {
  res.status(201).json(await deliveries.addNote(volunteerActor(req), param(req), body(req, deliveryNoteSchema).note));
}

export async function setConsent(req: Request, res: Response) {
  res.json(await deliveries.setLocationConsent(volunteerActor(req), param(req), body(req, locationConsentSchema).consent));
}
export async function location(req: Request, res: Response) {
  const point = await deliveries.recordLocation(volunteerActor(req), param(req), body(req, locationSchema));
  res.status(point ? 201 : 202).json({ saved: Boolean(point) });
}
export async function path(req: Request, res: Response) {
  res.json(await deliveries.deliveryPath(actorOf(req), param(req)));
}
export const proof = (kind: 'pickup_proof' | 'delivery_proof') => async (req: Request, res: Response) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  res.status(201).json(await deliveries.addProof(volunteerActor(req), param(req), kind, files));
};
export async function confirm(req: Request, res: Response) {
  await deliveries.confirmDelivery(actorOf(req), param(req), body(req, confirmDeliverySchema));
  res.status(204).end();
}
