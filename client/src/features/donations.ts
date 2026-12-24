import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { DonationDTO, DonationDetailDTO, DonationInput, DonationUpdate, DonorOverview, ImageDTO, NgoImpact, NgoOverview, Page } from '@milbaant/shared';
import { api } from '@/lib/api';
import { useAction } from '@/lib/query';

export type DonationFilters = Record<string, string | number | undefined>;

export const useDonations = (filters: DonationFilters, enabled = true) =>
  useQuery({ queryKey: ['donations', filters], queryFn: () => api.get<Page<DonationDTO>>('/donations', filters), placeholderData: keepPreviousData, enabled });
export const useDonation = (id: string | undefined) =>
  useQuery({ queryKey: ['donation', id], queryFn: () => api.get<DonationDetailDTO>(`/donations/${id}`), enabled: Boolean(id) });
export const useDonorOverview = () => useQuery({ queryKey: ['dashboard', 'donor'], queryFn: () => api.get<DonorOverview>('/dashboard/donor') });
export const useNgoOverview = () => useQuery({ queryKey: ['dashboard', 'ngo'], queryFn: () => api.get<NgoOverview>('/dashboard/ngo') });
export const useNgoImpact = () => useQuery({ queryKey: ['dashboard', 'ngo-impact'], queryFn: () => api.get<NgoImpact>('/dashboard/ngo/impact') });

export const useCreateDonation = () => useAction((input: DonationInput) => api.post<DonationDTO>('/donations', input), { success: 'Donation posted', quiet: true });
export const useUpdateDonation = (id: string) => useAction((input: DonationUpdate) => api.patch<DonationDTO>(`/donations/${id}`, input), { success: 'Changes saved', quiet: true });
export const uploadDonationPhotos = (files: File[]) => api.upload<ImageDTO[]>('/media/images', files);
export const deleteLoosePhoto = (id: string) => api.delete(`/media/images/${id}`);

export function useDonationActions(id: string) {
  const post = (path: string, body?: unknown) => api.post(`/donations/${id}/${path}`, body);
  return {
    accept: useAction(() => post('accept'), { success: 'Donation accepted' }),
    decline: useAction((reason: string) => post('reject', { reason }), { success: 'Donation declined', quiet: true }),
    release: useAction((reason: string) => post('release', { reason }), { success: 'Donation given back', quiet: true }),
    finish: useAction((reason: string) => post('finish', { reason }), { success: 'Donation closed', quiet: true }),
    cancel: useAction((reason: string) => post('cancel', { reason }), { success: 'Donation cancelled', quiet: true }),
    ask: useAction((question: string) => post('questions', { question }), { success: 'Question sent to the donor' }),
    answer: useAction((v: { questionId: string; answer: string }) => post(`questions/${v.questionId}/answer`, { answer: v.answer }), { success: 'Answer sent' }),
  };
}
