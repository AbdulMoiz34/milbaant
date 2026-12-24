/** Shapes returned by the API. The server builds them, the client reads them. */
import type {
  CategoryGroup,
  ComplaintType,
  Condition,
  DocumentType,
  DonorType,
  FailureReason,
  RequestUrgency,
  Unit,
  Urgency,
  Vehicle,
} from './catalog';
import type { LatLng } from './geo';
import type { Role } from './roles';
import type { PlatformSettings } from './schemas';
import type {
  AllocationStatus,
  AssignmentStatus,
  Availability,
  ComplaintStatus,
  DonationStatus,
  PipelineStage,
  RequestStatus,
  UserStatus,
  VerificationStatus,
} from './status';

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string> };
}
export interface Quantity {
  amount: number;
  unit: Unit;
}

/* -------- Catalog */
export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
  group: CategoryGroup;
  description?: string;
  icon: string;
  requiresExpiry: boolean;
  requiresPreparedAt: boolean;
  defaultUnit: Unit;
  active: boolean;
}
export interface ServiceAreaDTO {
  id: string;
  name: string;
  slug: string;
  city: string;
  center: LatLng;
  radiusKm: number;
  aliases: string[];
  active: boolean;
}
export interface Ref {
  id: string;
  name: string;
}
export interface PublicMeta {
  categories: CategoryDTO[];
  serviceAreas: ServiceAreaDTO[];
  ngos: Ref[];
  demoMode: boolean;
  aiEnabled: boolean;
  limits: { maxUploadMb: number; maxDonationPhotos: number };
  pickupPhotoRequired: boolean;
  allowRegistration: boolean;
}
export interface PublicImpact {
  completedDeliveries: number;
  householdsHelped: number;
  peopleReached: number;
  verifiedNgos: number;
  verifiedVolunteers: number;
  activeDonations: number;
  includesDemoData: boolean;
}

/* -------- People */
export interface UserDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  status: UserStatus;
  isDemo: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}
export interface DonorProfileDTO {
  donorType: DonorType;
  organizationName: string | null;
  address: string | null;
  area: Ref | null;
  location: LatLng | null;
}
export interface NgoDTO {
  id: string;
  name: string;
  registrationNumber: string;
  description: string | null;
  phone: string;
  email: string;
  address: string;
  location: LatLng | null;
  serviceAreas: Ref[];
  categories: Ref[];
  verificationStatus: VerificationStatus;
  verificationNote: string | null;
  verifiedAt: string | null;
  rating: { average: number; count: number } | null;
  isDemo: boolean;
  createdAt: string;
  /** Present when the viewer gave a location to measure from. */
  distanceKm?: number;
  completedDonations?: number;
}
export interface VolunteerDTO {
  id: string;
  userId: string;
  name: string;
  phone: string;
  email: string;
  vehicle: Vehicle;
  about: string | null;
  serviceAreas: Ref[];
  ngo: Ref | null;
  availability: Availability;
  verificationStatus: VerificationStatus;
  verificationNote: string | null;
  activeTasks: number;
  completedTasks: number;
  rating: { average: number; count: number } | null;
  isDemo: boolean;
  createdAt: string;
}
export interface BeneficiaryProfileDTO {
  householdSize: number;
  address: string;
  area: Ref | null;
  location: LatLng | null;
}
export interface MeDTO extends UserDTO {
  donor?: DonorProfileDTO;
  ngo?: NgoDTO;
  ngoRole?: 'owner' | 'coordinator';
  volunteer?: VolunteerDTO;
  beneficiary?: BeneficiaryProfileDTO;
}
export interface TeamMemberDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  title: string | null;
  role: 'owner' | 'coordinator';
  joinedAt: string;
}
export interface InviteDTO {
  id: string;
  email: string;
  title: string | null;
  expiresAt: string;
}

/* -------- Media */
export interface ImageDTO {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  kind: 'donation' | 'pickup_proof' | 'delivery_proof';
  createdAt: string;
}
export interface DocumentDTO {
  id: string;
  type: DocumentType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  createdAt: string;
}

/* -------- Timeline */
export interface EventDTO {
  id: string;
  type: string;
  message: string;
  actorRole: Role | 'system';
  actorName: string | null;
  note: string | null;
  at: string;
}

/* -------- Donations */
export interface InfoRequestDTO {
  id: string;
  ngo: Ref;
  question: string;
  askedAt: string;
  answer: string | null;
  answeredAt: string | null;
}
export interface DonationDTO {
  id: string;
  code: string;
  title: string;
  description: string | null;
  category: { id: string; name: string; group: CategoryGroup; icon: string };
  quantity: Quantity;
  allocatedAmount: number;
  remainingAmount: number;
  boxes: number | null;
  servings: number | null;
  condition: Condition;
  preparedAt: string | null;
  safeUntil: string | null;
  urgency: Urgency;
  pickup: {
    area: Ref;
    /** Exact details are hidden from viewers who do not need them. */
    address: string | null;
    location: LatLng | null;
    exactLocation: boolean;
    windowStart: string;
    windowEnd: string;
    contactPhone: string | null;
    instructions: string | null;
  };
  donor: { id: string; name: string; phone: string | null; type: DonorType | null };
  ngo: { id: string; name: string; phone: string | null } | null;
  status: DonationStatus;
  stage?: PipelineStage;
  source: 'voice' | 'text' | 'form';
  images: ImageDTO[];
  infoRequests: InfoRequestDTO[];
  issue: { message: string; at: string } | null;
  closedReason: string | null;
  distanceKm?: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}
/** One delivery inside a donation. Household details depend on who is looking. */
export interface AllocationDTO {
  id: string;
  donation: { id: string; code: string; title: string };
  amount: number;
  unit: Unit;
  status: AllocationStatus;
  household: {
    label: string;
    people: number;
    area: Ref | null;
    requestId?: string;
    requestCode?: string;
    name?: string;
  };
  assignment: AssignmentSummary | null;
  beneficiaryConfirmedAt: string | null;
  ngoVerifiedAt: string | null;
  hasDeliveryProof: boolean;
  myReview?: { rating: number; comment: string | null } | null;
  createdAt: string;
}
export interface AssignmentSummary {
  id: string;
  code: string;
  status: AssignmentStatus;
  volunteer: { id: string; name: string; phone: string | null; vehicle: Vehicle };
  updatedAt: string;
}
export interface DonationDetailDTO extends DonationDTO {
  allocations: AllocationDTO[];
  timeline: EventDTO[];
  proofs: ImageDTO[];
}

/* -------- Requests */
export interface RequestDTO {
  id: string;
  code: string;
  category: { id: string; name: string; group: CategoryGroup; icon: string };
  items: string;
  quantity: Quantity;
  people: number;
  urgency: RequestUrgency;
  status: RequestStatus;
  area: Ref;
  /** null when the viewer may not see private details yet. */
  private: {
    name: string;
    phone: string;
    address: string;
    location: LatLng | null;
    notes: string | null;
  } | null;
  ngo: Ref | null;
  decisionNote: string | null;
  distanceKm?: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}
export type HouseholdContact = NonNullable<RequestDTO['private']>;
export interface RequestDetailDTO extends RequestDTO {
  allocation: {
    id: string;
    amount: number;
    unit: Unit;
    donationTitle: string;
    status: AllocationStatus;
    volunteer: { name: string; phone: string | null; vehicle: Vehicle } | null;
    assignmentId: string | null;
    assignmentStatus: AssignmentStatus | null;
    deliveredAt: string | null;
    proofs: ImageDTO[];
    myReview: { rating: number; comment: string | null } | null;
  } | null;
  timeline: EventDTO[];
}

/* -------- Deliveries */
export interface AssignmentDTO {
  id: string;
  code: string;
  status: AssignmentStatus;
  donation: {
    id: string;
    code: string;
    title: string;
    category: { name: string; icon: string };
    safeUntil: string | null;
    image: ImageDTO | null;
  };
  amount: number;
  unit: Unit;
  boxes: number | null;
  ngo: { id: string; name: string; phone: string | null };
  volunteer: { id: string; name: string; phone: string | null; vehicle: Vehicle };
  pickup: {
    area: Ref;
    address: string | null;
    location: LatLng | null;
    exactLocation: boolean;
    windowEnd: string;
    contactName: string | null;
    contactPhone: string | null;
    instructions: string | null;
  };
  dropoff: {
    area: Ref | null;
    people: number;
    name: string | null;
    address: string | null;
    location: LatLng | null;
    exactLocation: boolean;
    phone: string | null;
    notes: string | null;
  };
  ngoNote: string | null;
  notes: { id: string; text: string; at: string }[];
  failureReason: FailureReason | null;
  history: { status: AssignmentStatus; at: string; note: string | null }[];
  pickupProofs: ImageDTO[];
  deliveryProofs: ImageDTO[];
  locationSharing: boolean;
  lastLocation: TrackingPointDTO | null;
  beneficiaryConfirmedAt: string | null;
  ngoVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface TrackingPointDTO extends LatLng {
  accuracy: number | null;
  recordedAt: string;
}

/* -------- Notifications, complaints, reviews */
export interface NotificationDTO {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}
export interface ComplaintDTO {
  id: string;
  code: string;
  type: ComplaintType;
  subject: string;
  description: string;
  status: ComplaintStatus;
  resolution: string | null;
  raisedBy: { id: string; name: string; role: Role };
  donation: { id: string; code: string; title: string } | null;
  request: { id: string; code: string } | null;
  createdAt: string;
  updatedAt: string;
}

/* -------- AI */
export type Confidence = 'stated' | 'check';
export interface ParsedField<T> {
  value: T | null;
  /** The exact words this value came from. Never empty when a value is present. */
  evidence: string | null;
  confidence: Confidence;
  note?: string;
}
export interface DonationDraft {
  itemName: ParsedField<string>;
  categorySlug: ParsedField<string>;
  quantity: ParsedField<Quantity>;
  boxes: ParsedField<number>;
  servings: ParsedField<number>;
  condition: ParsedField<Condition>;
  preparedAt: ParsedField<string>;
  safeUntil: ParsedField<string>;
  pickupAddress: ParsedField<string>;
  areaSlug: ParsedField<string>;
  pickupStart: ParsedField<string>;
  pickupBy: ParsedField<string>;
}
export type DraftField = keyof DonationDraft;
export interface VoiceParseResult {
  draft: DonationDraft;
  missing: DraftField[];
  language: 'en' | 'ur' | 'roman-ur';
  source: 'ai' | 'rules';
  transcript: string;
}
export interface MatchSuggestion {
  id: string;
  score: number;
  reasons: string[];
  cautions: string[];
}
export interface MatchingResult {
  kind: 'ngos' | 'requests' | 'volunteers';
  source: 'ai' | 'rules';
  summary: string | null;
  suggestions: MatchSuggestion[];
}

/* -------- Dashboards */
export interface DonorOverview {
  counts: { active: number; completed: number; cancelled: number; householdsHelped: number };
  active: DonationDTO[];
  recent: DonationDTO[];
}
export interface NgoOverview {
  pipeline: Record<PipelineStage, number>;
  urgent: DonationDTO[];
  needsAction: { id: string; kind: 'allocate' | 'assign' | 'verify' | 'failed' | 'question'; title: string; detail: string; link: string }[];
  requests: { open: number; mine: number };
  volunteers: { available: number; total: number; pending: number };
  activeDeliveries: number;
}
export interface NgoImpact {
  completedDonations: number;
  completedDeliveries: number;
  householdsHelped: number;
  peopleReached: number;
  failedDeliveries: number;
  medianHoursToDeliver: number | null;
  byCategory: { name: string; count: number }[];
  byWeek: { week: string; deliveries: number }[];
  delivered: { unit: Unit; amount: number }[];
}
export interface AdminOverview {
  totals: {
    donors: number;
    ngos: number;
    volunteers: number;
    beneficiaries: number;
    donations: number;
    activeDonations: number;
    completedDeliveries: number;
    cancelledDonations: number;
    failedDonations: number;
    expiredDonations: number;
    failedDeliveries: number;
  };
  pending: { ngos: number; volunteers: number; requests: number; complaints: number };
  donationsByDay: { day: string; posted: number; completed: number }[];
  statusBreakdown: { status: DonationStatus; count: number }[];
  attention: { id: string; kind: string; title: string; detail: string; link: string; at: string }[];
  includesDemoData: boolean;
}
export interface AdminReport {
  range: { from: string; to: string };
  donations: { posted: number; accepted: number; completed: number; cancelled: number; expired: number; failed: number };
  requests: { submitted: number; approved: number; received: number; rejected: number };
  medianMinutes: { toAccept: number | null; toPickup: number | null; toDeliver: number | null };
  byCategory: { name: string; posted: number; completed: number }[];
  byArea: { name: string; donations: number; requests: number }[];
  ngos: { id: string; name: string; accepted: number; completed: number; failedDeliveries: number }[];
  failureReasons: { reason: FailureReason; count: number }[];
  delivered: { unit: Unit; amount: number }[];
  byWeek: { week: string; posted: number; completed: number }[];
}
export interface InsightsResult {
  source: 'ai' | 'rules';
  summary: string;
  points: { title: string; detail: string; tone: 'good' | 'watch' | 'act' }[];
  generatedAt: string;
}
export interface AuditLogDTO {
  id: string;
  action: string;
  actor: { id: string | null; name: string; role: Role | 'system' };
  entity: { type: string; id: string | null; label: string | null };
  details: Record<string, unknown> | null;
  ip: string | null;
  at: string;
}
export interface AdminUserDetail {
  user: UserDTO;
  donor?: DonorProfileDTO;
  ngo?: NgoDTO;
  volunteer?: VolunteerDTO;
  /** Without the address: admins open contact details per request, and that is recorded. */
  beneficiary?: Pick<BeneficiaryProfileDTO, 'householdSize' | 'area'>;
  activity: { donations: number; requests: number; deliveries: number; complaints: number };
}
export type SettingsDTO = PlatformSettings;
/** Which outside services are connected. Never contains a key. */
export interface SystemStatus {
  ai: { connected: boolean; model: string | null };
  storage: 'local' | 'cloudinary';
  addressSearch: boolean;
  database: 'local' | 'external';
  demoMode: boolean;
}

/* -------- Realtime events. Payloads carry ids and statuses only, never personal details. */
export interface ServerEvents {
  'notification:new': (n: NotificationDTO) => void;
  'donation:changed': (p: { donationId: string; status: DonationStatus }) => void;
  'request:changed': (p: { requestId: string; status: RequestStatus }) => void;
  'assignment:changed': (p: { assignmentId: string; status: AssignmentStatus; donationId: string }) => void;
  'tracking:location': (p: { assignmentId: string; point: TrackingPointDTO }) => void;
  'verification:changed': (p: { status: VerificationStatus }) => void;
}
