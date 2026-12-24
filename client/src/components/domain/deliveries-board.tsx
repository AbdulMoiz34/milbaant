import { Bike, MapPinOff, Radio } from 'lucide-react';
import { Suspense, lazy, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ASSIGNMENT_FLOW, ASSIGNMENT_STATUS, formatQuantity, type AssignmentDTO } from '@milbaant/shared';
import { Button } from '@/components/ui/button';
import { EmptyState, Pagination, QueryView, Skeleton, StatusChip } from '@/components/ui/display';
import { Segmented } from '@/components/ui/form';
import { useAssignments, useDeliveryPath } from '@/features/deliveries';
import { cn } from '@/lib/cn';
import { formatAgo, formatWhen, useNow } from '@/lib/format';
import { CallLink } from './bits';

const DeliveryMap = lazy(() => import('./delivery-map').then((m) => ({ default: m.DeliveryMap })));

const KEY = [
  { color: 'bg-brand-800', label: 'Pickup' },
  { color: 'bg-accent-600', label: 'Delivery' },
  { color: 'bg-ink-900', label: 'Volunteer, when shared' },
];

/** Live map and list of deliveries for NGOs and admins. */
export function DeliveriesBoard({ base }: { base: '/ngo' | '/admin' }) {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'closed' ? 'closed' : 'active';
  const page = Number(params.get('page') ?? 1);
  const list = useAssignments({ group: view, page, pageSize: view === 'active' ? 50 : 15 });
  const [focus, setFocus] = useState<string | null>(null);
  const linkTo = (t: AssignmentDTO) => `${base}/donations/${t.donation.id}`;
  return (
    <>
      <Segmented label="Which deliveries?" value={view} onChange={(v) => setParams({ view: v })} options={[{ value: 'active', label: 'Active' }, { value: 'closed', label: 'Ended' }]} className="mb-4 w-fit" />
      <QueryView query={list}>
        {(data) => {
          if (!data.items.length) {
            return (
              <EmptyState icon={Bike} title={view === 'active' ? 'No deliveries on the way' : 'No ended deliveries yet'}>
                {view === 'active' ? 'When a volunteer is asked to deliver something, you can follow it here.' : 'Completed, declined and failed deliveries are kept here.'}
              </EmptyState>
            );
          }
          const focused = data.items.find((t) => t.id === focus);
          return (
            <div className={cn('grid items-start gap-5', view === 'active' && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]')}>
              {view === 'active' && (
                <div className="lg:sticky lg:top-20 lg:order-2">
                  <Suspense fallback={<Skeleton className="h-96" />}>
                    <FocusedMap tasks={focused ? [focused] : data.items} focused={focused} linkTo={linkTo} />
                  </Suspense>
                  <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-700">
                    {KEY.map((k) => (
                      <li key={k.label} className="flex items-center gap-1.5">
                        <span aria-hidden className={cn('size-2.5 rounded-full', k.color)} /> {k.label}
                      </li>
                    ))}
                    {focused && (
                      <li>
                        <Button variant="quiet" size="sm" onClick={() => setFocus(null)}>
                          Show all
                        </Button>
                      </li>
                    )}
                  </ul>
                </div>
              )}
              <div className="lg:order-1">
                <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                  {data.items.map((t) => (
                    <DeliveryItem key={t.id} task={t} to={linkTo(t)} focused={focus === t.id} {...(view === 'active' ? { onFocus: () => setFocus(focus === t.id ? null : t.id) } : {})} />
                  ))}
                </ul>
                <Pagination {...data} onPage={(p) => setParams({ view, page: String(p) })} />
              </div>
            </div>
          );
        }}
      </QueryView>
    </>
  );
}

function FocusedMap({ tasks, focused, linkTo }: { tasks: AssignmentDTO[]; focused: AssignmentDTO | undefined; linkTo: (t: AssignmentDTO) => string }) {
  const path = useDeliveryPath(focused?.id, Boolean(focused?.locationSharing));
  return <DeliveryMap tasks={tasks} linkTo={linkTo} className="h-80 lg:h-[30rem]" {...(focused && path.data ? { path: path.data } : {})} />;
}

function DeliveryItem({ task: t, to, focused, onFocus }: { task: AssignmentDTO; to: string; focused: boolean; onFocus?: () => void }) {
  useNow();
  const step = ASSIGNMENT_FLOW.indexOf(t.status);
  const last = t.history.at(-1);
  const travelling = ['en_route_pickup', 'picked_up', 'en_route_delivery'].includes(t.status);
  return (
    <li className={cn('grid gap-2.5 p-4 sm:p-5', focused && 'bg-brand-50')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link to={to} className="font-bold underline-offset-4 hover:underline">
            {t.donation.title}
          </Link>
          <p className="text-sm text-ink-700">
            {formatQuantity(t.amount, t.unit)}, {t.pickup.area.name} to {t.dropoff.area?.name}
          </p>
        </div>
        <StatusChip meta={ASSIGNMENT_STATUS[t.status]} />
      </div>
      {step >= 0 && (
        <ol aria-label={`Step ${step + 1} of ${ASSIGNMENT_FLOW.length}`} className="flex gap-1">
          {ASSIGNMENT_FLOW.map((s, i) => (
            <li key={s} title={ASSIGNMENT_STATUS[s].label} className={cn('h-1.5 flex-1 rounded-full', i < step || t.status === 'delivered' ? 'bg-brand-600' : i === step ? 'bg-accent-500' : 'bg-steel-200')} />
          ))}
        </ol>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-700">
        <span className="font-semibold">{t.volunteer.name}</span>
        {t.volunteer.phone && <CallLink phone={t.volunteer.phone} />}
        {last && <span>Updated {formatWhen(last.at)}</span>}
        <span className="text-ink-500">{t.code}</span>
      </div>
      {onFocus && travelling && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          {t.lastLocation ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-brand-800">
              <Radio className="size-4" aria-hidden /> Last position {formatAgo(t.lastLocation.recordedAt)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-ink-500">
              <MapPinOff className="size-4" aria-hidden /> {t.locationSharing ? 'Waiting for the first position' : 'Location not shared. Follow the status instead.'}
            </span>
          )}
        </div>
      )}
      {onFocus && (
        <Button variant="secondary" size="sm" className="justify-self-start" aria-pressed={focused} onClick={onFocus}>
          {focused ? 'Show all on map' : 'Show on map'}
        </Button>
      )}
    </li>
  );
}
