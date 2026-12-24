import { Schema, Types, model } from 'mongoose';
import {
  REQUEST_STATUSES,
  REQUEST_URGENCIES,
  UNITS,
  type Quantity,
  type RequestStatus,
  type RequestUrgency,
} from '@milbaant/shared';
import type { GeoPoint } from '../utils/misc';
import { pointSchema, type Stamped } from './base';

export interface BeneficiaryRequestDoc extends Stamped {
  _id: Types.ObjectId;
  code: string;
  beneficiary: Types.ObjectId;
  category: Types.ObjectId;
  items: string;
  quantity: Quantity;
  people: number;
  urgency: RequestUrgency;
  address: string;
  area: Types.ObjectId;
  location: GeoPoint;
  exact: boolean;
  notes?: string | null;
  status: RequestStatus;
  ngo?: Types.ObjectId | null;
  reviewedBy?: Types.ObjectId | null;
  decisionNote?: string | null;
  approvedAt?: Date | null;
  receivedAt?: Date | null;
  isDemo: boolean;
}
const requestSchema = new Schema<BeneficiaryRequestDoc>(
  {
    code: { type: String, required: true },
    beneficiary: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    category: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    items: { type: String, required: true },
    quantity: {
      amount: { type: Number, required: true, min: 0 },
      unit: { type: String, enum: UNITS, required: true },
    },
    people: { type: Number, required: true, min: 1 },
    urgency: { type: String, enum: REQUEST_URGENCIES, required: true },
    address: { type: String, required: true },
    area: { type: Schema.Types.ObjectId, ref: 'ServiceArea', required: true },
    location: { type: pointSchema, required: true },
    exact: { type: Boolean, default: false },
    notes: { type: String, default: null },
    status: { type: String, enum: REQUEST_STATUSES, default: 'submitted' },
    ngo: { type: Schema.Types.ObjectId, ref: 'NgoProfile', default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    decisionNote: { type: String, default: null },
    approvedAt: { type: Date, default: null },
    receivedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'beneficiaryRequests' },
);
requestSchema.index({ code: 1 }, { unique: true });
requestSchema.index({ beneficiary: 1, createdAt: -1 });
requestSchema.index({ status: 1, area: 1, createdAt: 1 });
requestSchema.index({ ngo: 1, status: 1, updatedAt: -1 });
requestSchema.index({ location: '2dsphere' });
export const BeneficiaryRequest = model<BeneficiaryRequestDoc>('BeneficiaryRequest', requestSchema);
