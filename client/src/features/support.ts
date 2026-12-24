import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { ComplaintDTO, ComplaintStatus, DescribeDonationInput, LatLng, MatchingResult, NotificationDTO, Page, VoiceParseResult, complaintSchema } from '@milbaant/shared';
import { z } from 'zod';
import { api } from '@/lib/api';
import { useAction } from '@/lib/query';

/* ---------- Notifications */
type NotificationPage = Page<NotificationDTO> & { unread: number };
export const useNotifications = () => useQuery({ queryKey: ['notifications', 'recent'], queryFn: () => api.get<NotificationPage>('/notifications', { pageSize: 8 }) });
export const useAllNotifications = (unread: boolean) =>
  useInfiniteQuery({
    queryKey: ['notifications', 'all', unread],
    queryFn: ({ pageParam }) => api.get<NotificationPage>('/notifications', { page: pageParam, pageSize: 20, unread }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
export const useReadNotification = () => useAction((id: string) => api.patch(`/notifications/${id}/read`, {}), { invalidate: ['notifications'], quiet: true });
export const useReadAll = () => useAction(() => api.post('/notifications/read-all'), { invalidate: ['notifications'] });

/* ---------- Problem reports and ratings */
export const useComplaints = (filters: Record<string, string | number | undefined>) =>
  useQuery({ queryKey: ['complaints', filters], queryFn: () => api.get<Page<ComplaintDTO>>('/complaints', filters), placeholderData: keepPreviousData });
export const useComplaint = (id: string | undefined) => useQuery({ queryKey: ['complaint', id], queryFn: () => api.get<ComplaintDTO>(`/complaints/${id}`), enabled: Boolean(id) });
export const useCreateComplaint = () => useAction((v: z.input<typeof complaintSchema>) => api.post<ComplaintDTO>('/complaints', v), { success: 'Report sent. The platform team will look into it.', invalidate: ['complaints'], quiet: true });
export const useUpdateComplaint = (id: string) => useAction((v: { status: ComplaintStatus; resolution?: string }) => api.patch<ComplaintDTO>(`/complaints/${id}`, v), { success: 'Report updated', invalidate: ['complaints', 'complaint', 'admin'], quiet: true });
export const useReview = () => useAction((v: { allocationId: string; target: 'ngo' | 'volunteer'; rating: number; comment?: string }) => api.post('/reviews', v), { success: 'Thank you for the rating' });

/* ---------- AI assistance */
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const useUnderstand = () => useAction((transcript: string) => api.post<VoiceParseResult>('/ai/voice-to-donation', { transcript, timeZone: timeZone() }), { invalidate: [], quiet: true });
export const useDescribe = () => useAction((v: DescribeDonationInput) => api.post<{ description: string; source: 'ai' | 'rules' }>('/ai/donation-description', { ...v, timeZone: timeZone() }), { invalidate: [] });
export const useMatching = (input: { kind: MatchingResult['kind']; donationId: string; allocationId?: string }, enabled: boolean) =>
  useQuery({ queryKey: ['matching', input], queryFn: () => api.post<MatchingResult>('/ai/matching-suggestions', input), enabled, staleTime: 30_000 });

/* ---------- Address search */
export interface PlaceResult {
  label: string;
  location: LatLng;
  areaId: string | null;
  source: 'area' | 'map';
}
export const searchPlaces = (q: string) => api.get<{ results: PlaceResult[]; mapSearch: boolean }>('/geo/search', { q });
export const describePoint = (p: LatLng) => api.get<{ address: string | null; areaId: string | null }>('/geo/describe', { lat: p.lat, lng: p.lng });
