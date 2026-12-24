import { useQuery } from '@tanstack/react-query';
import type { PublicImpact, PublicMeta } from '@milbaant/shared';
import { api } from '@/lib/api';

/** Categories, service areas and limits. Public, and rarely changes. */
export const useMeta = () => useQuery({ queryKey: ['meta'], queryFn: () => api.get<PublicMeta>('/public/meta'), staleTime: 5 * 60_000 });
export const useImpact = () => useQuery({ queryKey: ['impact'], queryFn: () => api.get<PublicImpact>('/public/impact'), staleTime: 60_000 });
