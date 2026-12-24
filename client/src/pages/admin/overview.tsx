import { BadgeCheck, ChevronRight, CircleCheckBig, Clock, MessageSquareWarning, Sparkles, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { DONATION_STATUS, type AdminOverview, type InsightsResult } from '@milbaant/shared';
import { ColumnChart, RankedBars, SERIES, dayLabel } from '@/components/domain/charts';
import { DemoTag, ErrorState, PageHeader, PageSkeleton, Panel, QueryView, Skeleton, StatStrip } from '@/components/ui/display';
import { useAdminOverview, useInsights } from '@/features/admin';
import { cn } from '@/lib/cn';
import { formatAgo } from '@/lib/format';

const KIND: Record<string, { icon: LucideIcon; color: string }> = {
  delivery: { icon: TriangleAlert, color: 'text-danger-600' },
  complaint: { icon: MessageSquareWarning, color: 'text-accent-600' },
  verification: { icon: BadgeCheck, color: 'text-brand-700' },
  waiting: { icon: Clock, color: 'text-accent-600' },
};

export function AdminOverviewPage() {
  const overview = useAdminOverview();
  return (
    <>
      <title>Platform overview</title>
      <PageHeader title="Platform overview" {...(overview.data?.includesDemoData ? { description: <span className="flex flex-wrap items-center gap-2">These numbers include sample records. <DemoTag /></span> } : {})} />
      <QueryView query={overview} skeleton={<PageSkeleton />}>
        {(o) => <Overview data={o} />}
      </QueryView>
    </>
  );
}

function Overview({ data: o }: { data: AdminOverview }) {
  const t = o.totals;
  return (
    <div className="grid gap-6">
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel title="Waiting for a decision" flush>
          <dl className="grid grid-cols-2 border-b border-line lg:grid-cols-4">
            <Pending to="/admin/verifications" value={o.pending.ngos} label="NGOs to verify" />
            <Pending to="/admin/verifications?kind=volunteers" value={o.pending.volunteers} label="Volunteers to verify" />
            <Pending to="/admin/requests?status=submitted,in_review" value={o.pending.requests} label="Requests in review" />
            <Pending to="/admin/complaints" value={o.pending.complaints} label="Problem reports" />
          </dl>
          {o.attention.length ? (
            <ul className="divide-y divide-line">
              {o.attention.map((a) => {
                const { icon: Icon, color } = KIND[a.kind] ?? KIND.waiting!;
                return (
                  <li key={a.id}>
                    <Link to={a.link} className="flex min-h-14 items-center gap-3.5 px-5 py-3 hover:bg-paper focus-visible:outline-offset-[-3px]">
                      <Icon className={cn('size-5 shrink-0', color)} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{a.title}</span>
                        <span className="line-clamp-1 text-sm text-ink-700">{a.detail}</span>
                      </span>
                      <span className="hidden text-sm whitespace-nowrap text-ink-500 sm:block">{formatAgo(a.at)}</span>
                      <ChevronRight className="size-5 shrink-0 text-ink-400" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="flex items-center gap-2.5 p-5 text-ink-700">
              <CircleCheckBig className="size-5 text-brand-600" aria-hidden /> Nothing needs your attention.
            </p>
          )}
        </Panel>
        <Insights />
      </div>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Donations</h2>
        <StatStrip
          items={[
            { label: 'Posted in total', value: t.donations, to: '/admin/donations' },
            { label: 'Active now', value: t.activeDonations, to: '/admin/donations?group=active' },
            { label: 'Completed deliveries', value: t.completedDeliveries, to: '/admin/deliveries?view=closed' },
            { label: 'Cancelled by donors', value: t.cancelledDonations, to: '/admin/donations?status=cancelled' },
            { label: 'Expired or failed', value: t.expiredDonations + t.failedDonations, to: '/admin/donations?status=expired,failed' },
            { label: 'Failed deliveries', value: t.failedDeliveries, hint: 'Some were tried again later' },
          ]}
        />
      </section>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <ColumnChart
          title="Posted and completed"
          description="Donations per day, last 14 days"
          period="Day"
          unit="donations"
          rows={o.donationsByDay.map((d) => ({ label: dayLabel(d.day), full: dayLabel(d.day), posted: d.posted, completed: d.completed }))}
          series={[
            { key: 'posted', label: 'Posted', color: SERIES.orange },
            { key: 'completed', label: 'Completed', color: SERIES.green },
          ]}
        />
        <RankedBars title="Where donations stand" description="All donations by status" items={[...o.statusBreakdown].sort((a, b) => b.count - a.count).map((s) => ({ label: DONATION_STATUS[s.status].label, value: s.count }))} />
      </div>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">People</h2>
        <StatStrip
          items={[
            { label: 'Donors', value: t.donors, to: '/admin/users?role=donor' },
            { label: 'NGOs', value: t.ngos, to: '/admin/verifications' },
            { label: 'Volunteers', value: t.volunteers, to: '/admin/users?role=volunteer' },
            { label: 'Beneficiaries', value: t.beneficiaries, to: '/admin/users?role=beneficiary' },
          ]}
        />
      </section>
    </div>
  );
}

function Pending({ to, value, label }: { to: string; value: number; label: string }) {
  return (
    <div className="relative flex flex-col-reverse justify-end border-line px-5 py-3.5 not-first:border-l hover:bg-paper max-lg:nth-3:border-l-0 max-lg:nth-[n+3]:border-t">
      <dt className="text-sm">
        <Link to={to} className="text-ink-700 after:absolute after:inset-0">
          {label}
        </Link>
      </dt>
      <dd className={cn('font-figure text-2xl', value ? 'text-accent-600' : 'text-ink-400')}>{value}</dd>
    </div>
  );
}

const TONE: Record<InsightsResult['points'][number]['tone'], string> = { good: 'bg-brand-600', watch: 'bg-accent-500', act: 'bg-danger-600' };
const TONE_WORD: Record<InsightsResult['points'][number]['tone'], string> = { good: 'Going well', watch: 'Keep an eye on', act: 'Act now' };

const TONE_ORDER: InsightsResult['points'][number]['tone'][] = ['act', 'watch', 'good'];

function Insights() {
  const insights = useInsights();
  if (insights.error) return <ErrorState error={insights.error} onRetry={() => void insights.refetch()} />;
  const i = insights.data;
  return (
    <section className="rounded-lg bg-brand-900 p-5 text-white">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Sparkles className="size-5 text-accent-500" aria-hidden /> What the numbers say
      </h2>
      {i ? (
        <>
          <p className="mt-2 text-white/90">{i.summary}</p>
          <ul className="mt-4 grid gap-3.5">
            {[...i.points].sort((a, b) => TONE_ORDER.indexOf(a.tone) - TONE_ORDER.indexOf(b.tone)).map((p) => (
              <li key={p.title} className="grid grid-cols-[.75rem_1fr] gap-3">
                <span aria-hidden className={cn('mt-1.5 size-3 rounded-full ring-2 ring-white/25', TONE[p.tone])} />
                <span>
                  <span className="block font-semibold">
                    <span className="sr-only">{TONE_WORD[p.tone]}: </span>
                    {p.title}
                  </span>
                  <span className="block text-sm text-white/80">{p.detail}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-white/15 pt-3 text-xs text-white/75">{i.source === 'ai' ? 'Written by AI from this platform’s own figures. Check before acting.' : 'Calculated from this platform’s own figures.'}</p>
        </>
      ) : (
        <div className="mt-4 grid gap-3">
          <Skeleton className="h-5 bg-white/15" />
          <Skeleton className="h-16 bg-white/15" />
          <Skeleton className="h-16 bg-white/15" />
        </div>
      )}
    </section>
  );
}
