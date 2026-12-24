import { Schema, Types, model } from 'mongoose';
import {
  COMPLAINT_STATUSES,
  COMPLAINT_TYPES,
  DOCUMENT_TYPES,
  ROLES,
  type ComplaintStatus,
  type ComplaintType,
  type DocumentType,
  type Role,
} from '@milbaant/shared';
import type { Stamped } from './base';

export interface VerificationDocumentDoc extends Stamped {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  ngo?: Types.ObjectId | null;
  type: DocumentType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  provider: 'local' | 'cloudinary';
  storageKey: string;
  isDemo: boolean;
}
const documentSchema = new Schema<VerificationDocumentDoc>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ngo: { type: Schema.Types.ObjectId, ref: 'NgoProfile', default: null },
    type: { type: String, enum: DOCUMENT_TYPES, required: true },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    provider: { type: String, enum: ['local', 'cloudinary'], required: true },
    storageKey: { type: String, required: true },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'verificationDocuments' },
);
documentSchema.index({ owner: 1, createdAt: -1 });
documentSchema.index({ ngo: 1, createdAt: -1 });
export const VerificationDocument = model<VerificationDocumentDoc>('VerificationDocument', documentSchema);

export interface ComplaintDoc extends Stamped {
  _id: Types.ObjectId;
  code: string;
  raisedBy: Types.ObjectId;
  raisedRole: Role;
  type: ComplaintType;
  subject: string;
  description: string;
  donation?: Types.ObjectId | null;
  request?: Types.ObjectId | null;
  assignment?: Types.ObjectId | null;
  ngo?: Types.ObjectId | null;
  status: ComplaintStatus;
  resolution?: string | null;
  handledBy?: Types.ObjectId | null;
  resolvedAt?: Date | null;
  isDemo: boolean;
}
const complaintSchema = new Schema<ComplaintDoc>(
  {
    code: { type: String, required: true },
    raisedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    raisedRole: { type: String, enum: ROLES, required: true },
    type: { type: String, enum: COMPLAINT_TYPES, required: true },
    subject: { type: String, required: true },
    description: { type: String, required: true },
    donation: { type: Schema.Types.ObjectId, ref: 'Donation', default: null },
    request: { type: Schema.Types.ObjectId, ref: 'BeneficiaryRequest', default: null },
    assignment: { type: Schema.Types.ObjectId, ref: 'VolunteerAssignment', default: null },
    ngo: { type: Schema.Types.ObjectId, ref: 'NgoProfile', default: null },
    status: { type: String, enum: COMPLAINT_STATUSES, default: 'open' },
    resolution: { type: String, default: null },
    handledBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'complaints' },
);
complaintSchema.index({ code: 1 }, { unique: true });
complaintSchema.index({ status: 1, createdAt: -1 });
complaintSchema.index({ raisedBy: 1, createdAt: -1 });
complaintSchema.index({ ngo: 1, status: 1 });
export const Complaint = model<ComplaintDoc>('Complaint', complaintSchema);

export interface ReviewDoc extends Stamped {
  _id: Types.ObjectId;
  allocation: Types.ObjectId;
  donation: Types.ObjectId;
  author: Types.ObjectId;
  authorRole: Role;
  target: 'ngo' | 'volunteer';
  targetId: Types.ObjectId;
  rating: number;
  comment?: string | null;
}
const reviewSchema = new Schema<ReviewDoc>(
  {
    allocation: { type: Schema.Types.ObjectId, ref: 'Allocation', required: true },
    donation: { type: Schema.Types.ObjectId, ref: 'Donation', required: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorRole: { type: String, enum: ROLES, required: true },
    target: { type: String, enum: ['ngo', 'volunteer'], required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    comment: { type: String, default: null },
  },
  { timestamps: true, collection: 'reviews' },
);
reviewSchema.index({ allocation: 1, author: 1, target: 1 }, { unique: true });
reviewSchema.index({ target: 1, targetId: 1, createdAt: -1 });
export const Review = model<ReviewDoc>('Review', reviewSchema);
