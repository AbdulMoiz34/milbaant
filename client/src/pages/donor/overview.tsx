import { Mic, Package } from 'lucide-react';
import { Link } from 'react-router';
import { DonationList, DonationRow } from '@/components/domain/donation-row';
import { Button } from '@/components/ui/button';
import { EmptyState, PageHeader, PageSkeleton, QueryView, StatStrip } from '@/components/ui/display';
import { useDonorOverview } from '@/features/donations';
import { useAccount } from '@/features/session';

export function DonorOverviewPage() {
  const me = useAccount();
  const overview = useDonorOverview();
  return (
    <>
      <title>Overview</title>
      <PageHeader title={`Welcome, ${me.name.split(' ')[0]}`} />
      <section className="flex flex-wrap items-center gap-x-6 gap-y-5 rounded-xl bg-brand-900 p-6 text-white sm:p-8">
        <Link to="/donor/donate?mode=voice" className="group flex flex-1 items-center gap-5 rounded-lg focus-visible:outline-offset-6">
          <span className="grid size-20 shrink-0 place-items-center rounded-full bg-accent-500 text-brand-950 transition-transform group-hover:scale-105 sm:size-24">
            <Mic className="size-9 sm:size-11" strokeWidth={2} aria-hidden />
          </span>
          <span>
            <span className="font-display block text-2xl leading-tight sm:text-3xl">Donate using voice</span>
            <span className="urdu block text-lg text-white/85" lang="ur">
              بول کر عطیہ کریں
            </span>
          </span>
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="inverse">
            <Link to="/donor/donate?mode=text">Type it</Link>
          </Button>
          <Button asChild variant="inverse">
            <Link to="/donor/donate?mode=form">Fill in the form</Link>
          </Button>
        </div>
      </section>

      <QueryView query={overview} skeleton={<div className="mt-6"><PageSkeleton /></div>}>
        {(o) => (
          <div className="mt-6 grid gap-8">
            <StatStrip
              items={[
                { label: 'Active now', value: o.counts.active },
                { label: 'Completed', value: o.counts.completed },
                { label: o.counts.householdsHelped === 1 ? 'Household reached' : 'Households reached', value: o.counts.householdsHelped },
                { label: 'Cancelled or expired', value: o.counts.cancelled },
              ]}
            />
            <section>
              <h2 className="mb-3 text-xl font-bold">Active donations</h2>
              {o.active.length ? (
                <DonationList>
                  {o.active.map((d) => (
                    <DonationRow key={d.id} donation={d} to={`/donor/donations/${d.id}`} />
                  ))}
                </DonationList>
              ) : (
                <EmptyState icon={Package} title="Nothing active right now" action={<Button asChild><Link to="/donor/donate">Donate food</Link></Button>}>
                  When you post a donation, you can follow it here until it arrives.
                </EmptyState>
              )}
            </section>
            {o.recent.length > 0 && (
              <section>
                <div className="mb-3 flex items-baseline justify-between gap-4">
                  <h2 className="text-xl font-bold">Finished</h2>
                  <Link to="/donor/donations?view=closed" className="text-sm font-semibold text-brand-800 underline underline-offset-4">
                    See all
                  </Link>
                </div>
                <DonationList>
                  {o.recent.map((d) => (
                    <DonationRow key={d.id} donation={d} to={`/donor/donations/${d.id}`} />
                  ))}
                </DonationList>
              </section>
            )}
          </div>
        )}
      </QueryView>
    </>
  );
}
