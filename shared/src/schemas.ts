import { z } from 'zod';
import {
  CATEGORY_GROUPS,
  COMPLAINT_TYPES,
  CONDITIONS,
  CONDITIONS_BY_GROUP,
  DOCUMENT_TYPES,
  DONOR_TYPES,
  FAILURE_REASONS,
  REQUEST_URGENCIES,
  UNITS,
  UNIT_LABEL,
  VEHICLES,
  type CategoryGroup,
} from './catalog';
import { ROLES } from './roles';
import { ASSIGNMENT_STATUSES, AVAILABILITIES, COMPLAINT_STATUSES } from './status';

/* ------------------------------------------------------------------ Building blocks */

const text = (min: number, max: number, empty: string) =>
  z.string().trim().min(min, empty).max(max, `Use ${max} characters or fewer`);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .optional()
    .transform((v) => (v ? v : undefined));

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Choose an option from the list');
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[\d\s()-]{7,20}$/, 'Enter a phone number, for example 0300 1234567');
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter an email address, for example name@example.com'));
export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use 72 characters or fewer')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/\d/, 'Include at least one number');
export const latLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
const isoDate = z.iso.datetime({ offset: true, error: 'Choose a date and time' });

export const quantitySchema = z
  .object({
    amount: z.number({ error: 'Enter a quantity' }).positive('Enter a quantity above 0').max(100_000, 'That is too large'),
    unit: z.enum(UNITS),
  })
  .refine((q) => UNIT_LABEL[q.unit].decimals || Number.isInteger(q.amount), {
    path: ['amount'],
    message: 'Use a whole number',
  });

/* ------------------------------------------------------------------ Accounts */

const account = {
  name: text(2, 80, 'Enter your full name'),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
};

export const registerSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('donor'),
    ...account,
    donorType: z.enum(DONOR_TYPES),
    organizationName: optionalText(120),
    address: optionalText(200),
    area: objectIdSchema.optional(),
  }),
  z.object({
    role: z.literal('ngo'),
    ...account,
    organizationName: text(2, 120, 'Enter the organisation name'),
    registrationNumber: text(2, 60, 'Enter the registration number'),
    description: optionalText(600),
    address: text(5, 200, 'Enter the office address'),
    serviceAreas: z.array(objectIdSchema).min(1, 'Choose at least one service area').max(40),
  }),
  z.object({
    role: z.literal('volunteer'),
    ...account,
    vehicle: z.enum(VEHICLES),
    serviceAreas: z.array(objectIdSchema).min(1, 'Choose at least one area').max(40),
    ngo: objectIdSchema.optional(),
  }),
  z.object({
    role: z.literal('beneficiary'),
    ...account,
    householdSize: z.number({ error: 'Enter how many people live with you' }).int().min(1, 'At least 1 person').max(100),
    address: text(5, 200, 'Enter your address'),
    area: objectIdSchema,
  }),
]);
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password').max(200),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password').max(200),
  newPassword: passwordSchema,
});
export const setPasswordSchema = z.object({ password: passwordSchema });
export const acceptInviteSchema = z.object({
  name: account.name,
  phone: phoneSchema,
  password: passwordSchema,
});

export const updateAccountSchema = z.object({
  name: account.name.optional(),
  phone: phoneSchema.optional(),
});

export const donorProfileSchema = z.object({
  donorType: z.enum(DONOR_TYPES).optional(),
  organizationName: optionalText(120),
  address: optionalText(200),
  area: objectIdSchema.nullish(),
  location: latLngSchema.nullish(),
});

export const ngoProfileSchema = z.object({
  organizationName: text(2, 120, 'Enter the organisation name').optional(),
  registrationNumber: text(2, 60, 'Enter the registration number').optional(),
  description: optionalText(600),
  phone: phoneSchema.optional(),
  address: text(5, 200, 'Enter the office address').optional(),
  location: latLngSchema.nullish(),
  serviceAreas: z.array(objectIdSchema).min(1, 'Choose at least one service area').max(40).optional(),
  categories: z.array(objectIdSchema).max(40).optional(),
});

export const volunteerProfileSchema = z.object({
  vehicle: z.enum(VEHICLES).optional(),
  serviceAreas: z.array(objectIdSchema).min(1, 'Choose at least one area').max(40).optional(),
  about: optionalText(400),
});
export const availabilitySchema = z.object({ availability: z.enum(AVAILABILITIES) });

export const beneficiaryProfileSchema = z.object({
  householdSize: z.number().int().min(1).max(100).optional(),
  address: text(5, 200, 'Enter your address').optional(),
  area: objectIdSchema.optional(),
  location: latLngSchema.nullish(),
});

export const inviteMemberSchema = z.object({
  email: emailSchema,
  title: optionalText(60),
});

/* ------------------------------------------------------------------ Donations */

export const donationInputSchema = z.object({
  title: text(3, 100, 'What are you donating?'),
  description: optionalText(600),
  category: objectIdSchema,
  quantity: quantitySchema,
  boxes: z.number().int().min(1).max(100_000).nullish(),
  servings: z.number().int().min(1).max(100_000).nullish(),
  condition: z.enum(CONDITIONS, { error: 'Choose the condition' }),
  preparedAt: isoDate.nullish(),
  safeUntil: isoDate.nullish(),
  pickup: z.object({
    address: text(5, 200, 'Enter the pickup address'),
    area: objectIdSchema,
    location: latLngSchema.nullish(),
    windowStart: isoDate,
    windowEnd: isoDate,
    contactPhone: phoneSchema.nullish(),
    instructions: optionalText(300),
  }),
  source: z.enum(['voice', 'text', 'form']),
  transcript: optionalText(2000),
  imageIds: z.array(objectIdSchema).max(10).default([]),
  /** The API refuses to publish unless the donor has reviewed and confirmed the details. */
  confirmed: z.literal(true, { error: 'Check the details and confirm before posting' }),
});
export type DonationInput = z.infer<typeof donationInputSchema>;
export type DonationFormInput = z.input<typeof donationInputSchema>;

export const donationUpdateSchema = donationInputSchema
  .omit({ source: true, transcript: true, confirmed: true })
  .partial();
export type DonationUpdate = z.infer<typeof donationUpdateSchema>;

export interface RuleError {
  path: string;
  message: string;
}
export interface DonationRuleInput {
  condition?: string | null;
  preparedAt?: string | Date | null;
  safeUntil?: string | Date | null;
  windowStart?: string | Date | null;
  windowEnd?: string | Date | null;
}
export interface CategoryRules {
  group: CategoryGroup;
  requiresExpiry: boolean;
  requiresPreparedAt: boolean;
}

/** Food safety and timing rules shared by the donation form and the API. */
export function donationRuleErrors(input: DonationRuleInput, category: CategoryRules, now = new Date()): RuleError[] {
  const errors: RuleError[] = [];
  const at = (v?: string | Date | null) => (v ? new Date(v).getTime() : null);
  const prepared = at(input.preparedAt);
  const safe = at(input.safeUntil);
  const start = at(input.windowStart);
  const end = at(input.windowEnd);
  const current = now.getTime();

  if (input.condition && !(CONDITIONS_BY_GROUP[category.group] as string[]).includes(input.condition)) {
    errors.push({ path: 'condition', message: 'This condition does not fit the category' });
  }
  if (category.requiresPreparedAt && prepared === null) {
    errors.push({ path: 'preparedAt', message: 'When was the food prepared?' });
  }
  if (category.requiresExpiry && safe === null) {
    errors.push({ path: 'safeUntil', message: 'Until when is it safe to eat?' });
  }
  if (safe !== null && safe <= current) {
    errors.push({ path: 'safeUntil', message: 'This time has already passed, so the food cannot be donated' });
  }
  if (prepared !== null && safe !== null && prepared >= safe) {
    errors.push({ path: 'safeUntil', message: 'Must be later than the preparation time' });
  }
  if (prepared !== null && prepared > current + 24 * 3_600_000) {
    errors.push({ path: 'preparedAt', message: 'Post this closer to the time it will be ready' });
  }
  if (end !== null && end <= current) {
    errors.push({ path: 'pickup.windowEnd', message: 'The pickup deadline has already passed' });
  }
  if (start !== null && end !== null && end <= start) {
    errors.push({ path: 'pickup.windowEnd', message: 'The deadline must be after the start time' });
  }
  if (safe !== null && end !== null && end > safe) {
    errors.push({ path: 'pickup.windowEnd', message: 'Pickup must finish before the safe-until time' });
  }
  return errors;
}

export const rejectDonationSchema = z.object({ reason: text(3, 300, 'Tell us why') });
export const cancelSchema = z.object({ reason: text(3, 300, 'Tell us why') });
export const infoRequestSchema = z.object({ question: text(5, 300, 'Write your question') });
export const infoAnswerSchema = z.object({ answer: text(1, 500, 'Write an answer') });

/* ------------------------------------------------------------------ Beneficiary requests */

export const requestInputSchema = z.object({
  category: objectIdSchema,
  items: text(2, 200, 'What do you need?'),
  quantity: quantitySchema,
  people: z.number({ error: 'Enter how many people this is for' }).int().min(1, 'At least 1 person').max(500),
  urgency: z.enum(REQUEST_URGENCIES),
  address: text(5, 200, 'Enter the delivery address'),
  area: objectIdSchema,
  location: latLngSchema.nullish(),
  notes: optionalText(400),
});
export type RequestInput = z.infer<typeof requestInputSchema>;

/** NGOs move a request through review. Other statuses follow from deliveries. */
export const requestStatusSchema = z
  .object({
    status: z.enum(['in_review', 'approved', 'rejected', 'submitted', 'cancelled']),
    note: optionalText(300),
  })
  .refine((v) => v.status !== 'rejected' || Boolean(v.note), {
    path: ['note'],
    message: 'Explain why this request is not approved',
  });

/* ------------------------------------------------------------------ Allocation, assignment, delivery */

export const allocationSchema = z.object({
  donationId: objectIdSchema,
  requestId: objectIdSchema,
  amount: z.number().positive('Enter an amount above 0'),
});
export const releaseSchema = z.object({ reason: text(3, 300, 'Tell us why') });

export const assignmentSchema = z.object({
  allocationId: objectIdSchema,
  volunteerId: objectIdSchema,
  note: optionalText(300),
});

export const assignmentStatusSchema = z
  .object({
    status: z.enum(ASSIGNMENT_STATUSES).exclude(['assigned']),
    note: optionalText(500),
    failureReason: z.enum(FAILURE_REASONS).optional(),
  })
  .refine((v) => v.status !== 'failed' || Boolean(v.failureReason), {
    path: ['failureReason'],
    message: 'Choose what went wrong',
  });

export const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100_000).nullish(),
  heading: z.number().min(0).max(360).nullish(),
  speed: z.number().min(0).max(200).nullish(),
  recordedAt: isoDate,
});
export type LocationInput = z.infer<typeof locationSchema>;
export const locationConsentSchema = z.object({ consent: z.boolean() });
export const deliveryNoteSchema = z.object({ note: text(1, 500, 'Write a note') });

export const confirmDeliverySchema = z
  .object({
    allGood: z.boolean().default(true),
    issueType: z.enum(COMPLAINT_TYPES).optional(),
    note: optionalText(500),
  })
  .refine((v) => v.allGood || Boolean(v.note), { path: ['note'], message: 'Tell us what was missing or wrong' });

/* ------------------------------------------------------------------ Trust: documents, complaints, reviews */

export const documentTypeSchema = z.object({ type: z.enum(DOCUMENT_TYPES) });

export const verifySchema = z
  .object({
    decision: z.enum(['verified', 'rejected', 'suspended']),
    note: optionalText(400),
  })
  .refine((v) => v.decision === 'verified' || Boolean(v.note), {
    path: ['note'],
    message: 'Give a reason. The applicant will see it.',
  });

export const complaintSchema = z.object({
  type: z.enum(COMPLAINT_TYPES),
  subject: text(4, 120, 'Give the problem a short title'),
  description: text(10, 1500, 'Describe what happened in a sentence or two'),
  donationId: objectIdSchema.optional(),
  requestId: objectIdSchema.optional(),
  assignmentId: objectIdSchema.optional(),
});
export const complaintUpdateSchema = z
  .object({
    status: z.enum(COMPLAINT_STATUSES),
    resolution: optionalText(1000),
  })
  .refine((v) => !['resolved', 'dismissed'].includes(v.status) || Boolean(v.resolution), {
    path: ['resolution'],
    message: 'Explain the outcome. The person who reported it will see this.',
  });

export const reviewSchema = z.object({
  allocationId: objectIdSchema,
  target: z.enum(['ngo', 'volunteer']),
  rating: z.number().int().min(1).max(5),
  comment: optionalText(500),
});

/* ------------------------------------------------------------------ AI */

export const voiceToDonationSchema = z.object({
  transcript: text(3, 2000, 'Say or type what you have'),
  timeZone: z.string().max(60).optional(),
});
export const describeDonationSchema = z.object({
  title: text(2, 100, 'Add an item name first'),
  quantity: z.object({ amount: z.number().positive(), unit: z.enum(UNITS) }).nullish(),
  boxes: z.number().int().positive().nullish(),
  servings: z.number().int().positive().nullish(),
  condition: z.enum(CONDITIONS).nullish(),
  preparedAt: isoDate.nullish(),
  safeUntil: isoDate.nullish(),
  notes: optionalText(600),
  timeZone: z.string().max(60).optional(),
});
export type DescribeDonationInput = z.infer<typeof describeDonationSchema>;
export const matchingSchema = z.object({
  donationId: objectIdSchema,
  kind: z.enum(['ngos', 'requests', 'volunteers']),
  allocationId: objectIdSchema.optional(),
});

/* ------------------------------------------------------------------ Admin */

export const categorySchema = z.object({
  name: text(2, 60, 'Enter a name'),
  group: z.enum(CATEGORY_GROUPS),
  description: optionalText(200),
  icon: z.string().max(40).default('package'),
  requiresExpiry: z.boolean(),
  requiresPreparedAt: z.boolean(),
  defaultUnit: z.enum(UNITS),
  active: z.boolean().default(true),
});
export const serviceAreaSchema = z.object({
  name: text(2, 80, 'Enter a name'),
  city: text(2, 60, 'Enter a city'),
  center: latLngSchema,
  radiusKm: z.number().min(0.5).max(50),
  aliases: z.array(z.string().trim().min(2).max(60)).max(20).default([]),
  active: z.boolean().default(true),
});
export const settingsSchema = z.object({
  allowRegistration: z.boolean(),
  requireNgoVerification: z.boolean(),
  requirePickupProof: z.boolean(),
  maxActiveTasksPerVolunteer: z.number().int().min(1).max(10),
  maxDonationPhotos: z.number().int().min(1).max(10),
  pickupReminderMinutes: z.number().int().min(10).max(240),
  trackingRetentionDays: z.number().int().min(1).max(365),
});
export type PlatformSettings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: PlatformSettings = {
  allowRegistration: true,
  requireNgoVerification: false,
  requirePickupProof: true,
  maxActiveTasksPerVolunteer: 3,
  maxDonationPhotos: 6,
  pickupReminderMinutes: 45,
  trackingRetentionDays: 30,
};

export const userStatusSchema = z
  .object({ status: z.enum(['active', 'suspended']), reason: optionalText(300) })
  .refine((v) => v.status === 'active' || Boolean(v.reason), { path: ['reason'], message: 'Give a reason' });
export const userRoleSchema = z.object({ role: z.enum(ROLES) });
