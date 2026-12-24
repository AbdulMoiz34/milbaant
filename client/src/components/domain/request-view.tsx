import { ArrowLeft, Bike, Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ALLOCATION_STATUS, REQUEST_STATUS, REQUEST_URGENCY_LABEL, VEHICLE_LABEL, formatDistance, formatQuantity, navigationUrl, type HouseholdContact, type RequestDTO, type RequestDetailDTO } from '@milbaant/shared';
import { DemoTag, Facts, Panel, StatusChip } from '@/components/ui/display';
import { formatAgo } from '@/lib/format';
import { CallLink, Timeline } from './bits';
import { CategoryIcon } from './category-icon';
import { Gallery } from './photos';

export function RequestRow({ request: r, to, action }: { request: RequestDTO; to: string; action?: ReactNode }) {
  return (
    <li className="group relative grid gap-3 p-4 transition-colors hover:bg-paper sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
      <div className="flex gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-md bg-brand-50 text-brand-700">
          <CategoryIcon name={r.category.icon} className="size-6" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Link to={to} className="text-lg leading-6 font-bold group-hover:underline after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-offset-[-3px] focus-visible:after:outline-accent-500">
              {r.items}
            </Link>
            {r.isDemo && <DemoTag />}
          </div>
          <p className="mt-0.5 text-ink-700">
            {formatQuantity(r.quantity.amount, r.quantity.unit)} for {r.people} {r.people === 1 ? 'person' : 'people'} in {r.area.name}
            {r.distanceKm !== undefined && ` (${formatDistance(r.distanceKm)} away)`}
          </p>
          <p className="mt-0.5 text-sm text-ink-500">
            {r.private && <span className="font-semibold text-ink-700">{r.private.name}. </span>}
            Needed: <span className={r.urgency === 'today' ? 'font-semibold text-accent-700' : ''}>{REQUEST_URGENCY_LABEL[r.urgency].toLowerCase()}</span>. {r.code}, {formatAgo(r.createdAt)}
          </p>
        </div>
      </div>
      <div className="relative flex items-center gap-3 sm:flex-col sm:items-end">
        <StatusChip meta={REQUEST_STATUS[r.status]} />
        {action}
      </div>
    </li>
  );
}
export const RequestList = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">{children}</ul>;

export function HouseholdFacts({ contact, area }: { contact: HouseholdContact; area: string }) {
  return (
    <Facts
      items={[
        { label: 'Name', value: contact.name },
        { label: 'Phone', value: <CallLink phone={contact.phone} /> },
        {
          label: 'Address',
          value: (
            <>
              {contact.address}
              <a href={navigationUrl({ address: `${contact.address}, ${area}`, location: contact.location, exact: contact.location !== null })} target="_blank" rel="noreferrer" className="block text-sm font-semibold text-brand-800 underline underline-offset-4">
                Open in maps
              </a>
            </>
          ),
        },
        { label: 'Notes', value: contact.notes ?? 'None' },
      ]}
    />
  );
}

/** A request as NGOs and admins see it. Private details appear only when the API sent them. */
export function RequestView({ request: r, backTo, next, donationLink, household }: { request: RequestDetailDTO; backTo: string; next?: ReactNode; donationLink?: ReactNode; household?: ReactNode }) {
  const a = r.allocation;
  return (
    <>
      <title>{`Request ${r.code}`}</title>
      <Link to={backTo} className="mb-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-800 underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Requests
      </Link>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl text-balance text-brand-900 sm:text-3xl">{r.items}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-ink-700">
            <span className="font-figure text-xl text-brand-800">
              {r.people} {r.people === 1 ? 'person' : 'people'}
            </span>
            <span className="text-sm text-ink-500">
              {r.code}, asked {formatAgo(r.createdAt)}
            </span>
            {r.isDemo && <DemoTag />}
          </p>
        </div>
        <StatusChip meta={REQUEST_STATUS[r.status]} className="text-sm" />
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.75fr)_minmax(18.5rem,1fr)]">
        {next && <aside className="grid gap-4 lg:sticky lg:top-20 lg:order-2">{next}</aside>}
        <div className="grid gap-5 lg:order-1">
          <Panel title="What they need">
            <Facts
              items={[
                { label: 'Category', value: r.category.name },
                { label: 'Quantity', value: formatQuantity(r.quantity.amount, r.quantity.unit) },
                { label: 'When', value: REQUEST_URGENCY_LABEL[r.urgency] },
                { label: 'Area', value: `${r.area.name}${r.distanceKm !== undefined ? `, ${formatDistance(r.distanceKm)} from your office` : ''}` },
                ...(r.ngo ? [{ label: 'Handled by', value: r.ngo.name }] : []),
                ...(r.decisionNote ? [{ label: 'Note', value: r.decisionNote }] : []),
              ]}
            />
          </Panel>
          <Panel title="Household">
            {r.private ? (
              <HouseholdFacts contact={r.private} area={r.area.name} />
            ) : (
              (household ?? (
                <p className="flex items-start gap-2.5 text-ink-700">
                  <Lock className="mt-0.5 size-5 shrink-0 text-ink-500" aria-hidden /> Name, phone and address open when your organisation starts reviewing this request.
                </p>
              ))
            )}
          </Panel>
          {a && (
            <Panel title="Matched donation" action={donationLink}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p>
                  <span className="font-figure">{formatQuantity(a.amount, a.unit)}</span> of {a.donationTitle}
                </p>
                <StatusChip meta={ALLOCATION_STATUS[a.status]} />
              </div>
              {a.volunteer && (
                <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-ink-700">
                  <Bike className="size-4 text-ink-500" aria-hidden /> <strong>{a.volunteer.name}</strong> {VEHICLE_LABEL[a.volunteer.vehicle]} {a.volunteer.phone && <CallLink phone={a.volunteer.phone} />}
                </p>
              )}
              {a.proofs.length > 0 && (
                <div className="mt-4 max-w-sm">
                  <Gallery images={a.proofs} alt="Proof of delivery" />
                </div>
              )}
            </Panel>
          )}
          <Panel title="Timeline">
            <Timeline events={r.timeline} />
          </Panel>
        </div>
      </div>
    </>
  );
}
