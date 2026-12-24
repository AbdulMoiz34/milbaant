import { Schema, Types, model } from 'mongoose';
import {
  CATEGORY_GROUPS,
  DEFAULT_SETTINGS,
  UNITS,
  type CategoryGroup,
  type PlatformSettings,
  type Unit,
} from '@milbaant/shared';
import type { GeoPoint } from '../utils/misc';
import { pointSchema, type Stamped } from './base';

export interface CategoryDoc extends Stamped {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  group: CategoryGroup;
  description?: string | null;
  icon: string;
  requiresExpiry: boolean;
  requiresPreparedAt: boolean;
  defaultUnit: Unit;
  active: boolean;
  order: number;
}
const categorySchema = new Schema<CategoryDoc>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true },
    group: { type: String, enum: CATEGORY_GROUPS, required: true },
    description: { type: String, default: null },
    icon: { type: String, default: 'package' },
    requiresExpiry: { type: Boolean, default: true },
    requiresPreparedAt: { type: Boolean, default: false },
    defaultUnit: { type: String, enum: UNITS, default: 'boxes' },
    active: { type: Boolean, default: true },
    order: { type: Number, default: 100 },
  },
  { timestamps: true, collection: 'categories' },
);
categorySchema.index({ slug: 1 }, { unique: true });
export const Category = model<CategoryDoc>('Category', categorySchema);

export interface ServiceAreaDoc extends Stamped {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  city: string;
  center: GeoPoint;
  radiusKm: number;
  aliases: string[];
  active: boolean;
}
const areaSchema = new Schema<ServiceAreaDoc>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true },
    city: { type: String, required: true, trim: true },
    center: { type: pointSchema, required: true },
    radiusKm: { type: Number, required: true },
    aliases: { type: [String], default: [] },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'serviceAreas' },
);
areaSchema.index({ slug: 1 }, { unique: true });
areaSchema.index({ center: '2dsphere' });
export const ServiceArea = model<ServiceAreaDoc>('ServiceArea', areaSchema);

export interface PlatformSettingDoc extends PlatformSettings, Stamped {
  _id: Types.ObjectId;
  key: string;
}
const settingSchema = new Schema<PlatformSettingDoc>(
  {
    key: { type: String, required: true },
    allowRegistration: { type: Boolean, default: DEFAULT_SETTINGS.allowRegistration },
    requireNgoVerification: { type: Boolean, default: DEFAULT_SETTINGS.requireNgoVerification },
    requirePickupProof: { type: Boolean, default: DEFAULT_SETTINGS.requirePickupProof },
    maxActiveTasksPerVolunteer: { type: Number, default: DEFAULT_SETTINGS.maxActiveTasksPerVolunteer },
    maxDonationPhotos: { type: Number, default: DEFAULT_SETTINGS.maxDonationPhotos },
    pickupReminderMinutes: { type: Number, default: DEFAULT_SETTINGS.pickupReminderMinutes },
    trackingRetentionDays: { type: Number, default: DEFAULT_SETTINGS.trackingRetentionDays },
  },
  { timestamps: true, collection: 'platformSettings' },
);
settingSchema.index({ key: 1 }, { unique: true });
export const PlatformSetting = model<PlatformSettingDoc>('PlatformSetting', settingSchema);
