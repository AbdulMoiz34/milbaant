import type { Request, Response } from 'express';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { BRAND, ROLES, USER_STATUSES, categorySchema, serviceAreaSchema, settingsSchema, userRoleSchema, userStatusSchema, type SystemStatus } from '@milbaant/shared';
import { adminInsights } from '../ai/assist';
import { env } from '../config/env';
import { actorOf } from '../middleware/auth';
import { createResetLink } from '../services/accounts';
import * as admin from '../services/admin';
import * as cat from '../services/catalog';
import { getSettings, updateSettings } from '../services/settings';
import { adminOverview, adminReport } from '../services/stats';
import { badRequest } from '../utils/errors';
import { body, defined, paging, param, query, search } from './helpers';

export async function overview(_req: Request, res: Response) {
  res.json(await adminOverview());
}
export async function insights(_req: Request, res: Response) {
  res.json(await adminInsights());
}

const userList = z.object({ role: z.enum(ROLES).optional(), status: z.enum(USER_STATUSES).optional(), search, ...paging });
export async function users(req: Request, res: Response) {
  res.json(await admin.listUsers(defined(query(req, userList))));
}
export async function user(req: Request, res: Response) {
  res.json(await admin.getUser(param(req)));
}
export async function userStatus(req: Request, res: Response) {
  const input = body(req, userStatusSchema);
  res.json(await admin.setUserStatus(actorOf(req), param(req), input.status, input.reason));
}
export async function userRole(req: Request, res: Response) {
  res.json(await admin.setUserRole(actorOf(req), param(req), body(req, userRoleSchema).role));
}
export async function resetLink(req: Request, res: Response) {
  res.status(201).json(await createResetLink(actorOf(req), param(req)));
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date');
/** Whole days in the platform's own time zone. */
function dateRange(req: Request): { from: Date; to: Date } {
  const q = query(req, z.object({ from: day.optional(), to: day.optional() }));
  const to = (q.to ? DateTime.fromISO(q.to, { zone: BRAND.timeZone }) : DateTime.now().setZone(BRAND.timeZone)).endOf('day');
  const from = (q.from ? DateTime.fromISO(q.from, { zone: BRAND.timeZone }) : to.minus({ days: 29 })).startOf('day');
  if (from > to) throw badRequest('The start date must be before the end date');
  if (to.diff(from, 'days').days > 400) throw badRequest('Choose a period of up to 13 months');
  return { from: from.toJSDate(), to: to.toJSDate() };
}
export async function reports(req: Request, res: Response) {
  const { from, to } = dateRange(req);
  res.json(await adminReport(from, to));
}
export async function exportReport(req: Request, res: Response) {
  const { from, to } = dateRange(req);
  const kind = z.enum(['donations', 'requests', 'deliveries']).parse(req.params.kind);
  const file = await admin.exportCsv(actorOf(req), kind, from, to);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${kind}-${DateTime.fromJSDate(from).toISODate()}-to-${DateTime.fromJSDate(to).toISODate()}.csv"`);
  res.send(file);
}

const auditList = z.object({
  action: z.string().trim().max(40).optional().transform((v) => v || undefined),
  entityType: z.string().trim().max(30).optional().transform((v) => v || undefined),
  from: day.optional().transform((v) => (v ? DateTime.fromISO(v, { zone: BRAND.timeZone }).startOf('day').toJSDate() : undefined)),
  to: day.optional().transform((v) => (v ? DateTime.fromISO(v, { zone: BRAND.timeZone }).endOf('day').toJSDate() : undefined)),
  search,
  ...paging,
});
export async function auditLogs(req: Request, res: Response) {
  res.json(await admin.listAuditLogs(defined(query(req, auditList))));
}

export async function settings(_req: Request, res: Response) {
  res.json(await getSettings());
}
export function system(_req: Request, res: Response) {
  res.json({
    ai: { connected: env.aiEnabled, model: env.aiEnabled ? env.GEMINI_MODEL : null },
    storage: env.STORAGE_PROVIDER,
    addressSearch: env.GEOCODER !== 'off',
    database: env.MONGODB_URI ? 'external' : 'local',
    demoMode: env.demoMode,
  } satisfies SystemStatus);
}
export async function saveSettings(req: Request, res: Response) {
  res.json(await updateSettings(actorOf(req), body(req, settingsSchema)));
}

export async function categories(_req: Request, res: Response) {
  res.json([...(await cat.catalog()).categories.values()].map(cat.presentCategory));
}
export async function createCategory(req: Request, res: Response) {
  res.status(201).json(await cat.saveCategory(actorOf(req), null, body(req, categorySchema)));
}
export async function updateCategory(req: Request, res: Response) {
  res.json(await cat.saveCategory(actorOf(req), param(req), body(req, categorySchema)));
}
export async function deleteCategory(req: Request, res: Response) {
  await cat.deleteCategory(actorOf(req), param(req));
  res.status(204).end();
}
export async function areas(_req: Request, res: Response) {
  res.json([...(await cat.catalog()).areas.values()].map(cat.presentArea));
}
export async function createArea(req: Request, res: Response) {
  res.status(201).json(await cat.saveArea(actorOf(req), null, body(req, serviceAreaSchema)));
}
export async function updateArea(req: Request, res: Response) {
  res.json(await cat.saveArea(actorOf(req), param(req), body(req, serviceAreaSchema)));
}
export async function deleteArea(req: Request, res: Response) {
  await cat.deleteArea(actorOf(req), param(req));
  res.status(204).end();
}
