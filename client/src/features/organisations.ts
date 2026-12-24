import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Availability, DocumentDTO, DocumentType, InviteDTO, MeDTO, NgoDTO, Page, TeamMemberDTO, VolunteerDTO } from '@milbaant/shared';
import { api } from '@/lib/api';
import { useAction } from '@/lib/query';

type Filters = Record<string, string | number | boolean | undefined>;

export const useNgos = (filters: Filters, enabled = true) =>
  useQuery({ queryKey: ['ngos', filters], queryFn: () => api.get<Page<NgoDTO>>('/ngos', filters), placeholderData: keepPreviousData, enabled });
export const useNgo = (id: string | undefined) => useQuery({ queryKey: ['ngo', id], queryFn: () => api.get<NgoDTO>(`/ngos/${id}`), enabled: Boolean(id) });
export const useVolunteers = (filters: Filters, enabled = true) =>
  useQuery({ queryKey: ['volunteers', filters], queryFn: () => api.get<Page<VolunteerDTO>>('/volunteers', filters), placeholderData: keepPreviousData, enabled });
export const useVolunteer = (id: string | undefined) => useQuery({ queryKey: ['volunteer', id], queryFn: () => api.get<VolunteerDTO>(`/volunteers/${id}`), enabled: Boolean(id) });

type Kind = 'ngos' | 'volunteers';
export const useApplicantDocuments = (kind: Kind, id: string | undefined) =>
  useQuery({ queryKey: ['documents', kind, id], queryFn: () => api.get<DocumentDTO[]>(`/${kind}/${id}/documents`), enabled: Boolean(id) });
export const useVerify = (kind: Kind, id: string) =>
  useAction((v: { decision: 'verified' | 'rejected' | 'suspended'; note?: string }) => api.patch(`/${kind}/${id}/verify`, v), {
    success: 'Decision saved. They have been told.',
    invalidate: ['ngos', 'ngo', 'volunteers', 'volunteer', 'admin', 'dashboard', 'meta'],
    quiet: true,
  });

export const useMyDocuments = (enabled = true) => useQuery({ queryKey: ['documents', 'mine'], queryFn: () => api.get<DocumentDTO[]>('/media/documents'), enabled });
export const useUploadDocument = () => useAction((v: { file: File; type: DocumentType }) => api.upload<DocumentDTO>('/media/documents', [v.file], 'file', { type: v.type }), { success: 'Document added', invalidate: ['documents'], quiet: true });
export const useDeleteDocument = () => useAction((id: string) => api.delete(`/media/documents/${id}`), { success: 'Document removed', invalidate: ['documents'], quiet: true });

export const useTeam = () => useQuery({ queryKey: ['team'], queryFn: () => api.get<{ members: TeamMemberDTO[]; invites: InviteDTO[] }>('/team') });
export const useInvite = () => useAction((v: { email: string; title?: string }) => api.post<{ url: string; expiresAt: string }>('/team/invites', v), { invalidate: ['team'], quiet: true });
export const useCancelInvite = () => useAction((id: string) => api.delete(`/team/invites/${id}`), { success: 'Invitation cancelled', invalidate: ['team'] });
export const useRemoveMember = () => useAction((id: string) => api.delete(`/team/members/${id}`), { success: 'Team member removed', invalidate: ['team'], quiet: true });

const AVAILABLE: Record<Availability, string> = { available: 'You are available for deliveries', busy: 'You are marked as busy', offline: 'You are offline' };
export const useAvailability = () =>
  useAction(
    async (availability: Availability) => {
      await api.patch<MeDTO>('/auth/me/availability', { availability });
      return availability;
    },
    { success: (a) => AVAILABLE[a], invalidate: ['me'] },
  );
