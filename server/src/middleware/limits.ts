import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env } from '../config/env';

function limiter(minutes: number, limit: number, message: string, perUser = false) {
  return rateLimit({
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => !env.RATE_LIMIT,
    keyGenerator: (req: Request) =>
      perUser && req.session ? `u:${String(req.session.user._id)}` : `ip:${ipKeyGenerator(req.ip ?? '')}`,
    message: { error: { code: 'too_many_requests', message } },
  });
}

export const generalLimit = limiter(15, 2000, 'Too many requests. Wait a few minutes and try again.', true);
export const signInLimit = limiter(15, 30, 'Too many attempts. Wait 15 minutes and try again.');
export const registerLimit = limiter(60, 20, 'Too many new accounts from this network. Try again in an hour.');
export const uploadLimit = limiter(15, 80, 'Too many uploads. Wait a few minutes and try again.', true);
export const aiLimit = limiter(10, 40, 'You have used the assistant a lot. Wait a few minutes and try again.', true);
export const geocodeLimit = limiter(5, 60, 'Too many address searches. Wait a moment and try again.', true);
