import { Schema } from 'mongoose';
import type { GeoPoint } from '../utils/misc';

export const pointSchema = new Schema<GeoPoint>(
  {
    type: { type: String, enum: ['Point'], required: true },
    coordinates: { type: [Number], required: true, validate: (v: number[]) => v.length === 2 },
  },
  { _id: false },
);
export interface Stamped {
  createdAt: Date;
  updatedAt: Date;
}
