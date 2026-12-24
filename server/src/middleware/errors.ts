import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import type { ApiErrorBody } from '@milbaant/shared';
import { env } from '../config/env';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';

export function apiNotFound(_req: Request, _res: Response) {
  throw new AppError(404, 'not_found', 'This API address does not exist');
}

function translate(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) fields[issue.path.join('.') || 'form'] ??= issue.message;
    return new AppError(400, 'invalid_input', Object.values(fields)[0] ?? 'Check the highlighted fields', fields);
  }
  if (error instanceof multer.MulterError) {
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? `Each file can be up to ${env.MAX_UPLOAD_MB} MB`
        : error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Too many files at once'
          : 'The upload could not be read';
    return new AppError(400, 'invalid_upload', message);
  }
  if (error instanceof mongoose.Error.CastError) return new AppError(400, 'invalid_input', 'That link or id is not valid');
  if (error && typeof error === 'object') {
    const e = error as { code?: number; type?: string; status?: number };
    if (e.code === 11000) return new AppError(409, 'conflict', 'This was already done or already exists');
    if (e.type === 'entity.parse.failed') return new AppError(400, 'invalid_input', 'The request could not be read');
    if (e.type === 'entity.too.large') return new AppError(413, 'too_large', 'The request is too large');
  }
  return new AppError(500, 'server_error', 'Something went wrong on our side. Try again in a moment.');
}

export function handleErrors(error: unknown, req: Request, res: Response, _next: NextFunction) {
  const known = translate(error);
  if (known.status >= 500) logger.error({ err: error, path: req.path }, 'Request failed');
  if (res.headersSent) {
    res.end();
    return;
  }
  const body: ApiErrorBody = {
    error: { code: known.code, message: known.message, ...(known.fields ? { fields: known.fields } : {}) },
  };
  res.status(known.status).json(body);
}
