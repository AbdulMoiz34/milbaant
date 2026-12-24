import type { Request } from 'express';
import { z } from 'zod';
import { objectIdSchema } from '@milbaant/shared';

export const body = <T extends z.ZodType>(req: Request, schema: T): z.output<T> => schema.parse(req.body ?? {});
export const query = <T extends z.ZodType>(req: Request, schema: T): z.output<T> => schema.parse(req.query);
export const param = (req: Request, name = 'id'): string => objectIdSchema.parse(req.params[name]);
export const meta = (req: Request) => ({ ip: req.ip ?? null, userAgent: req.headers['user-agent']?.slice(0, 200) ?? null });

export const paging = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};
export const idFilter = objectIdSchema.optional();
export const search = z.string().trim().max(80).optional().transform((v) => v || undefined);
/** Accepts "a,b" or repeated parameters. */
export const oneOrMore = <T extends string>(values: readonly [T, ...T[]] | readonly T[]) =>
  z
    .preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.enum(values as [T, ...T[]])).optional())
    .transform((v) => (v?.length ? v : undefined));

/** Removes undefined keys, which keeps exact optional types and Mongo filters clean. */
export function defined<T extends Record<string, unknown>>(value: T): { [K in keyof T as undefined extends T[K] ? never : K]: T[K] } & { [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as never;
}
