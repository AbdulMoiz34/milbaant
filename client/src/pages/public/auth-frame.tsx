import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BRAND } from '@milbaant/shared';
import { ClothBorder } from '@/components/domain/hero-tiffin';
import { LogoMark, Tiffin } from '@/components/domain/tiffin';

/** Shared frame for sign-in and registration. */
export function AuthFrame({ title, lead, children, wide }: { title: string; lead?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(20rem,26rem)_1fr]">
      <title>{`${title} | ${BRAND.name}`}</title>
      <aside className="flex flex-col justify-between bg-brand-900 text-white">
        <div className="px-5 py-5 lg:px-9 lg:py-9">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <LogoMark inverse />
            <span className="font-display text-xl">{BRAND.name}</span>
          </Link>
          <div className="mt-20 hidden lg:block">
            <Tiffin tiers={['done', 'done', 'done', 'active']} className="h-24" title="" />
            <p className="font-display mt-6 text-3xl text-balance">Four pairs of hands between a full pot and a full plate.</p>
            <p className="mt-3 text-white/85">Donor, NGO, volunteer, household. Every handover has a time, a name and a photo.</p>
          </div>
        </div>
        <ClothBorder className="hidden lg:block" />
      </aside>
      <main className="px-4 py-8 sm:px-8 lg:px-14 lg:py-14">
        <div className={wide ? 'max-w-2xl' : 'max-w-md'}>
          <h1 className="font-display text-3xl text-brand-900">{title}</h1>
          {lead && <div className="mt-2 text-ink-700">{lead}</div>}
          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  );
}
