import { Schema, Types, model } from 'mongoose';
import {
  ALLOCATION_STATUSES,
  ASSIGNMENT_STATUSES,
  FAILURE_REASONS,
  UNITS,
  type AllocationStatus,
  type AssignmentStatus,
  type FailureReason,
  type Unit,
} from '@milbaant/shared';
import type { GeoPoint } from '../utils/misc';
import { pointSchema, type Stamped } from './base';

/** Part of a donation promised to one household. */
export interface AllocationDoc extends Stamped {
  _id: Types.ObjectId;
  donation: Types.ObjectId;
  request: Types.ObjectId;
  beneficiary: Types.ObjectId;
  ngo: Types.ObjectId;
  people: number;
  amount: number;
  unit: Unit;
  status: AllocationStatus;
  /** True until completed or released. Backs the unique index that stops double allocation. */
  open: boolean;
  allocatedBy: Types.ObjectId;
  beneficiaryConfirmedAt?: Date | null;
  issueReported: boolean;
  ngoVerifiedAt?: Date | null;
  ngoVerifiedBy?: Types.ObjectId | null;
  completedAt?: Date | null;
  closedReason?: string | null;
  isDemo: boolean;
}
const allocationSchema = new Schema<AllocationDoc>(
  {
    donation: { type: Schema.Types.ObjectId, ref: 'Donation', required: true },
    request: { type: Schema.Types.ObjectId, ref: 'BeneficiaryRequest', required: true },
    beneficiary: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ngo: { type: Schema.Types.ObjectId, ref: 'NgoProfile', required: true },
    people: { type: Number, required: true },
    amount: { type: Number, required: true, min: 0 },
    unit: { type: String, enum: UNITS, required: true },
    status: { type: String, enum: ALLOCATION_STATUSES, default: 'allocated' },
    open: { type: Boolean, default: true },
    allocatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    beneficiaryConfirmedAt: { type: Date, default: null },
    issueReported: { type: Boolean, default: false },
    ngoVerifiedAt: { type: Date, default: null },
    ngoVerifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    completedAt: { type: Date, default: null },
    closedReason: { type: String, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'allocations' },
);
allocationSchema.index({ request: 1 }, { unique: true, partialFilterExpression: { open: true } });
allocationSchema.index({ donation: 1, createdAt: 1 });
allocationSchema.index({ ngo: 1, status: 1, updatedAt: -1 });
allocationSchema.index({ beneficiary: 1, createdAt: -1 });
export const Allocation = model<AllocationDoc>('Allocation', allocationSchema);

export interface AssignmentDoc extends Stamped {
  _id: Types.ObjectId;
  code: string;
  allocation: Types.ObjectId;
  donation: Types.ObjectId;
  request: Types.ObjectId;
  ngo: Types.ObjectId;
  volunteer: Types.ObjectId;
  volunteerProfile: Types.ObjectId;
  status: AssignmentStatus;
  open: boolean;
  history: { status: AssignmentStatus; at: Date; by?: Types.ObjectId | null; note?: string | null }[];
  assignedBy: Types.ObjectId;
  ngoNote?: string | null;
  notes: { _id: Types.ObjectId; text: string; at: Date }[];
  failureReason?: FailureReason | null;
  /** Set only while the volunteer allows location sharing for this delivery. */
  locationConsentAt?: Date | null;
  lastLocation?: { lat: number; lng: number; accuracy?: number | null; recordedAt: Date } | null;
  acceptedAt?: Date | null;
  pickedUpAt?: Date | null;
  deliveredAt?: Date | null;
  remindedAt?: Date | null;
  isDemo: boolean;
}
const assignmentSchema = new Schema<AssignmentDoc>(
  {
    code: { type: String, required: true },
    allocation: { type: Schema.Types.ObjectId, ref: 'Allocation', required: true },
    donation: { type: Schema.Types.ObjectId, ref: 'Donation', required: true },
    request: { type: Schema.Types.ObjectId, ref: 'BeneficiaryRequest', required: true },
    ngo: { type: Schema.Types.ObjectId, ref: 'NgoProfile', required: true },
    volunteer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    volunteerProfile: { type: Schema.Types.ObjectId, ref: 'VolunteerProfile', required: true },
    status: { type: String, enum: ASSIGNMENT_STATUSES, default: 'assigned' },
    open: { type: Boolean, default: true },
    history: [
      new Schema(
        {
          status: { type: String, enum: ASSIGNMENT_STATUSES, required: true },
          at: { type: Date, required: true },
          by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
          note: { type: String, default: null },
        },
        { _id: false },
      ),
    ],
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ngoNote: { type: String, default: null },
    notes: [new Schema({ text: { type: String, required: true }, at: { type: Date, required: true } })],
    failureReason: { type: String, enum: [...FAILURE_REASONS, null], default: null },
    locationConsentAt: { type: Date, default: null },
    lastLocation: {
      type: new Schema(
        { lat: Number, lng: Number, accuracy: { type: Number, default: null }, recordedAt: Date },
        { _id: false },
      ),
      default: null,
    },
    acceptedAt: { type: Date, default: null },
    pickedUpAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    remindedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'volunteerAssignments' },
);
assignmentSchema.index({ code: 1 }, { unique: true });
assignmentSchema.index({ allocation: 1 }, { unique: true, partialFilterExpression: { open: true } });
assignmentSchema.index({ volunteer: 1, open: 1, createdAt: -1 });
assignmentSchema.index({ ngo: 1, status: 1, updatedAt: -1 });
assignmentSchema.index({ donation: 1 });
assignmentSchema.index({ request: 1 });
export const VolunteerAssignment = model<AssignmentDoc>('VolunteerAssignment', assignmentSchema);

/** Location points, stored only during active deliveries and deleted automatically. */
export interface DeliveryTrackingDoc {
  _id: Types.ObjectId;
  assignment: Types.ObjectId;
  volunteer: Types.ObjectId;
  location: GeoPoint;
  accuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
  recordedAt: Date;
  expireAt: Date;
  createdAt: Date;
}
const trackingSchema = new Schema<DeliveryTrackingDoc>(
  {
    assignment: { type: Schema.Types.ObjectId, ref: 'VolunteerAssignment', required: true },
    volunteer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    location: { type: pointSchema, required: true },
    accuracy: { type: Number, default: null },
    heading: { type: Number, default: null },
    speed: { type: Number, default: null },
    recordedAt: { type: Date, required: true },
    expireAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'deliveryTracking' },
);
trackingSchema.index({ assignment: 1, recordedAt: -1 });
trackingSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
export const DeliveryTracking = model<DeliveryTrackingDoc>('DeliveryTracking', trackingSchema);
