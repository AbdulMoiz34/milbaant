import { ChevronRight, CircleCheckBig, PackageSearch } from 'lucide-react';
import { Link } from 'react-router';
import { PIPELINE_LABEL, PIPELINE_STAGES, type NgoOverview } from '@milbaant/shared';
import { DonationList, DonationRow } from '@/components/domain/donation-row';
import { EmptyState, PageHeader, PageSkeleton, Panel, QueryView } from '@/components/ui/display';
import { useNgoOverview } from '@/features/donations';
import { useAccount } from '@/features/session';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { VerificationNotice } from './verification-notice';

export function NgoOverviewPage() {
  const me = useAccount();
  const overview = useNgoOverview();
  return (
    <>
      <title>Overview</title>
      <PageHeader title={me.ngo?.name ?? 'Overview'} />
      <VerificationNotice />
      <QueryView query={overview} skeleton={<PageSkeleton />}>
        {(o) => (
          <div className="grid gap-8">
            <Pipeline pipeline={o.pipeline} />
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <Panel title="Needs you now" flush>
                {o.needsAction.length ? (
                  <ul className="divide-y divide-line">
                    {o.needsAction.map((a) => (
                      <li key={`${a.kind}-${a.id}`}>
                        <Link to={a.link} className="flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-paper focus-visible:outline-offset-[-3px]">
                          <span aria-hidden className={cn('h-9 w-1.5 shrink-0 rounded-full', a.kind === 'failed' ? 'bg-danger-600' : a.kind === 'verify' ? 'bg-brand-500' : 'bg-accent-500')} />
                          <span className="min-w-0 flex-1">
                            <span className="block font-bold">{a.title}</span>
                            <span className="block text-sm text-ink-700">{a.detail}</span>
                          </span>
                          <ChevronRight className="size-5 text-ink-400" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="flex items-center gap-2.5 p-5 text-ink-700">
                    <CircleCheckBig className="size-5 text-brand-600" aria-hidden /> Nothing is waiting for you.
                  </p>
                )}
              </Panel>
              <dl className="divide-y divide-line rounded-lg border border-line bg-surface">
                <Figure to="/ngo/requests" value={o.requests.open} label="Open requests in your areas" note={o.requests.mine ? `${o.requests.mine} more with you, in review or approved` : undefined} />
                <Figure to="/ngo/deliveries" value={o.activeDeliveries} label={o.activeDeliveries === 1 ? 'Active delivery' : 'Active deliveries'} />
                <Figure to="/ngo/volunteers" value={o.volunteers.available} label={o.volunteers.available === 1 ? 'Volunteer available now' : 'Volunteers available now'} note={[`${o.volunteers.total} verified in your team`, ...(o.volunteers.pending ? [`${plural(o.volunteers.pending, 'applicant')} waiting for you`] : [])].join(', ')} />
              </dl>
            </div>
            <section>
              <div className="mb-3 flex items-baseline justify-between gap-4">
                <h2 className="text-xl font-bold">Most urgent donations</h2>
                <Link to="/ngo/donations" className="text-sm font-semibold text-brand-800 underline underline-offset-4">
                  See all
                </Link>
              </div>
              {o.urgent.length ? (
                <DonationList>
                  {o.urgent.map((d) => (
                    <DonationRow key={d.id} donation={d} to={`/ngo/donations/${d.id}`} showDonor statusLabel={d.stage === 'review' ? 'In review' : 'New'} />
                  ))}
                </DonationList>
              ) : (
                <EmptyState icon={PackageSearch} title="No open donations in your areas">
                  You get a notification as soon as someone posts one.
                </EmptyState>
              )}
            </section>
          </div>
        )}
      </QueryView>
    </>
  );
}

function Figure({ to, value, label, note }: { to: string; value: number; label: string; note?: string | undefined }) {
  return (
    <div className="relative flex items-center gap-4 px-5 py-3.5 hover:bg-paper">
      <dd className="font-figure order-first min-w-10 text-2xl">{value}</dd>
      <dt className="flex-1 text-sm">
        <Link to={to} className="font-semibold after:absolute after:inset-0">
          {label}
        </Link>
        {note && <span className="block text-ink-500">{note}</span>}
      </dt>
      <ChevronRight className="size-5 text-ink-400" aria-hidden />
    </div>
  );
}

/** The seven stages of an NGO's work, each a link to the donations in it. */
function Pipeline({ pipeline }: { pipeline: NgoOverview['pipeline'] }) {
  return (
    <nav aria-label="Donations by stage" className="relative -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ol className="flex min-w-max overflow-hidden rounded-lg border border-line bg-surface lg:min-w-0">
        {PIPELINE_STAGES.map((stage, i) => {
          const count = pipeline[stage];
          return (
            <li key={stage} className={cn('relative flex-1', i > 0 && 'border-l border-line')}>
              <Link to={`/ngo/donations?stage=${stage}`} className="block h-full min-w-28 px-4 py-3.5 hover:bg-paper focus-visible:outline-offset-[-3px]">
                <span className={cn('font-figure block text-2xl', count === 0 ? 'text-ink-400' : stage === 'new' ? 'text-accent-600' : 'text-brand-800')}>{count}</span>
                <span className="block text-sm text-ink-700">{PIPELINE_LABEL[stage]}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
