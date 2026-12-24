import { Bike, ChevronRight, History, Moon, ShieldAlert } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { ASSIGNMENT_STATUS, AVAILABILITIES, AVAILABILITY, DOCUMENT_TYPE_LABEL, VERIFICATION_STATUS, formatQuantity, nextAssignmentStatus, type AssignmentDTO, type Availability } from '@milbaant/shared';
import { Deadline } from '@/components/domain/bits';
import { MyDocuments } from '@/components/domain/documents';
import { Photo } from '@/components/domain/photos';
import { Button } from '@/components/ui/button';
import { DemoTag, EmptyState, Notice, PageHeader, Pagination, Panel, QueryView, StatStrip, StatusChip } from '@/components/ui/display';
import { useAssignments } from '@/features/deliveries';
import { useAvailability } from '@/features/organisations';
import { useAccount } from '@/features/session';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';

const HINT: Record<Availability, string> = {
  available: 'NGOs can ask you to deliver.',
  busy: 'You keep your current deliveries. Nobody asks you for new ones.',
  offline: 'You do not receive new deliveries.',
};

export function VolunteerHomePage() {
  const me = useAccount();
  const v = me.volunteer;
  const tasks = useAssignments({ group: 'active', pageSize: 20 });
  const availability = useAvailability();
  const verified = v?.verificationStatus === 'verified';
  const current = availability.isPending ? availability.variables : v?.availability;
  return (
    <div className="max-w-3xl">
      <title>My deliveries</title>
      <PageHeader title={`Hello, ${me.name.split(' ')[0]}`} />
      {v && !verified && <NotVerified />}
      {v && verified && (
        <section aria-label="Availability" className="mb-7 rounded-xl bg-brand-900 p-5 text-white sm:p-6">
          <div role="radiogroup" aria-label="Your availability" className="grid grid-cols-3 gap-1 rounded-lg bg-white/10 p-1">
            {AVAILABILITIES.map((a) => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={current === a}
                disabled={availability.isPending}
                onClick={() => current !== a && availability.mutate(a)}
                className={cn('flex min-h-12 items-center justify-center gap-2 rounded-md font-semibold text-white/85 hover:text-white', current === a && (a === 'available' ? 'bg-brand-500 !text-brand-950' : a === 'busy' ? 'bg-accent-500 !text-brand-950' : 'bg-paper !text-ink-900'))}
              >
                {AVAILABILITY[a].label}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-white/85" aria-live="polite">
            {current ? HINT[current] : ''}
          </p>
        </section>
      )}
      <h2 className="mb-3 text-xl font-bold">Your deliveries</h2>
      <QueryView query={tasks}>
        {(data) =>
          data.items.length ? (
            <ul className="grid gap-4">
              {data.items.map((t) => (
                <TaskCard key={t.id} task={t} />
              ))}
            </ul>
          ) : (
            <EmptyState icon={v?.availability === 'available' ? Bike : Moon} title="No deliveries right now">
              {!verified ? 'You can be asked to deliver as soon as you are verified.' : v?.availability === 'available' ? 'You are available. We notify you as soon as an NGO needs you.' : 'Switch to Available when you have time.'}
            </EmptyState>
          )
        }
      </QueryView>
    </div>
  );
}

function TaskCard({ task: t }: { task: AssignmentDTO }) {
  const fresh = t.status === 'assigned';
  const next = nextAssignmentStatus(t.status);
  return (
    <li className={cn('overflow-hidden rounded-lg border bg-surface', fresh ? 'border-accent-500 ring-1 ring-accent-500' : 'border-line')}>
      <div className="grid grid-cols-[1fr_auto] gap-4 p-4 sm:p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip meta={ASSIGNMENT_STATUS[t.status]} />
          </div>
          <h3 className="mt-2 text-xl leading-tight font-bold">{t.donation.title}</h3>
          <p className="font-figure text-lg text-brand-800">{formatQuantity(t.amount, t.unit)}</p>
          <p className="mt-1 text-ink-700">
            {t.pickup.area.name} to {t.dropoff.area?.name}
          </p>
          {['assigned', 'accepted', 'en_route_pickup'].includes(t.status) && <Deadline label="Collect before" at={t.pickup.windowEnd} className="mt-1" />}
          {['picked_up', 'en_route_delivery'].includes(t.status) && t.donation.safeUntil && <Deadline label="Safe until" at={t.donation.safeUntil} className="mt-1" />}
        </div>
        {t.donation.image && <Photo image={t.donation.image} alt="" className="size-24 rounded-md sm:size-28" />}
      </div>
      <div className="border-t border-line p-3">
        <Button asChild block size="lg" variant={fresh ? 'accent' : 'primary'}>
          <Link to={`/volunteer/tasks/${t.id}`}>
            {fresh ? 'See and accept' : next ? `Next: ${ASSIGNMENT_STATUS[next].action.toLowerCase()}` : 'Open'} <ChevronRight aria-hidden />
          </Link>
        </Button>
      </div>
    </li>
  );
}

function NotVerified() {
  const { volunteer } = useAccount();
  const rejected = volunteer?.verificationStatus !== 'pending';
  return (
    <div className="mb-6">
      <Notice
        tone={rejected ? 'problem' : 'attention'}
        icon={ShieldAlert}
        title={rejected ? VERIFICATION_STATUS[volunteer!.verificationStatus].label : 'Waiting for verification'}
        action={
          <Button asChild size="sm" variant="secondary">
            <Link to="/volunteer/verification">Add your documents</Link>
          </Button>
        }
      >
        {volunteer?.verificationNote ?? `${volunteer?.ngo?.name ?? 'An admin'} checks your details before your first delivery.`}
      </Notice>
    </div>
  );
}

export function VolunteerHistoryPage() {
  const me = useAccount();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1);
  const list = useAssignments({ group: 'closed', page, pageSize: 15 });
  const v = me.volunteer!;
  return (
    <div className="max-w-3xl">
      <title>History</title>
      <PageHeader title="Your contribution" />
      <StatStrip items={[{ label: v.completedTasks === 1 ? 'Delivery made' : 'Deliveries made', value: v.completedTasks }, { label: 'Active now', value: v.activeTasks }, { label: 'Your rating', value: v.rating ? v.rating.average.toFixed(1) : 'None yet', ...(v.rating ? { hint: `From ${v.rating.count} ${v.rating.count === 1 ? 'person' : 'people'}` } : {}) }]} />
      <h2 className="mt-8 mb-3 text-xl font-bold">Past deliveries</h2>
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                {data.items.map((t) => (
                  <li key={t.id} className="relative flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-paper">
                    <div>
                      <Link to={`/volunteer/tasks/${t.id}`} className="font-bold after:absolute after:inset-0">
                        {t.donation.title}
                      </Link>
                      <p className="text-sm text-ink-700">
                        {formatQuantity(t.amount, t.unit)}, {t.pickup.area.name} to {t.dropoff.area?.name}
                      </p>
                      <p className="text-sm text-ink-500">
                        {t.code}, {formatDate(t.updatedAt)}
                      </p>
                    </div>
                    <StatusChip meta={ASSIGNMENT_STATUS[t.status]} />
                  </li>
                ))}
              </ul>
              <Pagination {...data} onPage={(p) => setParams({ page: String(p) })} />
            </>
          ) : (
            <EmptyState icon={History} title="No past deliveries yet">
              Your completed deliveries are kept here.
            </EmptyState>
          )
        }
      </QueryView>
    </div>
  );
}

export function VolunteerVerificationPage() {
  const { volunteer, isDemo } = useAccount();
  const v = volunteer!;
  return (
    <div className="max-w-3xl">
      <title>Verification</title>
      <PageHeader title="Verification" description={`${v.ngo?.name ?? 'A platform admin'} checks who you are, so donors and households can trust you.`} actions={<span className="flex items-center gap-2">{isDemo && <DemoTag />}<StatusChip meta={VERIFICATION_STATUS[v.verificationStatus]} className="text-sm" /></span>} />
      {v.verificationNote && v.verificationStatus !== 'verified' && (
        <div className="mb-5">
          <Notice tone="problem" title="Note about your application">
            {v.verificationNote}
          </Notice>
        </div>
      )}
      <Panel title="Your documents" description={`Add your ${DOCUMENT_TYPE_LABEL.volunteer_id.toLowerCase()}, and your driving licence if you use a vehicle.`}>
        <MyDocuments types={['volunteer_id', 'driving_licence', 'other']} />
      </Panel>
    </div>
  );
}
