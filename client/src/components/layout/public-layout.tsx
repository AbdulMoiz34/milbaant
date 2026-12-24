import { Menu as MenuIcon } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet } from 'react-router';
import { BRAND } from '@milbaant/shared';
import { LogoMark } from '@/components/domain/tiffin';
import { Button, IconButton } from '@/components/ui/button';
import { Dialog } from '@/components/ui/overlay';
import { HOME, useMe } from '@/features/session';
import { cn } from '@/lib/cn';

const LINKS = [
  { to: '/#how', label: 'How it works' },
  { to: '/#roles', label: 'Who takes part' },
  { to: '/#trust', label: 'Trust' },
  { to: '/food-safety', label: 'Food safety' },
];

export function PublicHeader({ inverse }: { inverse?: boolean }) {
  const { data: me } = useMe();
  const [open, setOpen] = useState(false);
  return (
    <header className={cn('mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:gap-6 sm:px-6 lg:px-8', inverse ? 'text-white' : 'text-ink-900')}>
      <Link to="/" className="flex items-center gap-2.5" aria-label={`${BRAND.name} home`}>
        <LogoMark {...(inverse ? { inverse: true } : {})} />
        <span className={cn('font-display text-xl', !inverse && 'text-brand-900')}>{BRAND.name}</span>
      </Link>
      <nav aria-label="Site" className="hidden items-center gap-7 md:flex">
        {LINKS.map((l) => (
          <Link key={l.to} to={l.to} className={cn('font-medium underline-offset-6 hover:underline', inverse ? 'text-white/90' : 'text-ink-700')}>
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-2">
        {me ? (
          <Button asChild variant={inverse ? 'inverse' : 'primary'}>
            <Link to={HOME[me.role]}>Dashboard</Link>
          </Button>
        ) : (
          <>
            <Button asChild variant={inverse ? 'inverse' : 'secondary'}>
              <Link to="/login">Sign in</Link>
            </Button>
            <Button asChild variant={inverse ? 'accent' : 'primary'} className="hidden sm:inline-flex">
              <Link to="/register">Create account</Link>
            </Button>
          </>
        )}
        <IconButton label="Open menu" className={cn('md:hidden', inverse && 'text-white hover:bg-white/10')} onClick={() => setOpen(true)}>
          <MenuIcon aria-hidden />
        </IconButton>
      </div>
      <Dialog open={open} onOpenChange={setOpen} title={BRAND.name}>
        <nav aria-label="Site" className="grid gap-1 text-ink-900">
          {[...LINKS, ...(me ? [] : [{ to: '/register', label: 'Create account' }])].map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="flex min-h-12 items-center rounded-md px-3 text-lg font-semibold hover:bg-sunken">
              {l.label}
            </Link>
          ))}
        </nav>
      </Dialog>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="bg-brand-950 text-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8">
        <div>
          <div className="flex items-center gap-2.5">
            <LogoMark inverse />
            <span className="font-display text-xl">{BRAND.name}</span>
            <span className="urdu text-lg text-white/80" lang="ur">
              {BRAND.urdu}
            </span>
          </div>
          <p className="mt-3 max-w-xs text-sm text-white/75">{BRAND.tagline}. Built for {BRAND.homeCity}, ready for any city.</p>
        </div>
        {[
          { title: 'Take part', links: [{ to: '/register?role=donor', label: 'Donate food' }, { to: '/register?role=ngo', label: 'Register an NGO' }, { to: '/register?role=volunteer', label: 'Volunteer' }, { to: '/register?role=beneficiary', label: 'Ask for help' }] },
          { title: 'Learn', links: [{ to: '/#how', label: 'How it works' }, { to: '/#trust', label: 'Verification' }, { to: '/food-safety', label: 'Food safety' }] },
          { title: 'Account', links: [{ to: '/login', label: 'Sign in' }, { to: '/privacy', label: 'Privacy' }] },
        ].map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <p className="font-bold">{group.title}</p>
            <ul className="mt-2 grid gap-1">
              {group.links.map((l) => (
                <li key={l.label}>
                  <Link to={l.to} className="inline-flex min-h-9 items-center text-sm text-white/80 underline-offset-4 hover:text-white hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}

/** Simple pages such as privacy and food safety. */
export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-20 sm:px-6 lg:px-8">
        <Outlet />
      </main>
      <PublicFooter />
    </div>
  );
}
