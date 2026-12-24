import { Schema, Types, model } from 'mongoose';
import {
  CONDITIONS,
  DONATION_STATUSES,
  UNITS,
  type Condition,
  type DonationStatus,
  type Quantity,
} from '@milbaant/shared';
import type { GeoPoint } from '../utils/misc';
import { pointSchema, type Stamped } from './base';

export interface InfoRequestDoc {
  _id: Types.ObjectId;
  ngo: Types.ObjectId;
  askedBy: Types.ObjectId;
  question: string;
  askedAt: Date;
  answer?: string | null;
  answeredAt?: Date | null;
}
export interface NgoResponse {
  ngo: Types.ObjectId;
  decision: 'viewed' | 'declined';
  reason?: string | null;
  by: Types.ObjectId;
  at: Date;
}
export interface DonationDoc extends Stamped {
  _id: Types.ObjectId;
  code: string;
  donor: Types.ObjectId;
  title: string;
  description?: string | null;
  category: Types.ObjectId;
  quantity: Quantity;
  /** Units already promised to households. Never above quantity.amount. */
  allocatedAmount: number;
  boxes?: number | null;
  servings?: number | null;
  condition: Condition;
  preparedAt?: Date | null;
  safeUntil?: Date | null;
  pickup: {
    address: string;
    area: Types.ObjectId;
    location: GeoPoint;
    /** False when only the neighbourhood centre is known. */
    exact: boolean;
    windowStart: Date;
    windowEnd: Date;
    contactPhone?: string | null;
    instructions?: string | null;
  };
  status: DonationStatus;
  ngo?: Types.ObjectId | null;
  acceptedAt?: Date | null;
  acceptedBy?: Types.ObjectId | null;
  source: 'voice' | 'text' | 'form';
  transcript?: string | null;
  infoRequests: InfoRequestDoc[];
  ngoResponses: NgoResponse[];
  issue?: { message: string; at: Date } | null;
  closedReason?: string | null;
  closedAt?: Date | null;
  pickedUpAt?: Date | null;
  completedAt?: Date | null;
  isDemo: boolean;
}
const donationSchema = new Schema<DonationDoc>(
  {
    code: { type: String, required: true },
    donor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    category: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    quantity: {
      amount: { type: Number, required: true, min: 0 },
      unit: { type: String, enum: UNITS, required: true },
    },
    allocatedAmount: { type: Number, default: 0, min: 0 },
    boxes: { type: Number, default: null },
    servings: { type: Number, default: null },
    condition: { type: String, enum: CONDITIONS, required: true },
    preparedAt: { type: Date, default: null },
    safeUntil: { type: Date, default: null },
    pickup: {
      address: { type: String, required: true },
      area: { type: Schema.Types.ObjectId, ref: 'ServiceArea', required: true },
      location: { type: pointSchema, required: true },
      exact: { type: Boolean, default: false },
      windowStart: { type: Date, required: true },
      windowEnd: { type: Date, required: true },
      contactPhone: { type: String, default: null },
      instructions: { type: String, default: null },
    },
    status: { type: String, enum: DONATION_STATUSES, default: 'submitted' },
    ngo: { type: Schema.Types.ObjectId, ref: 'NgoProfile', default: null },
    acceptedAt: { type: Date, default: null },
    acceptedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    source: { type: String, enum: ['voice', 'text', 'form'], required: true },
    transcript: { type: String, default: null },
    infoRequests: [
      new Schema<InfoRequestDoc>({
        ngo: { type: Schema.Types.ObjectId, ref: 'NgoProfile', required: true },
        askedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        question: { type: String, required: true },
        askedAt: { type: Date, required: true },
        answer: { type: String, default: null },
        answeredAt: { type: Date, default: null },
      }),
    ],
    ngoResponses: [
      new Schema<NgoResponse>(
        {
          ngo: { type: Schema.Types.ObjectId, ref: 'NgoProfile', required: true },
          decision: { type: String, enum: ['viewed', 'declined'], required: true },
          reason: { type: String, default: null },
          by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          at: { type: Date, required: true },
        },
        { _id: false },
      ),
    ],
    issue: {
      type: new Schema({ message: { type: String, required: true }, at: { type: Date, required: true } }, { _id: false }),
      default: null,
    },
    closedReason: { type: String, default: null },
    closedAt: { type: Date, default: null },
    pickedUpAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'donations' },
);
donationSchema.index({ code: 1 }, { unique: true });
donationSchema.index({ donor: 1, createdAt: -1 });
donationSchema.index({ ngo: 1, status: 1, updatedAt: -1 });
donationSchema.index({ status: 1, 'pickup.area': 1, 'pickup.windowEnd': 1 });
donationSchema.index({ status: 1, safeUntil: 1 });
donationSchema.index({ category: 1, status: 1 });
donationSchema.index({ createdAt: -1 });
donationSchema.index({ 'pickup.location': '2dsphere' });
export const Donation = model<DonationDoc>('Donation', donationSchema);

export type ImageKind = 'donation' | 'pickup_proof' | 'delivery_proof';
export interface DonationImageDoc extends Stamped {
  _id: Types.ObjectId;
  /** Empty until the donor posts the donation. Unused uploads are removed after a day. */
  donation?: Types.ObjectId | null;
  assignment?: Types.ObjectId | null;
  uploadedBy: Types.ObjectId;
  kind: ImageKind;
  provider: 'local' | 'cloudinary';
  storageKey: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  isDemo: boolean;
}
const imageSchema = new Schema<DonationImageDoc>(
  {
    donation: { type: Schema.Types.ObjectId, ref: 'Donation', default: null },
    assignment: { type: Schema.Types.ObjectId, ref: 'VolunteerAssignment', default: null },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: ['donation', 'pickup_proof', 'delivery_proof'], required: true },
    provider: { type: String, enum: ['local', 'cloudinary'], required: true },
    storageKey: { type: String, required: true },
    url: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'donationImages' },
);
imageSchema.index({ donation: 1, kind: 1, createdAt: 1 });
imageSchema.index({ assignment: 1, kind: 1, createdAt: 1 });
export const DonationImage = model<DonationImageDoc>('DonationImage', imageSchema);
