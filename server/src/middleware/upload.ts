import multer from 'multer';
import sharp from 'sharp';
import { env } from '../config/env';
import { badRequest } from '../utils/errors';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOCUMENT_TYPES = [...IMAGE_TYPES, 'application/pdf'];

const uploader = (types: string[], files: number, message: string) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files },
    fileFilter: (_req, file, done) => {
      if (types.includes(file.mimetype)) done(null, true);
      else done(badRequest(message));
    },
  });

export const imageUpload = uploader(IMAGE_TYPES, 10, 'Photos must be JPG, PNG or WebP');
export const documentUpload = uploader(DOCUMENT_TYPES, 1, 'Documents must be PDF, JPG, PNG or WebP');

export interface PreparedImage {
  buffer: Buffer;
  width: number;
  height: number;
  mimeType: 'image/webp';
  extension: 'webp';
}

/**
 * Decodes the file to prove it really is a picture, then re-encodes it. This removes hidden
 * metadata, including the GPS position phones store in photos, and keeps files small.
 */
export async function prepareImage(input: Buffer): Promise<PreparedImage> {
  try {
    const { data, info } = await sharp(input, { limitInputPixels: 60_000_000, failOn: 'error' })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    return { buffer: data, width: info.width, height: info.height, mimeType: 'image/webp', extension: 'webp' };
  } catch {
    throw badRequest('One of the photos could not be read. Try another one.');
  }
}

export async function prepareDocument(file: Express.Multer.File): Promise<{ buffer: Buffer; mimeType: string; extension: string }> {
  if (file.mimetype === 'application/pdf') {
    if (file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw badRequest('This file is not a valid PDF');
    return { buffer: file.buffer, mimeType: 'application/pdf', extension: 'pdf' };
  }
  const image = await prepareImage(file.buffer);
  return { buffer: image.buffer, mimeType: image.mimeType, extension: image.extension };
}
