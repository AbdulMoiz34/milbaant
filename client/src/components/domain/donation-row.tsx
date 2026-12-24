import { Package } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { DONATION_STATUS, donationTiers, formatDistance, formatQuantity, type DonationDTO } from '@milbaant/shared';
import { DemoTag, StatusChip } from '@/components/ui/display';
import { formatAgo } from '@/lib/format';
import { Deadline } from './bits';
import { CategoryIcon } from './category-icon';
import { Photo } from './photos';
import { Tiffin } from './tiffin';

/** One donation in a list. The whole row opens it. */
export function DonationRow({ donation: d, to, showDonor, action, statusLabel }: { donation: DonationDTO; to: string; showDonor?: boolean; action?: ReactNode; statusLabel?: string }) {
  const open = d.status === 'submitted' || d.status === 'accepted' || d.status === 'allocated' || d.status === 'assigned';
  return (
    <li className="group relative grid grid-cols-[5.5rem_1fr] gap-x-4 gap-y-3 p-4 transition-colors hover:bg-paper sm:grid-cols-[7.5rem_1fr_auto] sm:items-center sm:p-5">
      <div className="self-start overflow-hidden rounded-md bg-sunken sm:self-center">
        {d.images[0] ? (
          <Photo image={d.images[0]} alt="" className="aspect-4/3 w-full" />
        ) : (
          <span className="grid aspect-4/3 place-items-center text-steel-400">
            <Package className="size-7" strokeWidth={1.6} aria-hidden />
          </span>
        )}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Link to={to} className="text-lg leading-6 font-bold text-ink-900 group-hover:underline after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-md focus-visible:after:outline-3 focus-visible:after:outline-offset-[-3px] focus-visible:after:outline-accent-500">
            {d.title}
          </Link>
          {d.isDemo && <DemoTag />}
        </div>
        <p className="font-figure mt-1 text-lg leading-6 text-brand-800">{formatQuantity(d.quantity.amount, d.quantity.unit)}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-ink-700">
          <span className="inline-flex items-center gap-1.5">
            <CategoryIcon name={d.category.icon} className="size-4 text-ink-500" /> {d.category.name}
          </span>
          <span>
            {d.pickup.area.name}
            {d.distanceKm !== undefined && ` (${formatDistance(d.distanceKm)} away)`}
          </span>
          {showDonor && <span>{d.donor.name}</span>}
          <span className="text-ink-500">
            {d.code}, {formatAgo(d.createdAt)}
          </span>
        </p>
        {open && <Deadline label="Pick up before" at={d.pickup.windowEnd} className="mt-1.5" />}
      </div>
      <div className="relative col-span-2 flex flex-wrap items-center justify-between gap-3 sm:col-span-1 sm:flex-col sm:items-end sm:justify-center">
        <span className="flex items-center gap-2.5">
          {statusLabel ? <span className="text-sm font-semibold text-accent-700">{statusLabel}</span> : <StatusChip meta={DONATION_STATUS[d.status]} />}
          <Tiffin tiers={donationTiers(d.status)} />
        </span>
        {action}
      </div>
    </li>
  );
}

export const DonationList = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">{children}</ul>;
