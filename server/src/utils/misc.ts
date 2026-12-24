import { randomBytes, randomInt } from 'node:crypto';
import { Types } from 'mongoose';
import type { LatLng } from '@milbaant/shared';

export type Id = Types.ObjectId;
export const id = (v: unknown): string => String(v);
export const oid = (v: string | Types.ObjectId): Types.ObjectId => (typeof v === 'string' ? new Types.ObjectId(v) : v);
export const same = (a: unknown, b: unknown): boolean => a != null && b != null && String(a) === String(b);

/** Short codes that are easy to read aloud: no 0/O or 1/I/L. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function publicCode(prefix: string, length = 5): string {
  let code = '';
  for (let i = 0; i < length; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return `${prefix}-${code}`;
}
export const secretToken = () => randomBytes(32).toString('base64url');

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number];
}
export const toPoint = (p: LatLng): GeoPoint => ({ type: 'Point', coordinates: [p.lng, p.lat] });
export function toLatLng(p: GeoPoint | null | undefined): LatLng | null {
  return p?.coordinates?.length === 2 ? { lat: p.coordinates[1], lng: p.coordinates[0] } : null;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
export const iso = (d: Date | null | undefined): string | null => (d ? new Date(d).toISOString() : null);
export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}
export const compact = <T>(values: (T | null | undefined)[]): T[] => values.filter((v): v is T => v != null);
