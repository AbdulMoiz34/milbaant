import { Download } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { FAILURE_REASON_LABEL, formatQuantity, type AdminReport } from '@milbaant/shared';
import { ColumnChart, MiniTable, RankedBars, SERIES, dayLabel, weekLabel } from '@/components/domain/charts';
import { Button } from '@/components/ui/button';
import { DemoTag, Notice, PageHeader, PageSkeleton, Panel, QueryView, StatStrip } from '@/components/ui/display';
import { Field, Input, Segmented } from '@/components/ui/form';
import { useAdminOverview, useReport } from '@/features/admin';
import { mediaUrl, toQuery } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatMinutes } from '@/lib/format';

const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return dayOf(d);
};
const PRESETS = { '7': 'Last 7 days', '30': 'Last 30 days', '90': 'Last 90 days' } as const;
type Preset = keyof typeof PRESETS | 'custom';

export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const to = params.get('to') ?? daysAgo(0);
  const from = params.get('from') ?? daysAgo(29);
  const preset: Preset = to === daysAgo(0) ? ((Object.keys(PRESETS) as (keyof typeof PRESETS)[]).find((p) => from === daysAgo(Number(p) - 1)) ?? 'custom') : 'custom';
  const report = useReport({ from, to });
  const overview = useAdminOverview();
  const setRange = (range: { from: string; to: string }) => setParams(range, { replace: true });
  return (
    <>
      <title>Analytics</title>
      <PageHeader title="Analytics" {...(overview.data?.includesDemoData ? { description: <span className="flex flex-wrap items-center gap-2">These numbers include sample records. <DemoTag /></span> } : {})} />
      <div className="mb-6 flex flex-wrap items-end gap-x-4 gap-y-3 rounded-lg border border-line bg-surface p-4">
        <Segmented<Preset> label="Period" value={preset} onChange={(p) => p !== 'custom' && setRange({ from: daysAgo(Number(p) - 1), to: daysAgo(0) })} options={(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((p) => ({ value: p, label: PRESETS[p] }))} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <Input type="date" value={from} max={to} onChange={(e) => e.target.value && setRange({ from: e.target.value, to })} />
          </Field>
          <Field label="To">
            <Input type="date" value={to} min={from} max={daysAgo(0)} onChange={(e) => e.target.value && setRange({ from, to: e.target.value })} />
          </Field>
        </div>
      </div>
      <QueryView query={report} skeleton={<PageSkeleton />}>
        {(r) => (
          <div className={cn('transition-opacity', report.isPlaceholderData && 'opacity-60')}>
            <Report report={r} query={toQuery({ from, to })} />
          </div>
        )}
      </QueryView>
    </>
  );
}

function Report({ report: r, query }: { report: AdminReport; query: string }) {
  const d = r.donations;
  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Donations</h2>
        <StatStrip
          items={[
            { label: 'Posted', value: d.posted },
            { label: 'Accepted by an NGO', value: d.accepted },
            { label: 'Completed', value: d.completed },
            { label: 'Cancelled', value: d.cancelled },
            { label: 'Expired', value: d.expired },
            { label: 'Failed', value: d.failed },
          ]}
        />
      </section>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <ColumnChart
          title="Posted and completed"
          description="Donations per week"
          period="Week"
          unit="donations"
          rows={r.byWeek.map((w) => ({ label: dayLabel(w.week), full: weekLabel(w.week), posted: w.posted, completed: w.completed }))}
          series={[
            { key: 'posted', label: 'Posted', color: SERIES.orange },
            { key: 'completed', label: 'Completed', color: SERIES.green },
          ]}
        />
        <Panel title="How fast" description="The usual time for each step (median)">
          <dl className="grid divide-y divide-line">
            {[
              { label: 'From posting to an NGO accepting', value: r.medianMinutes.toAccept },
              { label: 'From accepting to pickup', value: r.medianMinutes.toPickup },
              { label: 'From pickup to the household', value: r.medianMinutes.toDeliver },
            ].map((s) => (
              <div key={s.label} className="flex flex-col-reverse py-3 first:pt-0 last:pb-0">
                <dt className="text-sm text-ink-700">{s.label}</dt>
                <dd className={cn('font-figure text-2xl', s.value === null && 'text-ink-400')}>{formatMinutes(s.value)}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Requests from households</h2>
        <StatStrip
          items={[
            { label: 'Sent', value: r.requests.submitted },
            { label: 'Approved', value: r.requests.approved },
            { label: 'Received', value: r.requests.received },
            { label: 'Not approved', value: r.requests.rejected },
          ]}
        />
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <RankedBars title="Categories" description="Donations posted" items={r.byCategory.map((c) => ({ label: c.name, value: c.posted, note: `${c.completed} completed in this period` }))} />
        <Panel title="Areas" description="Where food is offered and where it is asked for">
          {r.byArea.length ? <MiniTable head={['Area', 'Donations', 'Requests']} rows={r.byArea.map((a) => [a.name, a.donations, a.requests])} /> : <p className="text-ink-500">Nothing in this period yet.</p>}
        </Panel>
        <Panel title="NGOs">
          {r.ngos.length ? <MiniTable head={['NGO', 'Accepted', 'Completed', 'Failed deliveries']} rows={r.ngos.map((n) => [n.name, n.accepted, n.completed, n.failedDeliveries])} /> : <p className="text-ink-500">No NGO accepted a donation in this period.</p>}
        </Panel>
        <RankedBars title="Why deliveries failed" items={r.failureReasons.map((f) => ({ label: FAILURE_REASON_LABEL[f.reason], value: f.count }))} empty="No failed deliveries in this period." />
      </div>
      <Panel title="Given out in this period" description="Counted from confirmed deliveries. Different units are not added together.">
        {r.delivered.length ? (
          <ul className="flex flex-wrap gap-x-10 gap-y-3">
            {r.delivered.map((x) => (
              <li key={x.unit} className="font-figure text-2xl text-brand-800">
                {formatQuantity(x.amount, x.unit)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-700">Nothing yet.</p>
        )}
      </Panel>
      <Panel title="Download" description="Spreadsheet files (CSV) for this period, without names, phone numbers or addresses of households.">
        <div className="flex flex-wrap gap-2">
          {(['donations', 'requests', 'deliveries'] as const).map((kind) => (
            <Button key={kind} asChild variant="secondary">
              <a href={mediaUrl(`/api/admin/reports/export/${kind}${query}`)} download>
                <Download aria-hidden /> {{ donations: 'Donations', requests: 'Requests', deliveries: 'Deliveries' }[kind]}
              </a>
            </Button>
          ))}
        </div>
        <div className="mt-4">
          <Notice>Every download is recorded in the audit log.</Notice>
        </div>
      </Panel>
    </div>
  );
}
