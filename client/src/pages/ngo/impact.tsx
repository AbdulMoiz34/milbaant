import { formatQuantity, type NgoImpact } from '@milbaant/shared';
import { ColumnChart, RankedBars, SERIES, dayLabel, weekLabel } from '@/components/domain/charts';
import { DemoTag, PageHeader, PageSkeleton, QueryView, StatStrip } from '@/components/ui/display';
import { useNgoImpact } from '@/features/donations';
import { useAccount } from '@/features/session';

export function NgoImpactPage() {
  const me = useAccount();
  const impact = useNgoImpact();
  return (
    <>
      <title>Impact</title>
      <PageHeader
        title="Impact"
        description={
          <span className="flex flex-wrap items-center gap-2">
            Counted from confirmed deliveries. {me.ngo?.isDemo && <DemoTag />}
          </span>
        }
      />
      <QueryView query={impact} skeleton={<PageSkeleton />}>
        {(i) => <Report impact={i} />}
      </QueryView>
    </>
  );
}

function Report({ impact: i }: { impact: NgoImpact }) {
  return (
    <div className="grid gap-5">
      <StatStrip
        items={[
          { label: 'Confirmed deliveries', value: i.completedDeliveries.toLocaleString('en') },
          { label: 'Households helped', value: i.householdsHelped.toLocaleString('en'), hint: 'Each counted once' },
          { label: 'People in them', value: i.peopleReached.toLocaleString('en') },
          { label: 'Usual time to deliver', value: i.medianHoursToDeliver === null ? 'No data' : `${i.medianHoursToDeliver} h`, hint: 'From posting to arrival (median)' },
          { label: 'Failed deliveries', value: i.failedDeliveries.toLocaleString('en') },
        ]}
      />
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <ColumnChart title="Confirmed deliveries per week" description="Last eight weeks" period="Week" unit="deliveries" rows={i.byWeek.map((w) => ({ label: dayLabel(w.week), full: weekLabel(w.week), deliveries: w.deliveries }))} series={[{ key: 'deliveries', label: 'Deliveries', color: SERIES.green }]} />
        <RankedBars title="By category" description="Confirmed deliveries" items={i.byCategory.map((c) => ({ label: c.name, value: c.count }))} empty="Categories appear after your first confirmed delivery." />
      </div>
      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="text-lg font-bold">Given out so far</h2>
        <p className="text-sm text-ink-500">Amounts use different units, so they are not added together.</p>
        {i.delivered.length ? (
          <ul className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
            {i.delivered.map((d) => (
              <li key={d.unit} className="font-figure text-2xl text-brand-800">
                {formatQuantity(d.amount, d.unit)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-ink-700">Nothing yet.</p>
        )}
      </section>
    </div>
  );
}
