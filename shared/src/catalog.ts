/** Units, conditions and other fixed vocabularies. Categories and areas live in the database. */

export const UNITS = ['boxes', 'packs', 'meals', 'kg', 'litres', 'bags', 'trays', 'pieces', 'pots'] as const;
export type Unit = (typeof UNITS)[number];

export const UNIT_LABEL: Record<Unit, { one: string; many: string; decimals: boolean }> = {
  boxes: { one: 'box', many: 'boxes', decimals: false },
  packs: { one: 'pack', many: 'packs', decimals: false },
  meals: { one: 'meal', many: 'meals', decimals: false },
  kg: { one: 'kg', many: 'kg', decimals: true },
  litres: { one: 'litre', many: 'litres', decimals: true },
  bags: { one: 'bag', many: 'bags', decimals: false },
  trays: { one: 'tray', many: 'trays', decimals: false },
  pieces: { one: 'piece', many: 'pieces', decimals: false },
  pots: { one: 'pot (daig)', many: 'pots (daig)', decimals: false },
};

export function formatQuantity(amount: number, unit: Unit): string {
  const rounded = Math.round(amount * 100) / 100;
  const label = UNIT_LABEL[unit];
  return `${rounded.toLocaleString('en')} ${rounded === 1 ? label.one : label.many}`;
}

export const CONDITIONS = [
  'freshly_prepared',
  'refrigerated',
  'frozen',
  'sealed',
  'fresh_produce',
  'new',
  'good_used',
] as const;
export type Condition = (typeof CONDITIONS)[number];

export const CONDITION_LABEL: Record<Condition, string> = {
  freshly_prepared: 'Freshly prepared',
  refrigerated: 'Refrigerated',
  frozen: 'Frozen',
  sealed: 'Sealed or packaged',
  fresh_produce: 'Fresh produce',
  new: 'New, unused',
  good_used: 'Used, in good condition',
};

export const CATEGORY_GROUPS = ['food', 'essentials'] as const;
export type CategoryGroup = (typeof CATEGORY_GROUPS)[number];
export const CONDITIONS_BY_GROUP: Record<CategoryGroup, Condition[]> = {
  food: ['freshly_prepared', 'refrigerated', 'frozen', 'sealed', 'fresh_produce'],
  essentials: ['new', 'sealed', 'good_used'],
};

export const DONOR_TYPES = ['individual', 'restaurant', 'caterer', 'marriage_hall', 'grocery', 'company'] as const;
export type DonorType = (typeof DONOR_TYPES)[number];
export const DONOR_TYPE_LABEL: Record<DonorType, string> = {
  individual: 'Individual or family',
  restaurant: 'Restaurant or bakery',
  caterer: 'Caterer',
  marriage_hall: 'Marriage hall or event venue',
  grocery: 'Grocery store or wholesaler',
  company: 'Company or office',
};

export const VEHICLES = ['motorbike', 'car', 'rickshaw', 'van', 'bicycle', 'on_foot'] as const;
export type Vehicle = (typeof VEHICLES)[number];
export const VEHICLE_LABEL: Record<Vehicle, string> = {
  motorbike: 'Motorbike',
  car: 'Car',
  rickshaw: 'Rickshaw',
  van: 'Van or pickup',
  bicycle: 'Bicycle',
  on_foot: 'On foot',
};

/** "by car", "on foot" */
export const travelsBy = (v: Vehicle) => (v === 'on_foot' ? 'on foot' : `by ${VEHICLE_LABEL[v].toLowerCase()}`);

export const REQUEST_URGENCIES = ['today', 'this_week', 'flexible'] as const;
export type RequestUrgency = (typeof REQUEST_URGENCIES)[number];
export const REQUEST_URGENCY_LABEL: Record<RequestUrgency, string> = {
  today: 'Today',
  this_week: 'This week',
  flexible: 'No hurry',
};

export const COMPLAINT_TYPES = [
  'missing_items',
  'wrong_items',
  'food_quality',
  'delivery_problem',
  'behaviour',
  'other',
] as const;
export type ComplaintType = (typeof COMPLAINT_TYPES)[number];
export const COMPLAINT_TYPE_LABEL: Record<ComplaintType, string> = {
  missing_items: 'Missing items',
  wrong_items: 'Wrong items',
  food_quality: 'Food quality or safety',
  delivery_problem: 'Pickup or delivery problem',
  behaviour: 'Behaviour of a person',
  other: 'Something else',
};

export const FAILURE_REASONS = [
  'donor_unavailable',
  'food_unsafe',
  'recipient_unavailable',
  'address_not_found',
  'vehicle_problem',
  'other',
] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];
export const FAILURE_REASON_LABEL: Record<FailureReason, string> = {
  donor_unavailable: 'Donor was not available',
  food_unsafe: 'Food is not safe to deliver',
  recipient_unavailable: 'Nobody was there to receive it',
  address_not_found: 'Could not find the address',
  vehicle_problem: 'Vehicle problem',
  other: 'Something else',
};

export const DOCUMENT_TYPES = [
  'registration_certificate',
  'tax_exemption',
  'representative_id',
  'volunteer_id',
  'driving_licence',
  'other',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
export const DOCUMENT_TYPE_LABEL: Record<DocumentType, string> = {
  registration_certificate: 'Registration certificate',
  tax_exemption: 'Tax exemption certificate',
  representative_id: 'ID of the authorised representative',
  volunteer_id: 'Identity document',
  driving_licence: 'Driving licence',
  other: 'Other document',
};

export type Urgency = 'critical' | 'soon' | 'normal';

/** How soon must this donation move? Uses the earlier of the pickup deadline and the safe-until time. */
export function donationUrgency(
  deadlines: { safeUntil?: string | Date | null; pickupBy?: string | Date | null },
  now: Date = new Date(),
): Urgency {
  const times = [deadlines.safeUntil, deadlines.pickupBy]
    .filter((t): t is string | Date => Boolean(t))
    .map((t) => new Date(t).getTime());
  if (times.length === 0) return 'normal';
  const hours = (Math.min(...times) - now.getTime()) / 3_600_000;
  if (hours <= 2) return 'critical';
  if (hours <= 6) return 'soon';
  return 'normal';
}

export interface CategorySeed {
  slug: string;
  name: string;
  group: CategoryGroup;
  description: string;
  icon: string;
  requiresExpiry: boolean;
  requiresPreparedAt: boolean;
  defaultUnit: Unit;
}

/** Starter categories. Admins can add, edit or switch them off in the app. */
export const DEFAULT_CATEGORIES: CategorySeed[] = [
  { slug: 'cooked-meals', name: 'Cooked meals', group: 'food', description: 'Biryani, curry, roti, lunch boxes', icon: 'soup', requiresExpiry: true, requiresPreparedAt: true, defaultUnit: 'boxes' },
  { slug: 'bakery', name: 'Bread and bakery', group: 'food', description: 'Bread, buns, cakes, biscuits', icon: 'croissant', requiresExpiry: true, requiresPreparedAt: false, defaultUnit: 'packs' },
  { slug: 'fruit-vegetables', name: 'Fruit and vegetables', group: 'food', description: 'Fresh fruit and vegetables', icon: 'apple', requiresExpiry: true, requiresPreparedAt: false, defaultUnit: 'kg' },
  { slug: 'groceries', name: 'Dry groceries and rations', group: 'food', description: 'Flour, rice, lentils, oil, ration bags', icon: 'wheat', requiresExpiry: true, requiresPreparedAt: false, defaultUnit: 'bags' },
  { slug: 'dairy-drinks', name: 'Milk and drinks', group: 'food', description: 'Milk, yogurt, juice, bottled water', icon: 'milk', requiresExpiry: true, requiresPreparedAt: false, defaultUnit: 'litres' },
  { slug: 'clothing-bedding', name: 'Clothing and bedding', group: 'essentials', description: 'Clothes, blankets, quilts, shoes', icon: 'shirt', requiresExpiry: false, requiresPreparedAt: false, defaultUnit: 'pieces' },
  { slug: 'hygiene-baby', name: 'Hygiene and baby care', group: 'essentials', description: 'Soap, sanitary pads, diapers', icon: 'baby', requiresExpiry: false, requiresPreparedAt: false, defaultUnit: 'packs' },
  { slug: 'school-supplies', name: 'School supplies', group: 'essentials', description: 'Books, notebooks, school bags', icon: 'backpack', requiresExpiry: false, requiresPreparedAt: false, defaultUnit: 'pieces' },
];
