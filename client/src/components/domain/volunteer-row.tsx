import type { ReactNode } from 'react';
import { AVAILABILITY, VEHICLE_LABEL, VERIFICATION_STATUS, type VolunteerDTO } from '@milbaant/shared';
import { Avatar, DemoTag, StatusChip } from '@/components/ui/display';
import { plural } from '@/lib/format';
import { CallLink, Rating } from './bits';

export function VolunteerRow({ volunteer: v, actions, children }: { volunteer: VolunteerDTO; actions?: ReactNode; children?: ReactNode }) {
  return (
    <li className="grid gap-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <Avatar name={v.name} className="size-11" />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-bold">
              {v.name} {v.isDemo && <DemoTag />}
            </p>
            <p className="text-sm text-ink-700">
              {VEHICLE_LABEL[v.vehicle]}, {v.ngo?.name ?? 'independent'}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-ink-700">
              <CallLink phone={v.phone} />
              <Rating value={v.rating} />
              <span>{plural(v.completedTasks, 'delivery', 'deliveries')}</span>
              {v.activeTasks > 0 && <span className="font-semibold text-accent-700">{v.activeTasks} active now</span>}
            </p>
          </div>
        </div>
        <span className="flex flex-wrap gap-1.5">
          {v.verificationStatus === 'verified' ? <StatusChip meta={AVAILABILITY[v.availability]} /> : <StatusChip meta={VERIFICATION_STATUS[v.verificationStatus]} />}
        </span>
      </div>
      <div className="grid gap-3 sm:pl-14">
        <div>
          {v.about && <p className="max-w-[65ch] text-ink-700">{v.about}</p>}
          <p className="text-sm text-ink-500">Areas: {v.serviceAreas.length ? v.serviceAreas.map((a) => a.name).join(', ') : 'none chosen yet'}</p>
        </div>
        {v.verificationNote && v.verificationStatus !== 'verified' && <p className="text-sm font-medium text-danger-700">Note: {v.verificationNote}</p>}
        {children}
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </li>
  );
}
