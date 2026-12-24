import { Ellipsis, LogOut, ScrollText, UserRound, WifiOff } from 'lucide-react';
import { Suspense, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { BRAND, ROLE_LABEL } from '@milbaant/shared';
import { LogoMark } from '@/components/domain/tiffin';
import { Avatar, DemoTag, PageSkeleton } from '@/components/ui/display';
import { Dialog, Menu, MenuItem, MenuSeparator } from '@/components/ui/overlay';
import { useAccount, useLogout } from '@/features/session';
import { cn } from '@/lib/cn';
import { useRealtimeStatus } from '@/lib/realtime';
import { NAV, SHARED_LINKS, type NavItem } from './nav';
import { NotificationsMenu } from './notifications-menu';

function SideLink({ item, onClick }: { item: NavItem; onClick?: () => void }) {
  return (
    <NavLink
      to={item.to}
      {...(item.end ? { end: true } : {})}
      {...(onClick ? { onClick } : {})}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 items-center gap-3 rounded-md px-3 font-medium transition-colors',
          isActive ? 'bg-paper font-bold text-brand-900' : 'text-white/85 hover:bg-white/10 hover:text-white',
        )
      }
    >
      <item.icon className="size-5 shrink-0" strokeWidth={1.9} aria-hidden />
      {item.label}
    </NavLink>
  );
}

function UserMenu() {
  const me = useAccount();
  const logout = useLogout();
  return (
    <Menu
      label="Your account"
      trigger={
        <button type="button" className="flex min-h-11 items-center gap-2 rounded-md px-1.5 text-left hover:bg-sunken">
          <Avatar name={me.name} />
          <span className="sr-only">
            Account menu for <span className="lg:hidden">{me.name}</span>
          </span>
          <span className="hidden max-w-44 leading-tight lg:block">
            <span className="block truncate text-sm font-bold">{me.name}</span>
            <span className="block truncate text-xs text-ink-500">{me.ngo?.name ?? ROLE_LABEL[me.role]}</span>
          </span>
        </button>
      }
    >
      <div className="px-2.5 pt-1.5 pb-2 text-sm">
        <p className="font-bold">{me.name}</p>
        <p className="break-all text-ink-500">{me.email}</p>
      </div>
      <MenuSeparator />
      <MenuItem asChild>
        <Link to="/account">
          <UserRound aria-hidden /> Account
        </Link>
      </MenuItem>
      {me.role !== 'admin' && (
        <MenuItem asChild>
          <Link to={SHARED_LINKS.reports.to}>
            <SHARED_LINKS.reports.icon aria-hidden /> {SHARED_LINKS.reports.label}
          </Link>
        </MenuItem>
      )}
      <MenuItem asChild>
        <Link to="/food-safety">
          <ScrollText aria-hidden /> Food safety
        </Link>
      </MenuItem>
      <MenuSeparator />
      <MenuItem danger onSelect={() => logout.mutate()}>
        <LogOut aria-hidden /> Sign out
      </MenuItem>
    </Menu>
  );
}

function BottomNav({ items }: { items: NavItem[] }) {
  const [more, setMore] = useState(false);
  const visible = items.length > 5 ? items.slice(0, 4) : items;
  const { pathname } = useLocation();
  const hiddenActive = items.length > 5 && items.slice(4).some((i) => pathname.startsWith(i.to));
  const cell = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-xs font-semibold';
  return (
    <>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {visible.map((item) => (
          <NavLink key={item.to} to={item.to} {...(item.end ? { end: true } : {})} className={({ isActive }) => cn(cell, isActive ? 'text-brand-800' : 'text-ink-500')}>
            {({ isActive }) => (
              <>
                <span className={cn('grid h-7 w-12 place-items-center rounded-full', item.highlight ? 'bg-accent-500 text-brand-950' : isActive && 'bg-brand-100')}>
                  <item.icon className="size-5" strokeWidth={isActive ? 2.3 : 1.9} aria-hidden />
                </span>
                {item.short ?? item.label}
              </>
            )}
          </NavLink>
        ))}
        {items.length > 5 && (
          <button type="button" onClick={() => setMore(true)} className={cn(cell, hiddenActive ? 'text-brand-800' : 'text-ink-500')}>
            <span className={cn('grid h-7 w-12 place-items-center rounded-full', hiddenActive && 'bg-brand-100')}>
              <Ellipsis className="size-5" aria-hidden />
            </span>
            More
          </button>
        )}
      </nav>
      <Dialog open={more} onOpenChange={setMore} title="All sections">
        <ul className="grid grid-cols-2 gap-2">
          {items.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                {...(item.end ? { end: true } : {})}
                onClick={() => setMore(false)}
                className={({ isActive }) => cn('flex min-h-12 items-center gap-2.5 rounded-md border px-3 text-sm font-semibold', isActive ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-line')}
              >
                <item.icon className="size-5 shrink-0" strokeWidth={1.9} aria-hidden /> {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}

export function AppShell() {
  const me = useAccount();
  const items = NAV[me.role];
  const live = useRealtimeStatus();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15.5rem_1fr]">
      <a href="#main" className="sr-only z-50 rounded-md bg-brand-800 px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-brand-900 p-3 text-white md:flex">
        <Link to={items[0]!.to} className="mb-5 flex items-center gap-3 rounded-md px-3 py-3">
          <LogoMark inverse />
          <span className="leading-none">
            <span className="font-display block text-xl">{BRAND.name}</span>
            <span className="mt-1.5 block text-xs text-white/70">{ROLE_LABEL[me.role]}</span>
          </span>
        </Link>
        <nav aria-label="Main" className="grid gap-1">
          {items.map((item) => (
            <SideLink key={item.to} item={item} />
          ))}
        </nav>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-15 items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <Link to={items[0]!.to} className="flex items-center gap-2.5 md:hidden">
            <LogoMark className="h-7" />
            <span className="font-display text-lg text-brand-900">{BRAND.name}</span>
          </Link>
          <div className="hidden items-center gap-3 text-sm md:flex">
            {me.isDemo && (
              <span className="flex items-center gap-2 text-ink-500">
                <DemoTag /> You are using a sample account
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {live === 'reconnecting' && (
              <span role="status" className="mr-2 inline-flex items-center gap-1.5 text-xs font-semibold text-accent-700">
                <WifiOff className="size-4" aria-hidden /> <span className="hidden sm:inline">Live updates paused, reconnecting</span>
              </span>
            )}
            <NotificationsMenu />
            <UserMenu />
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 pt-6 pb-28 outline-none sm:px-6 md:pb-16 lg:px-8 lg:pt-8">
          {me.isDemo && (
            <p className="-mt-2 mb-4 flex items-center gap-2 text-xs text-ink-500 md:hidden">
              <DemoTag /> Sample account
            </p>
          )}
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <BottomNav items={items} />
    </div>
  );
}
