import { Schema, Types, model } from 'mongoose';
import {
  AVAILABILITIES,
  DONOR_TYPES,
  ROLES,
  USER_STATUSES,
  VEHICLES,
  VERIFICATION_STATUSES,
  type Availability,
  type DonorType,
  type Role,
  type UserStatus,
  type Vehicle,
  type VerificationStatus,
} from '@milbaant/shared';
import type { GeoPoint } from '../utils/misc';
import { pointSchema, type Stamped } from './base';

export interface UserDoc extends Stamped {
  _id: Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: Role;
  status: UserStatus;
  suspendedReason?: string | null;
  /** Raised on sign-out-everywhere, password change and suspension, which ends every open session. */
  tokenVersion: number;
  lastLoginAt?: Date | null;
  isDemo: boolean;
}
const userSchema = new Schema<UserDoc>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
    status: { type: String, enum: USER_STATUSES, default: 'active' },
    suspendedReason: { type: String, default: null },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'users' },
);
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, status: 1, createdAt: -1 });
export const User = model<UserDoc>('User', userSchema);

export interface DonorProfileDoc extends Stamped {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  donorType: DonorType;
  organizationName?: string | null;
  address?: string | null;
  area?: Types.ObjectId | null;
  location?: GeoPoint;
}
const donorSchema = new Schema<DonorProfileDoc>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    donorType: { type: String, enum: DONOR_TYPES, default: 'individual' },
    organizationName: { type: String, default: null },
    address: { type: String, default: null },
    area: { type: Schema.Types.ObjectId, ref: 'ServiceArea', default: null },
    location: { type: pointSchema, default: undefined },
  },
  { timestamps: true, collection: 'donorProfiles' },
);
donorSchema.index({ user: 1 }, { unique: true });
export const DonorProfile = model<DonorProfileDoc>('DonorProfile', donorSchema);

export interface NgoMember {
  user: Types.ObjectId;
  role: 'owner' | 'coordinator';
  title?: string | null;
  joinedAt: Date;
}
export interface NgoProfileDoc extends Stamped {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  members: NgoMember[];
  name: string;
  registrationNumber: string;
  description?: string | null;
  phone: string;
  email: string;
  address: string;
  location?: GeoPoint;
  serviceAreas: Types.ObjectId[];
  /** Empty means the NGO accepts every category. */
  categories: Types.ObjectId[];
  verificationStatus: VerificationStatus;
  verificationNote?: string | null;
  verifiedBy?: Types.ObjectId | null;
  verifiedAt?: Date | null;
  ratingSum: number;
  ratingCount: number;
  isDemo: boolean;
}
const ngoSchema = new Schema<NgoProfileDoc>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    members: [
      new Schema<NgoMember>(
        {
          user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          role: { type: String, enum: ['owner', 'coordinator'], required: true },
          title: { type: String, default: null },
          joinedAt: { type: Date, required: true },
        },
        { _id: false },
      ),
    ],
    name: { type: String, required: true, trim: true },
    registrationNumber: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    address: { type: String, required: true },
    location: { type: pointSchema, default: undefined },
    serviceAreas: [{ type: Schema.Types.ObjectId, ref: 'ServiceArea' }],
    categories: [{ type: Schema.Types.ObjectId, ref: 'Category' }],
    verificationStatus: { type: String, enum: VERIFICATION_STATUSES, default: 'pending' },
    verificationNote: { type: String, default: null },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedAt: { type: Date, default: null },
    ratingSum: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'ngoProfiles' },
);
ngoSchema.index({ registrationNumber: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
ngoSchema.index({ 'members.user': 1 }, { unique: true });
ngoSchema.index({ verificationStatus: 1, serviceAreas: 1 });
ngoSchema.index({ location: '2dsphere' });
export const NgoProfile = model<NgoProfileDoc>('NgoProfile', ngoSchema);

export interface VolunteerProfileDoc extends Stamped {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  vehicle: Vehicle;
  about?: string | null;
  serviceAreas: Types.ObjectId[];
  /** The NGO this volunteer signed up with. Null means any NGO in the area may ask them. */
  ngo?: Types.ObjectId | null;
  availability: Availability;
  verificationStatus: VerificationStatus;
  verificationNote?: string | null;
  verifiedBy?: Types.ObjectId | null;
  verifiedAt?: Date | null;
  activeTasks: number;
  completedTasks: number;
  ratingSum: number;
  ratingCount: number;
  isDemo: boolean;
}
const volunteerSchema = new Schema<VolunteerProfileDoc>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    vehicle: { type: String, enum: VEHICLES, required: true },
    about: { type: String, default: null },
    serviceAreas: [{ type: Schema.Types.ObjectId, ref: 'ServiceArea' }],
    ngo: { type: Schema.Types.ObjectId, ref: 'NgoProfile', default: null },
    availability: { type: String, enum: AVAILABILITIES, default: 'offline' },
    verificationStatus: { type: String, enum: VERIFICATION_STATUSES, default: 'pending' },
    verificationNote: { type: String, default: null },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedAt: { type: Date, default: null },
    activeTasks: { type: Number, default: 0, min: 0 },
    completedTasks: { type: Number, default: 0, min: 0 },
    ratingSum: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'volunteerProfiles' },
);
volunteerSchema.index({ user: 1 }, { unique: true });
volunteerSchema.index({ ngo: 1, verificationStatus: 1, availability: 1 });
volunteerSchema.index({ verificationStatus: 1, createdAt: 1 });
export const VolunteerProfile = model<VolunteerProfileDoc>('VolunteerProfile', volunteerSchema);

export interface BeneficiaryProfileDoc extends Stamped {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  householdSize: number;
  address: string;
  area: Types.ObjectId;
  location?: GeoPoint;
}
const beneficiarySchema = new Schema<BeneficiaryProfileDoc>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    householdSize: { type: Number, required: true, min: 1 },
    address: { type: String, required: true },
    area: { type: Schema.Types.ObjectId, ref: 'ServiceArea', required: true },
    location: { type: pointSchema, default: undefined },
  },
  { timestamps: true, collection: 'beneficiaryProfiles' },
);
beneficiarySchema.index({ user: 1 }, { unique: true });
export const BeneficiaryProfile = model<BeneficiaryProfileDoc>('BeneficiaryProfile', beneficiarySchema);

/** One-time links: NGO team invitations and admin-issued password resets. Only a hash is stored. */
export interface AccessTokenDoc extends Stamped {
  _id: Types.ObjectId;
  kind: 'ngo_invite' | 'password_reset';
  tokenHash: string;
  email?: string | null;
  ngo?: Types.ObjectId | null;
  title?: string | null;
  user?: Types.ObjectId | null;
  createdBy: Types.ObjectId;
  expiresAt: Date;
  usedAt?: Date | null;
}
const accessTokenSchema = new Schema<AccessTokenDoc>(
  {
    kind: { type: String, enum: ['ngo_invite', 'password_reset'], required: true },
    tokenHash: { type: String, required: true },
    email: { type: String, default: null },
    ngo: { type: Schema.Types.ObjectId, ref: 'NgoProfile', default: null },
    title: { type: String, default: null },
    user: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'accessTokens' },
);
accessTokenSchema.index({ tokenHash: 1 }, { unique: true });
accessTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
accessTokenSchema.index({ ngo: 1, kind: 1 });
export const AccessToken = model<AccessTokenDoc>('AccessToken', accessTokenSchema);
