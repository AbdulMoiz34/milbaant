import { createBrowserRouter, type RouteObject } from 'react-router';
import type { Role } from '@milbaant/shared';
import { AppShell } from '@/components/layout/app-shell';
import { PublicLayout } from '@/components/layout/public-layout';
import { GuestOnly, NotFound, RequireRole, Root, RouteError, Splash } from './guards';

type Module = Record<string, React.ComponentType>;
/** Loads a page only when it is opened. Each role is its own download. */
const page = (load: () => Promise<unknown>, name: string): Pick<RouteObject, 'lazy'> => ({
  lazy: async () => ({ Component: ((await load()) as Module)[name]! }),
});

const publicPages = () => import('@/pages/public');
const donor = () => import('@/pages/donor');
const ngo = () => import('@/pages/ngo');
const volunteer = () => import('@/pages/volunteer');
const beneficiary = () => import('@/pages/beneficiary');
const admin = () => import('@/pages/admin');
const shared = () => import('@/pages/shared');
// Pages with charts are separate, because the chart library is large.
const ngoImpact = () => import('@/pages/ngo/impact');
const adminOverview = () => import('@/pages/admin/overview');
const adminReports = () => import('@/pages/admin/reports');

const area = (role: Role, children: RouteObject[]): RouteObject => ({
  path: role,
  element: <RequireRole role={role} />,
  children: [{ element: <AppShell />, children }],
});

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <Splash />,
    children: [
      { path: '/', ...page(publicPages, 'LandingPage') },
      {
        element: <PublicLayout />,
        children: [
          { path: 'privacy', ...page(publicPages, 'PrivacyPage') },
          { path: 'food-safety', ...page(publicPages, 'FoodSafetyPage') },
        ],
      },
      {
        element: <GuestOnly />,
        children: [
          { path: 'login', ...page(publicPages, 'LoginPage') },
          { path: 'register', ...page(publicPages, 'RegisterPage') },
          { path: 'join/:token', ...page(publicPages, 'JoinTeamPage') },
          { path: 'reset/:token', ...page(publicPages, 'ResetPasswordPage') },
        ],
      },
      area('donor', [
        { index: true, ...page(donor, 'DonorOverviewPage') },
        { path: 'donate', ...page(donor, 'DonatePage') },
        { path: 'donations', ...page(donor, 'DonorDonationsPage') },
        { path: 'donations/:id', ...page(donor, 'DonorDonationPage') },
        { path: 'donations/:id/edit', ...page(donor, 'EditDonationPage') },
        { path: 'ngos', ...page(donor, 'NearbyNgosPage') },
      ]),
      area('ngo', [
        { index: true, ...page(ngo, 'NgoOverviewPage') },
        { path: 'donations', ...page(ngo, 'NgoDonationsPage') },
        { path: 'donations/:id', ...page(ngo, 'NgoDonationPage') },
        { path: 'requests', ...page(ngo, 'NgoRequestsPage') },
        { path: 'requests/:id', ...page(ngo, 'NgoRequestPage') },
        { path: 'deliveries', ...page(ngo, 'NgoDeliveriesPage') },
        { path: 'volunteers', ...page(ngo, 'NgoVolunteersPage') },
        { path: 'impact', ...page(ngoImpact, 'NgoImpactPage') },
        { path: 'team', ...page(ngo, 'NgoTeamPage') },
        { path: 'organisation', ...page(ngo, 'NgoOrganisationPage') },
      ]),
      area('volunteer', [
        { index: true, ...page(volunteer, 'VolunteerHomePage') },
        { path: 'tasks/:id', ...page(volunteer, 'VolunteerTaskPage') },
        { path: 'history', ...page(volunteer, 'VolunteerHistoryPage') },
        { path: 'verification', ...page(volunteer, 'VolunteerVerificationPage') },
      ]),
      area('beneficiary', [
        { index: true, ...page(beneficiary, 'BeneficiaryHomePage') },
        { path: 'new', ...page(beneficiary, 'NewRequestPage') },
        { path: 'requests', ...page(beneficiary, 'MyRequestsPage') },
        { path: 'requests/:id', ...page(beneficiary, 'BeneficiaryRequestPage') },
      ]),
      area('admin', [
        { index: true, ...page(adminOverview, 'AdminOverviewPage') },
        { path: 'verifications', ...page(admin, 'VerificationsPage') },
        { path: 'verifications/ngos/:id', ...page(admin, 'NgoVerificationPage') },
        { path: 'verifications/volunteers/:id', ...page(admin, 'VolunteerVerificationPage') },
        { path: 'users', ...page(admin, 'UsersPage') },
        { path: 'users/:id', ...page(admin, 'UserPage') },
        { path: 'roles', ...page(admin, 'RolesPage') },
        { path: 'donations', ...page(admin, 'AdminDonationsPage') },
        { path: 'donations/:id', ...page(admin, 'AdminDonationPage') },
        { path: 'requests', ...page(admin, 'AdminRequestsPage') },
        { path: 'requests/:id', ...page(admin, 'AdminRequestPage') },
        { path: 'deliveries', ...page(admin, 'AdminDeliveriesPage') },
        { path: 'complaints', ...page(admin, 'ComplaintsPage') },
        { path: 'complaints/:id', ...page(admin, 'ComplaintPage') },
        { path: 'reports', ...page(adminReports, 'ReportsPage') },
        { path: 'categories', ...page(admin, 'CategoriesPage') },
        { path: 'areas', ...page(admin, 'AreasPage') },
        { path: 'audit', ...page(admin, 'AuditLogPage') },
        { path: 'settings', ...page(admin, 'SettingsPage') },
      ]),
      {
        element: <RequireRole />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: 'notifications', ...page(shared, 'NotificationsPage') },
              { path: 'account', ...page(shared, 'AccountPage') },
              { path: 'reports', ...page(shared, 'MyReportsPage') },
            ],
          },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
