import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Response } from 'express';
import { v2 as cloudinary } from 'cloudinary';
import { UPLOAD_DIR, env } from '../config/env';
import { notFound } from '../utils/errors';

export type ProviderName = 'local' | 'cloudinary';
export interface StoredFile {
  provider: ProviderName;
  key: string;
}

/**
 * Files are never public. The API checks permission first, then either streams the
 * file from disk or redirects to a link that expires after a few minutes.
 */
interface StorageProvider {
  name: ProviderName;
  save(buffer: Buffer, folder: string, extension: string): Promise<string>;
  send(key: string, mimeType: string, res: Response): Promise<void>;
  remove(key: string): Promise<void>;
}

const localStorage: StorageProvider = {
  name: 'local',
  async save(buffer, folder, extension) {
    const key = `${folder}/${randomUUID()}.${extension}`;
    const file = path.join(UPLOAD_DIR, key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, buffer);
    return key;
  },
  async send(key, mimeType, res) {
    const file = path.resolve(UPLOAD_DIR, key);
    if (!file.startsWith(path.resolve(UPLOAD_DIR) + path.sep)) throw notFound('This file');
    const info = await stat(file).catch(() => null);
    if (!info) throw notFound('This file');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', String(info.size));
    await new Promise<void>((resolve, reject) => {
      const stream = createReadStream(file);
      stream.on('error', reject);
      res.on('close', resolve);
      stream.pipe(res);
    });
  },
  async remove(key) {
    await rm(path.join(UPLOAD_DIR, key), { force: true });
  },
};

if (env.STORAGE_PROVIDER === 'cloudinary') {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}
/** Keys look like "raw|folder/id.pdf" or "image|folder/id.webp" so the right resource type is used later. */
const cloudinaryStorage: StorageProvider = {
  name: 'cloudinary',
  async save(buffer, folder, extension) {
    const resourceType = extension === 'pdf' ? 'raw' : 'image';
    const publicId = resourceType === 'raw' ? `${randomUUID()}.pdf` : randomUUID();
    const result = await new Promise<{ public_id: string; format?: string }>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          { folder: `milbaant/${folder}`, public_id: publicId, resource_type: resourceType, type: 'authenticated' },
          (error, uploaded) => (error || !uploaded ? reject(error ?? new Error('Upload failed')) : resolve(uploaded)),
        )
        .end(buffer);
    });
    return `${resourceType}|${result.public_id}|${result.format ?? extension}`;
  },
  async send(key, _mimeType, res) {
    const [resourceType = 'image', publicId = '', format = ''] = key.split('|');
    const url = cloudinary.utils.private_download_url(publicId, resourceType === 'raw' ? '' : format, {
      resource_type: resourceType,
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + 300,
    });
    res.redirect(302, url);
  },
  async remove(key) {
    const [resourceType = 'image', publicId = ''] = key.split('|');
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType, type: 'authenticated' });
  },
};

const providers: Record<ProviderName, StorageProvider> = { local: localStorage, cloudinary: cloudinaryStorage };

export async function saveFile(buffer: Buffer, folder: string, extension: string): Promise<StoredFile> {
  const provider = providers[env.STORAGE_PROVIDER];
  return { provider: provider.name, key: await provider.save(buffer, folder, extension) };
}
export const sendFile = (file: StoredFile, mimeType: string, res: Response) => providers[file.provider].send(file.key, mimeType, res);
export const removeFile = (file: StoredFile) => providers[file.provider].remove(file.key);
