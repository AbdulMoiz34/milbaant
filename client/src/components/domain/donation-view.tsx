import { ArrowLeft, Bike, Lock, MessageCircleQuestion, Navigation, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  ALLOCATION_STATUS,
  CONDITION_LABEL,
  DONATION_STATUS,
  donationTiers,
  followedStatus,
  formatDistance,
  formatQuantity,
  navigationUrl,
  travelsBy,
  type AllocationDTO,
  type DonationDetailDTO,
} from '@milbaant/shared';
import { Button } from '@/components/ui/button';
import { DemoTag, Facts, Notice, Panel, StatusChip } from '@/components/ui/display';
import { Field, Textarea } from '@/components/ui/form';
import { formatAgo, formatWhen } from '@/lib/format';
import { CallLink, Deadline, Timeline } from './bits';
import { Gallery } from './photos';
import { HandoverSteps, Tiffin } from './tiffin';

interface Props {
  donation: DonationDetailDTO;
  backTo: string;
  backLabel: string;
  /** What this role should do next. Shown first on phones, beside the details on larger screens. */
  next: ReactNode;
  /** Buttons that belong to one delivery. */
  deliveryActions?: (a: AllocationDTO) => ReactNode;
  deliveriesHeader?: ReactNode;
  onAnswer?: (v: { questionId: string; answer: string }) => Promise<unknown>;
  footer?: ReactNode;
  /** Donors know who they are. */
  ownDonation?: boolean;
}

/** The donation page shared by donors, NGOs and admins. The API decides what each of them can read. */
export function DonationView({ donation: d, backTo, backLabel, next, deliveryActions, deliveriesHeader, onAnswer, footer, ownDonation }: Props) {
  const pickupProofs = d.proofs.filter((p) => p.kind === 'pickup_proof');
  const deliveryProofs = d.proofs.filter((p) => p.kind === 'delivery_proof');
  const waiting = ['submitted', 'accepted', 'allocated', 'assigned'].includes(d.status);
  const facts = [
    { label: 'Condition', value: CONDITION_LABEL[d.condition] },
    ...(d.boxes && d.quantity.unit !== 'boxes' ? [{ label: 'Packed in', value: `${d.boxes} ${d.boxes === 1 ? 'package' : 'packages'}` }] : []),
    ...(d.servings ? [{ label: 'Feeds about', value: `${d.servings} people` }] : []),
    ...(d.preparedAt ? [{ label: 'Prepared', value: formatWhen(d.preparedAt) }] : []),
    { label: 'Safe until', value: d.safeUntil ? waiting ? <Deadline label="" at={d.safeUntil} className="!text-base" /> : formatWhen(d.safeUntil) : 'Not needed for this category' },
    { label: 'Pickup time', value: `${formatWhen(d.pickup.windowStart)} to ${formatWhen(d.pickup.windowEnd)}` },
    {
      label: 'Pickup place',
      value: d.pickup.address ? (
        <>
          {d.pickup.address}
          <span className="block text-sm font-normal text-ink-500">
            {d.pickup.area.name}
            {d.distanceKm !== undefined && `, ${formatDistance(d.distanceKm)} from your office`}
          </span>
          <a href={navigationUrl({ address: `${d.pickup.address}, ${d.pickup.area.name}`, location: d.pickup.location, exact: d.pickup.exactLocation })} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex min-h-9 items-center gap-1.5 font-semibold text-brand-800 underline-offset-4 hover:underline">
            <Navigation className="size-4" aria-hidden /> Open in maps
          </a>
        </>
      ) : (
        <>
          {d.pickup.area.name}
          {d.distanceKm !== undefined && `, ${formatDistance(d.distanceKm)} from your office`}
          <span className="flex items-center gap-1.5 text-sm font-normal text-ink-500">
            <Lock className="size-3.5" aria-hidden /> Exact address opens after you accept
          </span>
        </>
      ),
    },
    ...(d.pickup.instructions ? [{ label: 'Pickup instructions', value: d.pickup.instructions }] : []),
    { label: ownDonation ? 'Your contact' : 'Donor', value: <>{d.donor.name}{d.pickup.contactPhone && <span className="block"><CallLink phone={d.pickup.contactPhone} /></span>}</> },
    ...(d.ngo ? [{ label: 'NGO', value: <>{d.ngo.name}{d.ngo.phone && <span className="block"><CallLink phone={d.ngo.phone} /></span>}</> }] : []),
  ];

  return (
    <>
      <title>{`${d.title}, ${d.code}`}</title>
      <Link to={backTo} className="mb-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-800 underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> {backLabel}
      </Link>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl text-brand-900 text-balance sm:text-3xl">{d.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-700">
            <span className="font-figure text-xl text-brand-800">{formatQuantity(d.quantity.amount, d.quantity.unit)}</span>
            <span className="text-sm text-ink-500">
              {d.code}, posted {formatAgo(d.createdAt)}
              {d.source === 'voice' && ' by voice'}
            </span>
            {d.isDemo && <DemoTag />}
          </p>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.75fr)_minmax(18.5rem,1fr)]">
        <aside className="grid gap-5 lg:order-2 lg:sticky lg:top-20">
          <section aria-label="Status" className="rounded-lg border border-line bg-surface p-5">
            <div className="flex items-center gap-4">
              <Tiffin tiers={donationTiers(d.status)} className="h-14" />
              <div>
                <StatusChip meta={DONATION_STATUS[d.status]} className="text-sm" />
                <p className="mt-1 text-sm text-ink-500">Updated {formatAgo(d.updatedAt)}</p>
              </div>
            </div>
            <div className="mt-4">
              <HandoverSteps tiers={donationTiers(d.status)} />
            </div>
            {d.closedReason && <p className="mt-4 text-sm text-ink-700">{d.closedReason}</p>}
          </section>
          {d.issue && (
            <Notice tone="problem" icon={TriangleAlert} title="Delivery problem">
              {d.issue.message}, {formatAgo(d.issue.at)}.
            </Notice>
          )}
          {next}
        </aside>

        <div className="grid gap-5 lg:order-1">
          <Gallery images={d.images} alt={d.title} />
          {d.infoRequests.some((q) => !q.answer) && onAnswer && <Questions donation={d} onAnswer={onAnswer} />}
          <Panel title="Details">
            {d.description && <p className="mb-5 max-w-[65ch]">{d.description}</p>}
            <Facts items={facts} />
          </Panel>
          {(d.allocations.length > 0 || deliveriesHeader) && (
            <Panel title="Deliveries" flush {...(d.remainingAmount > 0 && d.ngo && !['completed', 'cancelled', 'expired', 'failed'].includes(d.status) ? { description: `${formatQuantity(d.remainingAmount, d.quantity.unit)} not matched yet` } : {})} action={deliveriesHeader}>
              {d.allocations.length ? (
                <ul className="divide-y divide-line">
                  {d.allocations.map((a) => (
                    <DeliveryRow key={a.id} allocation={a} actions={deliveryActions?.(a)} />
                  ))}
                </ul>
              ) : (
                <p className="p-5 text-ink-700">No household has been matched yet.</p>
              )}
            </Panel>
          )}
          {(pickupProofs.length > 0 || deliveryProofs.length > 0) && (
            <Panel title="Photo proof">
              <div className="grid gap-5 sm:grid-cols-2">
                {pickupProofs.length > 0 && (
                  <div>
                    <p className="mb-2 text-sm font-semibold">Pickup</p>
                    <Gallery images={pickupProofs} alt="Proof of pickup" />
                  </div>
                )}
                {deliveryProofs.length > 0 && (
                  <div>
                    <p className="mb-2 text-sm font-semibold">Delivery</p>
                    <Gallery images={deliveryProofs} alt="Proof of delivery" />
                  </div>
                )}
              </div>
            </Panel>
          )}
          {d.infoRequests.some((q) => q.answer || !onAnswer) && (
            <Panel title="Questions and answers">
              <ul className="grid gap-4">
                {d.infoRequests
                  .filter((q) => q.answer || !onAnswer)
                  .map((q) => (
                    <li key={q.id}>
                      <p className="font-semibold">{q.question}</p>
                      <p className="text-xs text-ink-500">
                        {q.ngo.name}, {formatAgo(q.askedAt)}
                      </p>
                      <p className="mt-1">{q.answer ?? <span className="text-ink-500">Waiting for the donor to answer</span>}</p>
                    </li>
                  ))}
              </ul>
            </Panel>
          )}
          <Panel title="Timeline">
            <Timeline events={d.timeline} />
          </Panel>
          {footer}
        </div>
      </div>
    </>
  );
}

function DeliveryRow({ allocation: a, actions }: { allocation: AllocationDTO; actions?: ReactNode }) {
  const v = a.assignment;
  return (
    <li className="grid gap-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <p className="font-bold">
            <span className="font-figure">{formatQuantity(a.amount, a.unit)}</span> for{' '}
            {a.household.requestId && a.household.name ? (
              <>
                {a.household.name} <span className="font-normal text-ink-700">({a.household.label.toLowerCase()})</span>
              </>
            ) : (
              `a ${a.household.label.toLowerCase()}`
            )}
          </p>
          {a.household.area && (
            <p className="text-sm text-ink-500">
              {a.household.area.name}, request {a.household.requestCode}
            </p>
          )}
        </div>
        <StatusChip meta={ALLOCATION_STATUS[a.status]} />
      </div>
      {v && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-700">
          <span className="inline-flex items-center gap-1.5">
            <Bike className="size-4 text-ink-500" aria-hidden />
            <span>
              <strong>{v.volunteer.name}</strong>, {travelsBy(v.volunteer.vehicle)}
            </span>
          </span>
          <span>{followedStatus(v.status).label}</span>
          {v.volunteer.phone && <CallLink phone={v.volunteer.phone} />}
        </p>
      )}
      {a.status === 'completed' && (
        <p className="text-sm text-ink-700">
          {a.beneficiaryConfirmedAt ? `The household confirmed ${formatWhen(a.beneficiaryConfirmedAt)}` : `The NGO verified this ${a.ngoVerifiedAt ? formatWhen(a.ngoVerifiedAt) : ''}`}
          {a.hasDeliveryProof && !a.household.requestId && '. The delivery photo is on file and kept private to protect the family.'}
        </p>
      )}
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </li>
  );
}

function Questions({ donation, onAnswer }: { donation: DonationDetailDTO; onAnswer: (v: { questionId: string; answer: string }) => Promise<unknown> }) {
  return (
    <>
      {donation.infoRequests
        .filter((q) => !q.answer)
        .map((q) => (
          <QuestionForm key={q.id} question={q.question} from={q.ngo.name} onSend={(answer) => onAnswer({ questionId: q.id, answer })} />
        ))}
    </>
  );
}
function QuestionForm({ question, from, onSend }: { question: string; from: string; onSend: (answer: string) => Promise<unknown> }) {
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-3 rounded-lg border border-accent-200 bg-accent-50 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!answer.trim()) return;
        setBusy(true);
        void onSend(answer.trim())
          .catch(() => undefined)
          .finally(() => setBusy(false));
      }}
    >
      <p className="flex items-start gap-2.5">
        <MessageCircleQuestion className="mt-0.5 size-5 shrink-0 text-accent-600" aria-hidden />
        <span>
          <span className="font-bold">{from} asks:</span> {question}
        </span>
      </p>
      <Field label="Your answer">
        <Textarea rows={2} value={answer} maxLength={500} onChange={(e) => setAnswer(e.target.value)} />
      </Field>
      <Button type="submit" loading={busy} disabled={!answer.trim()} className="justify-self-start">
        Send answer
      </Button>
    </form>
  );
}
