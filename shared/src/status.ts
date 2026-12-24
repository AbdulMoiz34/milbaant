/** Status enums, allowed transitions and display metadata for the whole donation lifecycle. */

export type Tone = 'neutral' | 'progress' | 'attention' | 'done' | 'problem';
export interface StatusMeta {
  label: string;
  tone: Tone;
}

/* ------------------------------------------------------------------ Donations */

export const DONATION_STATUSES = [
  'submitted',
  'accepted',
  'allocated',
  'assigned',
  'picked_up',
  'in_transit',
  'delivered',
  'completed',
  'cancelled',
  'expired',
  'failed',
] as const;
export type DonationStatus = (typeof DONATION_STATUSES)[number];

export const DONATION_STATUS: Record<DonationStatus, StatusMeta> = {
  submitted: { label: 'Waiting for an NGO', tone: 'attention' },
  accepted: { label: 'Accepted by NGO', tone: 'progress' },
  allocated: { label: 'Matched with a household', tone: 'progress' },
  assigned: { label: 'Volunteer assigned', tone: 'progress' },
  picked_up: { label: 'Picked up', tone: 'progress' },
  in_transit: { label: 'On the way', tone: 'progress' },
  delivered: { label: 'Delivered', tone: 'done' },
  completed: { label: 'Completed', tone: 'done' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'problem' },
  failed: { label: 'Failed', tone: 'problem' },
};

export const ACTIVE_DONATION_STATUSES: DonationStatus[] = [
  'submitted',
  'accepted',
  'allocated',
  'assigned',
  'picked_up',
  'in_transit',
  'delivered',
];
export const CLOSED_DONATION_STATUSES: DonationStatus[] = ['completed', 'cancelled', 'expired', 'failed'];

/** An NGO is responsible for the donation in these states. */
export const NGO_OPEN_DONATION_STATUSES: DonationStatus[] = [
  'accepted',
  'allocated',
  'assigned',
  'picked_up',
  'in_transit',
  'delivered',
];

/* ------------------------------------------------------------------ Beneficiary requests */

export const REQUEST_STATUSES = [
  'submitted',
  'in_review',
  'approved',
  'matched',
  'assigned',
  'out_for_delivery',
  'delivered',
  'received',
  'rejected',
  'cancelled',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_STATUS: Record<RequestStatus, StatusMeta> = {
  submitted: { label: 'Request sent', tone: 'attention' },
  in_review: { label: 'NGO is reviewing', tone: 'progress' },
  approved: { label: 'Approved', tone: 'progress' },
  matched: { label: 'Donation found', tone: 'progress' },
  assigned: { label: 'Volunteer assigned', tone: 'progress' },
  out_for_delivery: { label: 'Out for delivery', tone: 'progress' },
  delivered: { label: 'Delivered, please confirm', tone: 'attention' },
  received: { label: 'Received', tone: 'done' },
  rejected: { label: 'Not approved', tone: 'problem' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const REQUEST_TRANSITIONS: Record<RequestStatus, RequestStatus[]> = {
  submitted: ['in_review', 'cancelled'],
  in_review: ['approved', 'rejected', 'submitted', 'cancelled'],
  approved: ['matched', 'rejected', 'cancelled'],
  matched: ['assigned', 'approved'],
  assigned: ['out_for_delivery', 'matched', 'approved'],
  out_for_delivery: ['delivered', 'matched', 'approved'],
  delivered: ['received'],
  received: [],
  rejected: [],
  cancelled: [],
};

/** The path shown to a beneficiary, in order. */
export const REQUEST_FLOW: RequestStatus[] = [
  'submitted',
  'in_review',
  'approved',
  'matched',
  'assigned',
  'out_for_delivery',
  'received',
];
export const OPEN_REQUEST_STATUSES: RequestStatus[] = [
  'submitted',
  'in_review',
  'approved',
  'matched',
  'assigned',
  'out_for_delivery',
  'delivered',
];

/* ------------------------------------------------------------------ Allocations */

export const ALLOCATION_STATUSES = [
  'allocated',
  'assigned',
  'picked_up',
  'in_transit',
  'delivered',
  'completed',
  'failed',
  'cancelled',
] as const;
export type AllocationStatus = (typeof ALLOCATION_STATUSES)[number];

export const ALLOCATION_STATUS: Record<AllocationStatus, StatusMeta> = {
  allocated: { label: 'Needs a volunteer', tone: 'attention' },
  assigned: { label: 'Volunteer assigned', tone: 'progress' },
  picked_up: { label: 'Picked up', tone: 'progress' },
  in_transit: { label: 'On the way', tone: 'progress' },
  delivered: { label: 'Waiting for confirmation', tone: 'attention' },
  completed: { label: 'Completed', tone: 'done' },
  failed: { label: 'Delivery failed', tone: 'problem' },
  cancelled: { label: 'Released', tone: 'neutral' },
};

/** Allocations in these states still hold part of the donation. */
export const HOLDING_ALLOCATION_STATUSES: AllocationStatus[] = [
  'allocated',
  'assigned',
  'picked_up',
  'in_transit',
  'delivered',
  'completed',
  'failed',
];
/** Only one allocation per request may be in one of these states. */
export const OPEN_ALLOCATION_STATUSES: AllocationStatus[] = [
  'allocated',
  'assigned',
  'picked_up',
  'in_transit',
  'delivered',
  'failed',
];

/* ------------------------------------------------------------------ Volunteer assignments */

export const ASSIGNMENT_STATUSES = [
  'assigned',
  'accepted',
  'en_route_pickup',
  'picked_up',
  'en_route_delivery',
  'delivered',
  'declined',
  'failed',
  'cancelled',
] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ASSIGNMENT_STATUS: Record<AssignmentStatus, StatusMeta & { action: string }> = {
  assigned: { label: 'New assignment', tone: 'attention', action: '' },
  accepted: { label: 'Accepted', tone: 'progress', action: 'Accept delivery' },
  en_route_pickup: { label: 'On the way to pickup', tone: 'progress', action: 'Start trip to pickup' },
  picked_up: { label: 'Picked up', tone: 'progress', action: 'Confirm pickup' },
  en_route_delivery: { label: 'On the way to beneficiary', tone: 'progress', action: 'Start delivery' },
  delivered: { label: 'Delivered', tone: 'done', action: 'Confirm delivery' },
  declined: { label: 'Declined', tone: 'neutral', action: 'Decline' },
  failed: { label: 'Failed', tone: 'problem', action: 'Report a failed delivery' },
  cancelled: { label: 'Cancelled by NGO', tone: 'neutral', action: '' },
};

/** The same status for everyone who follows a delivery without carrying it out. */
export const followedStatus = (status: AssignmentStatus): StatusMeta =>
  status === 'assigned' ? { label: 'Waiting for the volunteer', tone: 'attention' } : ASSIGNMENT_STATUS[status];

export const ASSIGNMENT_FLOW: AssignmentStatus[] = [
  'assigned',
  'accepted',
  'en_route_pickup',
  'picked_up',
  'en_route_delivery',
  'delivered',
];

export const ASSIGNMENT_TRANSITIONS: Record<AssignmentStatus, AssignmentStatus[]> = {
  assigned: ['accepted', 'declined', 'cancelled'],
  accepted: ['en_route_pickup', 'failed', 'cancelled'],
  en_route_pickup: ['picked_up', 'failed', 'cancelled'],
  picked_up: ['en_route_delivery', 'failed'],
  en_route_delivery: ['delivered', 'failed'],
  delivered: [],
  declined: [],
  failed: [],
  cancelled: [],
};

/** What a volunteer may set. NGOs may only cancel, and only before pickup. */
export const VOLUNTEER_SETTABLE: AssignmentStatus[] = [
  'accepted',
  'declined',
  'en_route_pickup',
  'picked_up',
  'en_route_delivery',
  'delivered',
  'failed',
];

export const OPEN_ASSIGNMENT_STATUSES: AssignmentStatus[] = [
  'assigned',
  'accepted',
  'en_route_pickup',
  'picked_up',
  'en_route_delivery',
];

/** Location may be shared only while the volunteer is travelling for a delivery. */
export const TRACKABLE_ASSIGNMENT_STATUSES: AssignmentStatus[] = [
  'en_route_pickup',
  'picked_up',
  'en_route_delivery',
];

export function canTransition<S extends string>(map: Record<S, S[]>, from: S, to: S): boolean {
  return map[from]?.includes(to) ?? false;
}

/** The single next step in a volunteer's normal flow, or null when finished. */
export function nextAssignmentStatus(status: AssignmentStatus): AssignmentStatus | null {
  const index = ASSIGNMENT_FLOW.indexOf(status);
  if (index === -1) return null;
  return ASSIGNMENT_FLOW[index + 1] ?? null;
}

/* ------------------------------------------------------------------ Derived donation status */

const ALLOCATION_ORDER: AllocationStatus[] = [
  'allocated',
  'assigned',
  'picked_up',
  'in_transit',
  'delivered',
  'completed',
];

/**
 * A donation can feed several households, each with its own delivery.
 * Its overall status is the least advanced delivery, so "delivered" is never
 * shown while a box is still on the road.
 */
export function deriveDonationStatus(allocations: AllocationStatus[], unallocated: number): DonationStatus {
  const live = allocations.filter((s) => s !== 'cancelled' && s !== 'failed');
  if (live.length === 0) return 'accepted';
  const lowest = Math.min(...live.map((s) => ALLOCATION_ORDER.indexOf(s)));
  const stage = ALLOCATION_ORDER[lowest]!;
  const hasFailed = allocations.includes('failed');
  if (stage === 'completed' && (unallocated > 0 || hasFailed)) return 'delivered';
  return stage as DonationStatus;
}

/* ------------------------------------------------------------------ The four handovers */

export type TierState = 'done' | 'active' | 'todo' | 'stopped';
export type Tiers = [TierState, TierState, TierState, TierState];
export const TIER_LABELS = ['Donor', 'NGO', 'Volunteer', 'Household'] as const;

/** Donor, NGO, volunteer, household: how far has the food travelled? */
export function donationTiers(status: DonationStatus): Tiers {
  switch (status) {
    case 'submitted':
      return ['done', 'active', 'todo', 'todo'];
    case 'accepted':
      return ['done', 'active', 'todo', 'todo'];
    case 'allocated':
      return ['done', 'done', 'active', 'todo'];
    case 'assigned':
      return ['done', 'done', 'active', 'todo'];
    case 'picked_up':
      return ['done', 'done', 'done', 'active'];
    case 'in_transit':
      return ['done', 'done', 'done', 'active'];
    case 'delivered':
      return ['done', 'done', 'done', 'active'];
    case 'completed':
      return ['done', 'done', 'done', 'done'];
    case 'cancelled':
    case 'expired':
    case 'failed':
      return ['done', 'stopped', 'stopped', 'stopped'];
  }
}

/* ------------------------------------------------------------------ NGO pipeline */

export const PIPELINE_STAGES = [
  'new',
  'review',
  'accepted',
  'volunteer_assigned',
  'pickup',
  'delivery',
  'completed',
] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export const PIPELINE_LABEL: Record<PipelineStage, string> = {
  new: 'New',
  review: 'In review',
  accepted: 'Accepted',
  volunteer_assigned: 'Volunteer assigned',
  pickup: 'Picked up',
  delivery: 'Delivery',
  completed: 'Completed',
};

/* ------------------------------------------------------------------ Verification, users, complaints */

export const VERIFICATION_STATUSES = ['pending', 'verified', 'rejected', 'suspended'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];
export const VERIFICATION_STATUS: Record<VerificationStatus, StatusMeta> = {
  pending: { label: 'Waiting for verification', tone: 'attention' },
  verified: { label: 'Verified', tone: 'done' },
  rejected: { label: 'Not approved', tone: 'problem' },
  suspended: { label: 'Suspended', tone: 'problem' },
};

export const AVAILABILITIES = ['available', 'busy', 'offline'] as const;
export type Availability = (typeof AVAILABILITIES)[number];
export const AVAILABILITY: Record<Availability, StatusMeta> = {
  available: { label: 'Available', tone: 'done' },
  busy: { label: 'Busy', tone: 'attention' },
  offline: { label: 'Offline', tone: 'neutral' },
};

export const USER_STATUSES = ['active', 'suspended'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const COMPLAINT_STATUSES = ['open', 'in_review', 'resolved', 'dismissed'] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];
export const COMPLAINT_STATUS: Record<ComplaintStatus, StatusMeta> = {
  open: { label: 'Open', tone: 'attention' },
  in_review: { label: 'In review', tone: 'progress' },
  resolved: { label: 'Resolved', tone: 'done' },
  dismissed: { label: 'Dismissed', tone: 'neutral' },
};
