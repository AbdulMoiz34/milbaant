import type { Response } from 'express';
import type { DocumentDTO, DocumentType, ImageDTO } from '@milbaant/shared';
import type { Actor } from '../middleware/auth';
import { prepareDocument, prepareImage } from '../middleware/upload';
import {
  BeneficiaryRequest,
  Donation,
  DonationImage,
  VerificationDocument,
  VolunteerAssignment,
  VolunteerProfile,
  type AssignmentDoc,
  type BeneficiaryRequestDoc,
  type DonationDoc,
  type DonationImageDoc,
  type ImageKind,
  type VerificationDocumentDoc,
  type VolunteerProfileDoc,
} from '../models';
import { removeFile, saveFile, sendFile } from '../storage';
import { badRequest, conflict, notFound } from '../utils/errors';
import { same, type Id } from '../utils/misc';
import { donationAccess, presentDocument, presentImage } from './present';
import { runWorkflow } from './workflow';

export async function storeImages(
  actor: Actor,
  files: Express.Multer.File[],
  kind: ImageKind,
  link: { donation?: Id; assignment?: Id } = {},
): Promise<ImageDTO[]> {
  if (!files.length) throw badRequest('Choose at least one photo');
  const saved: ImageDTO[] = [];
  for (const file of files) {
    const image = await prepareImage(file.buffer);
    const stored = await saveFile(image.buffer, kind === 'donation' ? 'donations' : 'proofs', image.extension);
    const doc = new DonationImage({
      donation: link.donation ?? null,
      assignment: link.assignment ?? null,
      uploadedBy: actor.user._id,
      kind,
      provider: stored.provider,
      storageKey: stored.key,
      mimeType: image.mimeType,
      sizeBytes: image.buffer.length,
      width: image.width,
      height: image.height,
      isDemo: actor.user.isDemo,
    });
    doc.url = `/api/media/images/${String(doc._id)}`;
    await doc.save();
    saved.push(presentImage(doc.toObject() as DonationImageDoc));
  }
  return saved;
}

/** A donor may remove a photo that is not part of a posted donation yet. */
export async function deleteLooseImage(actor: Actor, id: string): Promise<void> {
  const image = await DonationImage.findOneAndDelete({ _id: id, uploadedBy: actor.user._id, donation: null, assignment: null }).lean<DonationImageDoc>();
  if (!image) throw notFound('This photo');
  await removeFile({ provider: image.provider, key: image.storageKey });
}

async function mayViewImage(actor: Actor, image: DonationImageDoc): Promise<boolean> {
  if (actor.user.role === 'admin' || same(image.uploadedBy, actor.user._id)) return true;
  if (image.kind === 'donation' || image.kind === 'pickup_proof') {
    const donation = image.donation ? await Donation.findById(image.donation).lean<DonationDoc>() : null;
    if (!donation) return false;
    const access = donationAccess(actor, donation);
    if (access === 'owner' || access === 'responsible') return true;
    if (access === 'open' && image.kind === 'donation') return true;
    if (actor.user.role === 'volunteer') return Boolean(await VolunteerAssignment.exists({ donation: donation._id, volunteer: actor.user._id }));
    return false;
  }
  // Delivery proof can show someone's home: only the NGO and the household itself may open it.
  const assignment = image.assignment ? await VolunteerAssignment.findById(image.assignment).lean<AssignmentDoc>() : null;
  if (!assignment) return false;
  if (actor.ngo && same(assignment.ngo, actor.ngo._id)) return true;
  if (actor.user.role === 'beneficiary') {
    const request = await BeneficiaryRequest.findById(assignment.request).select('beneficiary').lean<BeneficiaryRequestDoc>();
    return same(request?.beneficiary, actor.user._id);
  }
  return false;
}

export async function sendImage(actor: Actor, id: string, res: Response): Promise<void> {
  const image = await DonationImage.findById(id).lean<DonationImageDoc>();
  if (!image || !(await mayViewImage(actor, image))) throw notFound('This photo');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  await sendFile({ provider: image.provider, key: image.storageKey }, image.mimeType, res);
}

/* ------------------------------------------------------------------ Verification documents */

const MAX_DOCUMENTS = 10;

export async function addDocument(actor: Actor, file: Express.Multer.File | undefined, type: DocumentType): Promise<DocumentDTO> {
  if (!file) throw badRequest('Choose a file');
  if ((await VerificationDocument.countDocuments({ owner: actor.user._id })) >= MAX_DOCUMENTS) {
    throw conflict(`You can keep up to ${MAX_DOCUMENTS} documents. Remove one first.`);
  }
  const prepared = await prepareDocument(file);
  const stored = await saveFile(prepared.buffer, 'documents', prepared.extension);
  const doc = await runWorkflow(actor, async (fx) => {
    const [saved] = await VerificationDocument.create([
      {
        owner: actor.user._id,
        ngo: actor.ngo?._id ?? null,
        type,
        fileName: file.originalname.replace(/[^\p{L}\p{N}. _()-]/gu, '').slice(0, 120) || 'document',
        mimeType: prepared.mimeType,
        sizeBytes: prepared.buffer.length,
        provider: stored.provider,
        storageKey: stored.key,
        isDemo: actor.user.isDemo,
      },
    ]);
    await fx.audit('document.added', { type: 'document', id: saved!._id, label: type });
    return saved!.toObject() as VerificationDocumentDoc;
  });
  return presentDocument(doc);
}

export async function listDocuments(filter: { owner?: Id | string; ngo?: Id | string }): Promise<DocumentDTO[]> {
  const rows = await VerificationDocument.find(filter).sort({ createdAt: -1 }).lean<VerificationDocumentDoc[]>();
  return rows.map(presentDocument);
}

export async function removeDocument(actor: Actor, id: string): Promise<void> {
  const mine = actor.ngo ? { $or: [{ owner: actor.user._id }, { ngo: actor.ngo._id }] } : { owner: actor.user._id };
  const doc = await VerificationDocument.findOneAndDelete({ _id: id, ...mine }).lean<VerificationDocumentDoc>();
  if (!doc) throw notFound('This document');
  await removeFile({ provider: doc.provider, key: doc.storageKey });
}

export async function sendDocument(actor: Actor, id: string, res: Response): Promise<void> {
  const doc = await VerificationDocument.findById(id).lean<VerificationDocumentDoc>();
  if (!doc) throw notFound('This document');
  let allowed = actor.user.role === 'admin' || same(doc.owner, actor.user._id) || (doc.ngo !== null && same(doc.ngo, actor.ngo?._id));
  if (!allowed && actor.ngo && !doc.ngo) {
    // NGOs check the papers of volunteers who signed up with them.
    const volunteer = await VolunteerProfile.findOne({ user: doc.owner, ngo: actor.ngo._id }).lean<VolunteerProfileDoc>();
    allowed = Boolean(volunteer);
  }
  if (!allowed) throw notFound('This document');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.fileName)}"`);
  await sendFile({ provider: doc.provider, key: doc.storageKey }, doc.mimeType, res);
}
