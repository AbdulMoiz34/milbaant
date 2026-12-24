import { z } from 'zod';
import type { CategoryDTO, ServiceAreaDTO, categorySchema, serviceAreaSchema } from '@milbaant/shared';
import type { Actor } from '../middleware/auth';
import { BeneficiaryRequest, Category, Donation, NgoProfile, ServiceArea, type CategoryDoc, type ServiceAreaDoc } from '../models';
import { badRequest, conflict, notFound } from '../utils/errors';
import { toLatLng, toPoint } from '../utils/misc';
import { runWorkflow } from './workflow';

/** Categories and areas are small and read on nearly every request, so they are kept in memory briefly. */
interface Catalog {
  categories: Map<string, CategoryDoc>;
  areas: Map<string, ServiceAreaDoc>;
  at: number;
}
const TTL = 15_000;
let cached: Catalog | null = null;

export async function catalog(): Promise<Catalog> {
  if (cached && Date.now() - cached.at < TTL) return cached;
  const [categories, areas] = await Promise.all([
    Category.find().sort({ order: 1, name: 1 }).lean<CategoryDoc[]>(),
    ServiceArea.find().sort({ city: 1, name: 1 }).lean<ServiceAreaDoc[]>(),
  ]);
  cached = {
    categories: new Map(categories.map((c) => [String(c._id), c])),
    areas: new Map(areas.map((a) => [String(a._id), a])),
    at: Date.now(),
  };
  return cached;
}
export const clearCatalogCache = () => {
  cached = null;
};

export async function activeCategory(id: string): Promise<CategoryDoc> {
  const category = (await catalog()).categories.get(String(id));
  if (!category?.active) throw badRequest('Choose a category from the list', { category: 'Choose a category from the list' });
  return category;
}
export async function activeArea(id: string, field = 'area'): Promise<ServiceAreaDoc> {
  const area = (await catalog()).areas.get(String(id));
  if (!area?.active) throw badRequest('Choose an area from the list', { [field]: 'Choose an area from the list' });
  return area;
}
export async function activeAreas(ids: string[]): Promise<ServiceAreaDoc[]> {
  return Promise.all([...new Set(ids)].map((id) => activeArea(id, 'serviceAreas')));
}

export const presentCategory = (c: CategoryDoc): CategoryDTO => ({
  id: String(c._id),
  name: c.name,
  slug: c.slug,
  group: c.group,
  ...(c.description ? { description: c.description } : {}),
  icon: c.icon,
  requiresExpiry: c.requiresExpiry,
  requiresPreparedAt: c.requiresPreparedAt,
  defaultUnit: c.defaultUnit,
  active: c.active,
});
export const presentArea = (a: ServiceAreaDoc): ServiceAreaDTO => ({
  id: String(a._id),
  name: a.name,
  slug: a.slug,
  city: a.city,
  center: toLatLng(a.center)!,
  radiusKm: a.radiusKm,
  aliases: a.aliases,
  active: a.active,
});

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || `item-${Date.now()}`;

async function freeSlug(base: string, taken: (slug: string) => Promise<unknown>): Promise<string> {
  let slug = base;
  for (let i = 2; await taken(slug); i++) slug = `${base}-${i}`;
  return slug;
}

export async function saveCategory(actor: Actor, id: string | null, input: z.output<typeof categorySchema>): Promise<CategoryDTO> {
  const doc = await runWorkflow(actor, async (fx) => {
    let saved: CategoryDoc | null;
    if (id) {
      saved = await Category.findByIdAndUpdate(id, { $set: input }, { returnDocument: 'after' }).lean<CategoryDoc>();
      if (!saved) throw notFound('This category');
    } else {
      const slug = await freeSlug(slugify(input.name), (s) => Category.exists({ slug: s }));
      saved = (await Category.create([{ ...input, slug }]))[0]!.toObject() as CategoryDoc;
    }
    await fx.audit(id ? 'category.updated' : 'category.created', { type: 'category', id: saved._id, label: saved.name });
    return saved;
  });
  clearCatalogCache();
  return presentCategory(doc);
}

export async function saveArea(actor: Actor, id: string | null, input: z.output<typeof serviceAreaSchema>): Promise<ServiceAreaDTO> {
  const doc = await runWorkflow(actor, async (fx) => {
    const data = { ...input, center: toPoint(input.center) };
    let saved: ServiceAreaDoc | null;
    if (id) {
      saved = await ServiceArea.findByIdAndUpdate(id, { $set: data }, { returnDocument: 'after' }).lean<ServiceAreaDoc>();
      if (!saved) throw notFound('This area');
    } else {
      const slug = await freeSlug(slugify(input.name), (s) => ServiceArea.exists({ slug: s }));
      saved = (await ServiceArea.create([{ ...data, slug }]))[0]!.toObject() as ServiceAreaDoc;
    }
    await fx.audit(id ? 'area.updated' : 'area.created', { type: 'area', id: saved._id, label: saved.name });
    return saved;
  });
  clearCatalogCache();
  return presentArea(doc);
}

/** Items already used in records are switched off instead of deleted, so history stays readable. */
export async function deleteCategory(actor: Actor, id: string): Promise<void> {
  if ((await Donation.exists({ category: id })) || (await BeneficiaryRequest.exists({ category: id }))) {
    throw conflict('This category is used by donations or requests. Switch it off instead.');
  }
  await runWorkflow(actor, async (fx) => {
    const removed = await Category.findByIdAndDelete(id).lean<CategoryDoc>();
    if (!removed) throw notFound('This category');
    await fx.audit('category.deleted', { type: 'category', id: removed._id, label: removed.name });
  });
  clearCatalogCache();
}
export async function deleteArea(actor: Actor, id: string): Promise<void> {
  const used =
    (await Donation.exists({ 'pickup.area': id })) ||
    (await BeneficiaryRequest.exists({ area: id })) ||
    (await NgoProfile.exists({ serviceAreas: id }));
  if (used) throw conflict('This area is in use. Switch it off instead.');
  await runWorkflow(actor, async (fx) => {
    const removed = await ServiceArea.findByIdAndDelete(id).lean<ServiceAreaDoc>();
    if (!removed) throw notFound('This area');
    await fx.audit('area.deleted', { type: 'area', id: removed._id, label: removed.name });
  });
  clearCatalogCache();
}
