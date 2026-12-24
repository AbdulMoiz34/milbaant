import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import type { LoginInput, MeDTO, RegisterInput, Role } from '@milbaant/shared';
import { api } from '@/lib/api';
import { useAction } from '@/lib/query';

export const HOME: Record<Role, string> = {
  donor: '/donor',
  ngo: '/ngo',
  volunteer: '/volunteer',
  beneficiary: '/beneficiary',
  admin: '/admin',
};

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api.get<MeDTO | null>('/auth/me'), staleTime: 60_000 });

/** The signed-in account. Only for screens behind the sign-in guard. */
export function useAccount(): MeDTO {
  const { data } = useMe();
  if (!data) throw new Error('This screen needs a signed-in account');
  return data;
}

const PUBLIC_KEYS = ['me', 'meta', 'impact'];
/**
 * Nothing from a previous account may stay in memory. "me" itself is updated rather than removed:
 * screens that are already open keep listening to it, and live updates start or stop with it.
 */
function switchAccount(client: QueryClient, me: MeDTO | null) {
  client.setQueryData(['me'], me);
  client.removeQueries({ predicate: (q) => !PUBLIC_KEYS.includes(String(q.queryKey[0])) });
}

function useSignedIn(redirect?: string | null) {
  const client = useQueryClient();
  const navigate = useNavigate();
  return (me: MeDTO) => {
    switchAccount(client, me);
    const home = HOME[me.role];
    void navigate(redirect?.startsWith(home) ? redirect : home, { replace: true });
  };
}
export function useLogin(redirect?: string | null) {
  return useAction((input: LoginInput) => api.post<MeDTO>('/auth/login', input), { invalidate: [], onDone: useSignedIn(redirect), quiet: true });
}
export function useRegister() {
  return useAction((input: RegisterInput) => api.post<MeDTO>('/auth/register', input), { invalidate: [], onDone: useSignedIn(), quiet: true });
}
export function useAcceptInvite(token: string) {
  return useAction((input: { name: string; phone: string; password: string }) => api.post<MeDTO>(`/auth/invites/${token}`, input), { invalidate: [], onDone: useSignedIn(), quiet: true });
}
export function useLogout() {
  const client = useQueryClient();
  const navigate = useNavigate();
  return useAction(() => api.post('/auth/logout'), {
    invalidate: [],
    onDone: () => {
      switchAccount(client, null);
      void navigate('/');
    },
  });
}
export const useSaveProfile = () => useAction((input: Record<string, unknown>) => api.patch<MeDTO>('/auth/me/profile', input), { success: 'Profile saved', invalidate: ['me', 'team', 'volunteers'], quiet: true });
export const useSaveAccount = () => useAction((input: { name: string; phone: string }) => api.patch<MeDTO>('/auth/me', input), { success: 'Details saved', invalidate: ['me'], quiet: true });
export const useChangePassword = () => useAction((input: { currentPassword: string; newPassword: string }) => api.post('/auth/change-password', input), { invalidate: [], quiet: true });
