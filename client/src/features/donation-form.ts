/** Everything the donation form knows, kept apart from how it looks. */
import {
  CONDITIONS_BY_GROUP,
  donationInputSchema,
  donationRuleErrors,
  type CategoryDTO,
  type Condition,
  type DonationDTO,
  type DonationInput,
  type LatLng,
  type MeDTO,
  type PublicMeta,
  type Unit,
  type VoiceParseResult,
} from '@milbaant/shared';
import type { PhotoItem } from '@/components/domain/photos';
import { mediaUrl } from '@/lib/api';
import { fromLocalInput, toLocalInput } from '@/lib/format';

export interface DonationForm {
  title: string;
  category: string;
  amount: string;
  unit: Unit;
  boxes: string;
  servings: string;
  condition: Condition | '';
  preparedAt: string;
  safeUntil: string;
  description: string;
  address: string;
  area: string;
  location: LatLng | null;
  windowStart: string;
  windowEnd: string;
  contactPhone: string;
  instructions: string;
}
export type FormKey = keyof DonationForm;
/** The words a value came from, shown under the field so the donor can check it. */
export type Evidence = Partial<Record<FormKey, { said?: string; check?: boolean; note?: string }>>;
export type FormErrors = Partial<Record<FormKey | 'photos' | 'form', string>>;

export function emptyForm(me: MeDTO): DonationForm {
  return {
    title: '',
    category: '',
    amount: '',
    unit: 'boxes',
    boxes: '',
    servings: '',
    condition: '',
    preparedAt: '',
    safeUntil: '',
    description: '',
    address: me.donor?.address ?? '',
    area: me.donor?.area?.id ?? '',
    location: me.donor?.location ?? null,
    windowStart: toLocalInput(new Date().toISOString()),
    windowEnd: '',
    contactPhone: me.phone,
    instructions: '',
  };
}

export function formFromDonation(d: DonationDTO): DonationForm {
  return {
    title: d.title,
    category: d.category.id,
    amount: String(d.quantity.amount),
    unit: d.quantity.unit,
    boxes: d.boxes ? String(d.boxes) : '',
    servings: d.servings ? String(d.servings) : '',
    condition: d.condition,
    preparedAt: toLocalInput(d.preparedAt),
    safeUntil: toLocalInput(d.safeUntil),
    description: d.description ?? '',
    address: d.pickup.address ?? '',
    area: d.pickup.area.id,
    location: d.pickup.exactLocation ? d.pickup.location : null,
    windowStart: toLocalInput(d.pickup.windowStart),
    windowEnd: toLocalInput(d.pickup.windowEnd),
    contactPhone: d.pickup.contactPhone ?? '',
    instructions: d.pickup.instructions ?? '',
  };
}
export const photosFromDonation = (d: DonationDTO): PhotoItem[] => d.images.map((image) => ({ key: image.id, preview: mediaUrl(image.url), image }));

/** Fills the form with what was said. Fields that were not mentioned stay as they are. */
export function applyDraft(form: DonationForm, result: VoiceParseResult, meta: PublicMeta): { form: DonationForm; evidence: Evidence } {
  const next = { ...form };
  const evidence: Evidence = {};
  const { draft } = result;
  const note = (key: FormKey, f: { evidence: string | null; confidence: string; note?: string; value: unknown }) => {
    if (f.value === null && !f.note) return;
    evidence[key] = { ...(f.evidence && f.value !== null ? { said: f.evidence } : {}), ...(f.confidence === 'check' ? { check: true } : {}), ...(f.note ? { note: f.note } : {}) };
  };
  if (draft.itemName.value) next.title = draft.itemName.value;
  note('title', draft.itemName);
  const category = meta.categories.find((c) => c.slug === draft.categorySlug.value);
  if (category) {
    next.category = category.id;
    if (draft.categorySlug.confidence === 'check') evidence.category = { check: true };
    if (!draft.quantity.value) next.unit = category.defaultUnit;
  }
  if (draft.quantity.value) {
    next.amount = String(draft.quantity.value.amount);
    next.unit = draft.quantity.value.unit;
  }
  note('amount', draft.quantity);
  if (draft.boxes.value && next.unit !== 'boxes') next.boxes = String(draft.boxes.value);
  if (draft.servings.value) next.servings = String(draft.servings.value);
  if (draft.condition.value) next.condition = draft.condition.value;
  note('condition', draft.condition);
  if (draft.preparedAt.value) next.preparedAt = toLocalInput(draft.preparedAt.value);
  note('preparedAt', draft.preparedAt);
  if (draft.safeUntil.value) next.safeUntil = toLocalInput(draft.safeUntil.value);
  note('safeUntil', draft.safeUntil);
  if (draft.pickupAddress.value) {
    next.address = draft.pickupAddress.value;
    // A new address makes the saved pin wrong.
    next.location = null;
  }
  note('address', draft.pickupAddress);
  const area = meta.serviceAreas.find((a) => a.slug === draft.areaSlug.value);
  if (area) next.area = area.id;
  else if (draft.pickupAddress.value) next.area = '';
  if (draft.pickupStart.value) next.windowStart = toLocalInput(draft.pickupStart.value);
  if (draft.pickupBy.value) next.windowEnd = toLocalInput(draft.pickupBy.value);
  note('windowEnd', draft.pickupBy);
  return { form: next, evidence };
}

export const conditionsFor = (category: CategoryDTO | undefined): Condition[] => (category ? CONDITIONS_BY_GROUP[category.group] : CONDITIONS_BY_GROUP.food);

const optionalNumber = (v: string) => (v.trim() === '' ? null : Number(v));

const FIELD_OF: Record<string, FormKey> = {
  'quantity.amount': 'amount',
  quantity: 'amount',
  'quantity.unit': 'unit',
  'pickup.address': 'address',
  'pickup.area': 'area',
  'pickup.windowStart': 'windowStart',
  'pickup.windowEnd': 'windowEnd',
  'pickup.contactPhone': 'contactPhone',
  'pickup.instructions': 'instructions',
  'pickup.location': 'address',
};
export function toFormErrors(fields: Record<string, string>): FormErrors {
  const errors: FormErrors = {};
  for (const [path, message] of Object.entries(fields)) {
    if (path === 'imageIds') errors.photos ??= message;
    else if (path === 'confirmed') continue;
    else errors[FIELD_OF[path] ?? (path as FormKey)] ??= message;
  }
  return errors;
}

type Source = { source: DonationInput['source']; transcript?: string | undefined };
/** Checks the form with the same rules as the API and returns either the request or the errors. */
export function buildDonation(form: DonationForm, photos: PhotoItem[], category: CategoryDTO | undefined, origin: Source): { input: DonationInput; errors: null } | { input: null; errors: FormErrors } {
  const raw = {
    title: form.title,
    ...(form.description.trim() ? { description: form.description } : {}),
    category: form.category,
    quantity: { amount: form.amount.trim() === '' ? undefined : Number(form.amount), unit: form.unit },
    boxes: form.unit === 'boxes' ? null : optionalNumber(form.boxes),
    servings: optionalNumber(form.servings),
    condition: form.condition || undefined,
    preparedAt: category?.group === 'essentials' ? null : fromLocalInput(form.preparedAt),
    safeUntil: category?.group === 'essentials' ? null : fromLocalInput(form.safeUntil),
    pickup: {
      address: form.address,
      area: form.area,
      location: form.location,
      windowStart: fromLocalInput(form.windowStart) ?? undefined,
      windowEnd: fromLocalInput(form.windowEnd) ?? undefined,
      contactPhone: form.contactPhone.trim() || null,
      ...(form.instructions.trim() ? { instructions: form.instructions } : {}),
    },
    source: origin.source,
    ...(origin.transcript ? { transcript: origin.transcript } : {}),
    imageIds: photos.flatMap((p) => (p.image ? [p.image.id] : [])),
    confirmed: true as const,
  };
  const parsed = donationInputSchema.safeParse(raw);
  const errors: FormErrors = parsed.success ? {} : toFormErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join('.'), i.message]).reverse()));
  if (category) {
    for (const e of donationRuleErrors({ condition: form.condition || null, preparedAt: raw.preparedAt, safeUntil: raw.safeUntil, windowStart: raw.pickup.windowStart ?? null, windowEnd: raw.pickup.windowEnd ?? null }, category)) {
      errors[FIELD_OF[e.path] ?? (e.path as FormKey)] ??= e.message;
    }
  }
  if (photos.some((p) => p.failed)) errors.photos = 'One photo did not upload. Try it again or remove it.';
  else if (photos.some((p) => !p.image)) errors.photos = 'Wait a moment, a photo is still uploading.';
  return parsed.success && Object.keys(errors).length === 0 ? { input: parsed.data, errors: null } : { input: null, errors };
}
