import {
  BadgeCheck,
  Bike,
  Building2,
  ChartColumn,
  ClipboardList,
  FileClock,
  HandHeart,
  History,
  House,
  LayoutDashboard,
  MapPinned,
  MessageSquareWarning,
  Mic,
  Package,
  PackageSearch,
  ScrollText,
  Settings,
  Shapes,
  ShieldCheck,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '@milbaant/shared';

export interface NavItem {
  to: string;
  label: string;
  short?: string;
  icon: LucideIcon;
  end?: boolean;
  /** The main action of the role, highlighted in the phone navigation. */
  highlight?: boolean;
}

export const NAV: Record<Role, NavItem[]> = {
  donor: [
    { to: '/donor', label: 'Overview', icon: House, end: true },
    { to: '/donor/donate', label: 'Donate', icon: Mic, highlight: true },
    { to: '/donor/donations', label: 'My donations', short: 'Donations', icon: Package },
    { to: '/donor/ngos', label: 'NGOs near you', short: 'NGOs', icon: MapPinned },
  ],
  ngo: [
    { to: '/ngo', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/ngo/donations', label: 'Donations', icon: PackageSearch },
    { to: '/ngo/requests', label: 'Requests', icon: HandHeart },
    { to: '/ngo/deliveries', label: 'Deliveries', icon: Bike },
    { to: '/ngo/volunteers', label: 'Volunteers', icon: UsersRound },
    { to: '/ngo/impact', label: 'Impact', icon: ChartColumn },
    { to: '/ngo/team', label: 'Team', icon: Users },
    { to: '/ngo/organisation', label: 'Organisation', icon: Building2 },
  ],
  volunteer: [
    { to: '/volunteer', label: 'My deliveries', short: 'Deliveries', icon: Bike, end: true },
    { to: '/volunteer/history', label: 'History', icon: History },
    { to: '/volunteer/verification', label: 'Verification', icon: BadgeCheck },
  ],
  beneficiary: [
    { to: '/beneficiary', label: 'Home', icon: House, end: true },
    { to: '/beneficiary/new', label: 'Ask for help', short: 'Ask', icon: HandHeart, highlight: true },
    { to: '/beneficiary/requests', label: 'My requests', short: 'Requests', icon: ClipboardList },
  ],
  admin: [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/verifications', label: 'Verifications', short: 'Verify', icon: BadgeCheck },
    { to: '/admin/donations', label: 'Donations', icon: Package },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/requests', label: 'Requests', icon: HandHeart },
    { to: '/admin/deliveries', label: 'Deliveries', icon: Bike },
    { to: '/admin/complaints', label: 'Problem reports', icon: MessageSquareWarning },
    { to: '/admin/reports', label: 'Analytics', icon: ChartColumn },
    { to: '/admin/categories', label: 'Categories', icon: Shapes },
    { to: '/admin/areas', label: 'Service areas', icon: MapPinned },
    { to: '/admin/roles', label: 'Roles', icon: ShieldCheck },
    { to: '/admin/audit', label: 'Audit log', icon: FileClock },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ],
};

export const SHARED_LINKS = { reports: { to: '/reports', label: 'Reported problems', icon: MessageSquareWarning }, safety: { to: '/food-safety', label: 'Food safety', icon: ScrollText } };
