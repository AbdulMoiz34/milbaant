import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router/dom';
import { Toaster } from 'sonner';
import { queryClient } from '@/lib/query';
import { router } from './router';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster
        position="top-center"
        gap={8}
        toastOptions={{
          classNames: {
            toast: '!rounded-lg !border-line !bg-surface !text-ink-900 !shadow-pop !font-sans',
            title: '!font-bold !text-[0.9375rem]',
            description: '!text-ink-700 !text-[0.875rem]',
            actionButton: '!bg-brand-800 !text-white !rounded-md !font-semibold !min-h-9 !px-3',
            error: '!border-danger-200 !bg-danger-50 !text-danger-700',
          },
        }}
      />
    </QueryClientProvider>
  );
}
