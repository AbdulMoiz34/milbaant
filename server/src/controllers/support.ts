import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  COMPLAINT_STATUSES,
  complaintSchema,
  complaintUpdateSchema,
  describeDonationSchema,
  documentTypeSchema,
  matchingSchema,
  reviewSchema,
  voiceToDonationSchema,
  type PublicMeta,
} from '@milbaant/shared';
import { describeDonation, suggestNgos, suggestRequests, suggestVolunteers } from '../ai/assist';
import { understandDonation } from '../ai/voice';
import { env } from '../config/env';
import { actorOf, assertVerified, ngoActor } from '../middleware/auth';
import { Donation, NgoProfile, type DonationDoc, type NgoProfileDoc } from '../models';
import { catalog, presentArea, presentCategory } from '../services/catalog';
import * as feedback from '../services/feedback';
import { describePoint, searchPlaces } from '../services/geocode';
import * as media from '../services/media';
import * as notifications from '../services/notifications';
import { donationAccess } from '../services/present';
import { getSettings } from '../services/settings';
import { publicImpact } from '../services/stats';
import { badRequest, forbidden, notFound } from '../utils/errors';
import { body, defined, oneOrMore, paging, param, query, search } from './helpers';

/* ------------------------------------------------------------------ Public information */

export async function publicMeta(_req: Request, res: Response) {
  const [c, settings, ngos] = await Promise.all([
    catalog(),
    getSettings(),
    NgoProfile.find({ verificationStatus: 'verified' }).select('name').sort({ name: 1 }).lean<NgoProfileDoc[]>(),
  ]);
  const payload: PublicMeta = {
    categories: [...c.categories.values()].filter((x) => x.active).map(presentCategory),
    serviceAreas: [...c.areas.values()].filter((x) => x.active).map(presentArea),
    ngos: ngos.map((n) => ({ id: String(n._id), name: n.name })),
    demoMode: env.demoMode,
    aiEnabled: env.aiEnabled,
    limits: { maxUploadMb: env.MAX_UPLOAD_MB, maxDonationPhotos: settings.maxDonationPhotos },
    pickupPhotoRequired: settings.requirePickupProof,
    allowRegistration: settings.allowRegistration,
  };
  res.json(payload);
}
export async function impact(_req: Request, res: Response) {
  res.json(await publicImpact());
}

/* ------------------------------------------------------------------ Media */

export async function uploadImages(req: Request, res: Response) {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  const { maxDonationPhotos } = await getSettings();
  if (files.length > maxDonationPhotos) throw badRequest(`Add up to ${maxDonationPhotos} photos`);
  res.status(201).json(await media.storeImages(actorOf(req), files, 'donation'));
}
export async function deleteImage(req: Request, res: Response) {
  await media.deleteLooseImage(actorOf(req), param(req));
  res.status(204).end();
}
export async function image(req: Request, res: Response) {
  await media.sendImage(actorOf(req), param(req), res);
}
export async function uploadDocument(req: Request, res: Response) {
  const actor = actorOf(req);
  if (actor.user.role !== 'ngo' && actor.user.role !== 'volunteer') throw forbidden('Only NGOs and volunteers need verification documents');
  res.status(201).json(await media.addDocument(actor, req.file, body(req, documentTypeSchema).type));
}
export async function myDocuments(req: Request, res: Response) {
  const actor = actorOf(req);
  res.json(await media.listDocuments(actor.ngo ? { ngo: actor.ngo._id } : { owner: actor.user._id }));
}
export async function document(req: Request, res: Response) {
  await media.sendDocument(actorOf(req), param(req), res);
}
export async function deleteDocument(req: Request, res: Response) {
  await media.removeDocument(actorOf(req), param(req));
  res.status(204).end();
}

/* ------------------------------------------------------------------ Address search */

export async function geoSearch(req: Request, res: Response) {
  const { q } = query(req, z.object({ q: z.string().trim().min(2, 'Type at least 2 letters').max(120) }));
  res.json(await searchPlaces(q));
}
export async function geoDescribe(req: Request, res: Response) {
  res.json(await describePoint(query(req, z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) }))));
}

/* ------------------------------------------------------------------ Notifications */

export async function listNotifications(req: Request, res: Response) {
  const q = query(req, z.object({ unread: z.enum(['true', 'false']).optional().transform((v) => v === 'true'), ...paging }));
  res.json(await notifications.listNotifications(actorOf(req), q));
}
export async function readNotification(req: Request, res: Response) {
  await notifications.markRead(actorOf(req), param(req));
  res.status(204).end();
}
export async function readAllNotifications(req: Request, res: Response) {
  await notifications.markAllRead(actorOf(req));
  res.status(204).end();
}

/* ------------------------------------------------------------------ Complaints and reviews */

export async function createComplaint(req: Request, res: Response) {
  res.status(201).json(await feedback.createComplaint(actorOf(req), body(req, complaintSchema)));
}
export async function listComplaints(req: Request, res: Response) {
  res.json(await feedback.listComplaints(actorOf(req), defined(query(req, z.object({ status: oneOrMore(COMPLAINT_STATUSES), search, ...paging })))));
}
export async function getComplaint(req: Request, res: Response) {
  res.json(await feedback.getComplaint(actorOf(req), param(req)));
}
export async function updateComplaint(req: Request, res: Response) {
  res.json(await feedback.updateComplaint(actorOf(req), param(req), body(req, complaintUpdateSchema)));
}
export async function createReview(req: Request, res: Response) {
  await feedback.createReview(actorOf(req), body(req, reviewSchema));
  res.status(201).end();
}

/* ------------------------------------------------------------------ AI assistance */

export async function voiceToDonation(req: Request, res: Response) {
  const input = body(req, voiceToDonationSchema);
  res.json(await understandDonation(input.transcript, input.timeZone));
}
export async function donationDescription(req: Request, res: Response) {
  res.json(await describeDonation(body(req, describeDonationSchema)));
}
export async function matchingSuggestions(req: Request, res: Response) {
  const input = body(req, matchingSchema);
  const actor = actorOf(req);
  if (input.kind === 'ngos') {
    const donation = await Donation.findById(input.donationId).lean<DonationDoc>();
    const access = donation ? donationAccess(actor, donation) : null;
    if (!donation || (access !== 'owner' && access !== 'admin')) throw notFound('This donation');
    res.json(await suggestNgos(donation));
    return;
  }
  const ngo = ngoActor(req);
  assertVerified(ngo);
  if (input.kind === 'requests') {
    res.json(await suggestRequests(ngo, input.donationId));
    return;
  }
  if (!input.allocationId) throw badRequest('Choose a household first');
  res.json(await suggestVolunteers(ngo, input.allocationId));
}
