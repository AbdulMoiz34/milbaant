import type { RuleError } from '@milbaant/shared';

/** An error with a message that is safe and useful to show to the person using the app. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, fields?: Record<string, string>) => new AppError(400, 'invalid_input', message, fields);
export const unauthorized = (message = 'Sign in to continue') => new AppError(401, 'unauthorized', message);
export const forbidden = (message = 'You do not have access to this') => new AppError(403, 'forbidden', message);
export const notFound = (what = 'This item') => new AppError(404, 'not_found', `${what} was not found`);
export const conflict = (message: string) => new AppError(409, 'conflict', message);
export const unavailable = (message: string) => new AppError(503, 'unavailable', message);

export function ruleViolation(errors: RuleError[]): AppError {
  const fields: Record<string, string> = {};
  for (const e of errors) fields[e.path] ??= e.message;
  return badRequest(errors[0]?.message ?? 'Check the highlighted fields', fields);
}
