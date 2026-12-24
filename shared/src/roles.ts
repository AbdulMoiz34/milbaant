export const ROLES = ['donor', 'ngo', 'volunteer', 'beneficiary', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** Admin accounts are never created through public registration. */
export const SELF_REGISTER_ROLES = ['donor', 'ngo', 'volunteer', 'beneficiary'] as const;
export type SelfRegisterRole = (typeof SELF_REGISTER_ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  donor: 'Donor',
  ngo: 'NGO',
  volunteer: 'Volunteer',
  beneficiary: 'Beneficiary',
  admin: 'Super admin',
};

/**
 * The single source of truth for what each role may do.
 * The API enforces it and the admin "Roles" page displays it.
 */
export const PERMISSIONS = {
  'donation:create': { label: 'Post a donation', roles: ['donor'] },
  'donation:edit-own': { label: 'Edit or cancel own donation', roles: ['donor'] },
  'donation:review': { label: 'Review, accept or decline donations', roles: ['ngo'], verified: true },
  'donation:monitor': { label: 'See every donation', roles: ['admin'] },
  'donation:override': { label: 'Cancel any donation or request', roles: ['admin'] },
  'request:create': { label: 'Ask for food or essentials', roles: ['beneficiary'] },
  'request:review': { label: 'Review and approve household requests', roles: ['ngo'], verified: true },
  'request:contact': { label: "Open a household's contact details (always recorded)", roles: ['admin'] },
  'allocation:manage': { label: 'Match donations with households', roles: ['ngo'], verified: true },
  'assignment:manage': { label: 'Assign volunteers and verify completion', roles: ['ngo'], verified: true },
  'assignment:deliver': { label: 'Accept and carry out deliveries', roles: ['volunteer'], verified: true },
  'tracking:share': { label: 'Share location during an active delivery', roles: ['volunteer'], verified: true },
  'tracking:view': { label: 'See the last shared volunteer location', roles: ['ngo', 'admin'] },
  'receipt:confirm': { label: 'Confirm that a delivery arrived', roles: ['beneficiary'] },
  'volunteer:verify': { label: 'Verify volunteers', roles: ['ngo', 'admin'] },
  'ngo:verify': { label: 'Verify NGOs', roles: ['admin'] },
  'team:manage': { label: 'Manage NGO team members', roles: ['ngo'] },
  'complaint:create': { label: 'Report a problem', roles: ['donor', 'ngo', 'volunteer', 'beneficiary'] },
  'complaint:manage': { label: 'Resolve reported problems', roles: ['admin'] },
  'user:manage': { label: 'Suspend accounts and change roles', roles: ['admin'] },
  'catalog:manage': { label: 'Manage categories and service areas', roles: ['admin'] },
  'settings:manage': { label: 'Change platform settings', roles: ['admin'] },
  'report:view': { label: 'See reports and analytics', roles: ['admin'] },
  'audit:view': { label: 'Read the audit log', roles: ['admin'] },
} as const satisfies Record<string, { label: string; roles: readonly Role[]; verified?: boolean }>;

export type Permission = keyof typeof PERMISSIONS;

export function roleCan(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission].roles as readonly Role[]).includes(role);
}

export function permissionNeedsVerification(permission: Permission): boolean {
  const entry = PERMISSIONS[permission] as { verified?: boolean };
  return entry.verified === true;
}
