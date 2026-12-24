import { useEffect } from 'react';
import { Navigate, Outlet, ScrollRestoration, isRouteErrorResponse, useLocation, useRouteError, Link } from 'react-router';
import { SearchX, TriangleAlert } from 'lucide-react';
import { BRAND, type Role } from '@milbaant/shared';
import { LogoMark } from '@/components/domain/tiffin';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/display';
import { HOME, useMe } from '@/features/session';
import { RealtimeProvider } from '@/lib/realtime';

export function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status" aria-label={`${BRAND.name} is loading`}>
      <LogoMark className="h-14 animate-[shimmer_1.6s_ease-in-out_infinite]" />
    </div>
  );
}

/** Lets links such as "/#how" scroll to their section after the page has loaded. */
function HashScroll() {
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const timer = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 60);
    return () => clearTimeout(timer);
  }, [hash, pathname]);
  return null;
}

export function Root() {
  return (
    <RealtimeProvider>
      <title>{BRAND.name}</title>
      <ScrollRestoration />
      <HashScroll />
      <Outlet />
    </RealtimeProvider>
  );
}

/** Sends visitors to sign in, and people with another role to their own dashboard. */
export function RequireRole({ role }: { role?: Role }) {
  const { data: me, isPending, error, refetch } = useMe();
  const location = useLocation();
  if (isPending) return <Splash />;
  if (error) {
    return (
      <div className="mx-auto max-w-xl p-6 pt-24">
        <ErrorState error={error} onRetry={() => void refetch()} />
      </div>
    );
  }
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (role && me.role !== role) return <Navigate to={HOME[me.role]} replace />;
  return <Outlet />;
}

export function GuestOnly() {
  const { data: me, isPending } = useMe();
  if (isPending) return <Splash />;
  return me ? <Navigate to={HOME[me.role]} replace /> : <Outlet />;
}

export function NotFound() {
  const { data: me } = useMe();
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-6 py-24">
      <title>{`Page not found | ${BRAND.name}`}</title>
      <SearchX className="size-9 text-brand-600" strokeWidth={1.75} aria-hidden />
      <h1 className="font-display text-3xl text-brand-900">This page does not exist</h1>
      <p className="text-ink-700">The link may be old, or the address may have a typing mistake.</p>
      <Button asChild>
        <Link to={me ? HOME[me.role] : '/'}>{me ? 'Go to your dashboard' : 'Go to the home page'}</Link>
      </Button>
    </div>
  );
}

export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-6 py-24">
      <TriangleAlert className="size-9 text-accent-600" strokeWidth={1.75} aria-hidden />
      <h1 className="font-display text-3xl text-brand-900">This screen stopped working</h1>
      <p className="text-ink-700">Your data is safe. Load the page again to continue.</p>
      <Button onClick={() => window.location.reload()}>Load again</Button>
    </div>
  );
}
