import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import type { AdminOverview, AdminReport, AdminUserDetail, AuditLogDTO, CategoryDTO, HouseholdContact, InsightsResult, Page, PlatformSettings, Role, ServiceAreaDTO, SystemStatus, UserDTO, UserStatus, categorySchema, serviceAreaSchema } from '@milbaant/shared';
import { api } from '@/lib/api';
import { useAction } from '@/lib/query';

type Filters = Record<string, string | number | undefined>;
export const useAdminOverview = () => useQuery({ queryKey: ['admin', 'overview'], queryFn: () => api.get<AdminOverview>('/admin/overview') });
export const useInsights = () => useQuery({ queryKey: ['admin', 'insights'], queryFn: () => api.get<InsightsResult>('/admin/insights'), staleTime: 5 * 60_000 });
export const useReport = (range: { from: string; to: string }) =>
  useQuery({ queryKey: ['admin', 'report', range], queryFn: () => api.get<AdminReport>('/admin/reports', range), placeholderData: keepPreviousData });

export const useUsers = (filters: Filters) => useQuery({ queryKey: ['admin', 'users', filters], queryFn: () => api.get<Page<UserDTO>>('/admin/users', filters), placeholderData: keepPreviousData });
export const useUser = (id: string | undefined) => useQuery({ queryKey: ['admin', 'user', id], queryFn: () => api.get<AdminUserDetail>(`/admin/users/${id}`), enabled: Boolean(id) });
export function useUserActions(id: string) {
  const invalidate = ['admin'];
  return {
    setStatus: useAction((v: { status: UserStatus; reason?: string }) => api.patch(`/admin/users/${id}/status`, v), { success: 'Account updated', invalidate, quiet: true }),
    setRole: useAction((role: Role) => api.patch(`/admin/users/${id}/role`, { role }), { success: 'Role changed', invalidate, quiet: true }),
    resetLink: useAction(() => api.post<{ url: string; expiresAt: string }>(`/admin/users/${id}/reset-link`), { invalidate: [] }),
  };
}

export const useAuditLogs = (filters: Filters) => useQuery({ queryKey: ['admin', 'audit', filters], queryFn: () => api.get<Page<AuditLogDTO>>('/admin/audit-logs', filters), placeholderData: keepPreviousData });

export const useSystem = () => useQuery({ queryKey: ['admin', 'system'], queryFn: () => api.get<SystemStatus>('/admin/system') });
export const useSettings = () => useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<PlatformSettings>('/admin/settings') });
export const useSaveSettings = () => useAction((v: PlatformSettings) => api.put<PlatformSettings>('/admin/settings', v), { success: 'Settings saved', invalidate: ['admin', 'meta'], quiet: true });

const catalogKeys = ['admin', 'meta'];
export const useCategories = () => useQuery({ queryKey: ['admin', 'categories'], queryFn: () => api.get<CategoryDTO[]>('/admin/categories') });
export const useSaveCategory = () =>
  useAction((v: { id?: string | undefined; data: z.input<typeof categorySchema> }) => (v.id ? api.put(`/admin/categories/${v.id}`, v.data) : api.post('/admin/categories', v.data)), { success: 'Category saved', invalidate: catalogKeys, quiet: true });
export const useDeleteCategory = () => useAction((id: string) => api.delete(`/admin/categories/${id}`), { success: 'Category deleted', invalidate: catalogKeys, quiet: true });
export const useAreas = () => useQuery({ queryKey: ['admin', 'areas'], queryFn: () => api.get<ServiceAreaDTO[]>('/admin/service-areas') });
export const useSaveArea = () =>
  useAction((v: { id?: string | undefined; data: z.input<typeof serviceAreaSchema> }) => (v.id ? api.put(`/admin/service-areas/${v.id}`, v.data) : api.post('/admin/service-areas', v.data)), { success: 'Area saved', invalidate: catalogKeys, quiet: true });
export const useDeleteArea = () => useAction((id: string) => api.delete(`/admin/service-areas/${id}`), { success: 'Area deleted', invalidate: catalogKeys, quiet: true });

/** Opens a household's contact details. The server records every time. */
export const useOpenContact = (requestId: string) => useAction(() => api.post<HouseholdContact>(`/admin/requests/${requestId}/contact`), { invalidate: [], quiet: true });
