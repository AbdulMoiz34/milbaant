import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Page, RequestDTO, RequestDetailDTO, RequestInput } from '@milbaant/shared';
import { api } from '@/lib/api';
import { useAction } from '@/lib/query';

export const useRequests = (filters: Record<string, string | number | undefined>, enabled = true) =>
  useQuery({ queryKey: ['requests', filters], queryFn: () => api.get<Page<RequestDTO>>('/requests', filters), placeholderData: keepPreviousData, enabled });
export const useRequest = (id: string | undefined) =>
  useQuery({ queryKey: ['request', id], queryFn: () => api.get<RequestDetailDTO>(`/requests/${id}`), enabled: Boolean(id) });
export const useCreateRequest = () => useAction((input: RequestInput) => api.post<RequestDTO>('/requests', input), { success: 'Request sent', quiet: true });

type ReviewStatus = 'in_review' | 'approved' | 'rejected' | 'submitted' | 'cancelled';
const DONE: Record<ReviewStatus, string> = {
  in_review: 'You are now reviewing this request',
  approved: 'Request approved',
  rejected: 'Request declined',
  submitted: 'Request returned to other NGOs',
  cancelled: 'Request cancelled',
};
export const useRequestStatus = (id: string) =>
  useAction(
    async (v: { status: ReviewStatus; note?: string }) => {
      await api.patch(`/requests/${id}/status`, v);
      return v.status;
    },
    { success: (status) => DONE[status] },
  );
