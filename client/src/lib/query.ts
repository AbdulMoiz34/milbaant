import { QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError, errorMessage } from './api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      refetchOnWindowFocus: true,
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

/** Everything that can change when a donation, request or delivery moves on. */
export const WORKFLOW_KEYS = ['donations', 'donation', 'requests', 'request', 'assignments', 'assignment', 'dashboard', 'volunteers', 'matching'];

interface ActionOptions<TResult> {
  success?: string | ((result: TResult) => string);
  invalidate?: string[];
  onDone?: (result: TResult) => void;
  /** Leave the error to the caller, for example to mark form fields. */
  quiet?: boolean;
}
/** A server action with a confirmation toast, an error toast and fresh data afterwards. */
export function useAction<TInput = void, TResult = unknown>(run: (input: TInput) => Promise<TResult>, options: ActionOptions<TResult> = {}) {
  const client = useQueryClient();
  return useMutation<TResult, Error, TInput>({
    mutationFn: run,
    onSuccess: async (result) => {
      const { success } = options;
      if (success) toast.success(typeof success === 'function' ? success(result) : success);
      await Promise.all((options.invalidate ?? WORKFLOW_KEYS).map((key) => client.invalidateQueries({ queryKey: [key] })));
      options.onDone?.(result);
    },
    onError: (error) => {
      if (!options.quiet) toast.error(errorMessage(error));
    },
  });
}
