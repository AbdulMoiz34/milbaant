import { CircleHelp, PackageSearch, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { PIPELINE_LABEL, PIPELINE_STAGES, formatQuantity, type AllocationDTO, type DonationDetailDTO, type PipelineStage } from '@milbaant/shared';
import { RateForm, ReportProblem } from '@/components/domain/bits';
import { DonationList, DonationRow } from '@/components/domain/donation-row';
import { DonationView } from '@/components/domain/donation-view';
import { Button } from '@/components/ui/button';
import { EmptyState, Notice, PageHeader, PageSkeleton, Pagination, QueryView } from '@/components/ui/display';
import { Field, Segmented, Select, Textarea } from '@/components/ui/form';
import { ConfirmButton, Dialog } from '@/components/ui/overlay';
import { useAssignmentActions, useConfirmDelivery, useReleaseAllocation } from '@/features/deliveries';
import { useDonation, useDonationActions, useDonations } from '@/features/donations';
import { useMeta } from '@/features/meta';
import { AssignDialog, MatchDialog } from './match-dialogs';
import { VerificationNotice } from './verification-notice';

type View = 'available' | 'active' | 'closed';

export function NgoDonationsPage() {
  const [params, setParams] = useSearchParams();
  const meta = useMeta();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const stage = params.get('stage') as PipelineStage | null;
  const view: View = stage ? (stage === 'new' || stage === 'review' ? 'available' : stage === 'completed' ? 'closed' : 'active') : ((params.get('view') as View | null) ?? 'available');
  const page = Number(params.get('page') ?? 1);
  const get = (k: string) => params.get(k) ?? '';
  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    next.delete('page');
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  const filters = { category: get('category'), urgency: get('urgency'), maxDistanceKm: get('distance'), minAmount: get('min') };
  const active = Object.values(filters).filter(Boolean).length;
  const list = useDonations({
    ...(view === 'available' ? { scope: 'available' } : { scope: 'mine', group: view }),
    stage: stage ?? undefined,
    ...filters,
    sort: get('sort') || (view === 'available' ? 'urgent' : 'newest'),
    page,
    pageSize: 10,
  });
  const stages = PIPELINE_STAGES.filter((s) => (view === 'available' ? ['new', 'review'] : view === 'active' ? ['accepted', 'volunteer_assigned', 'pickup', 'delivery'] : ['completed']).includes(s));
  return (
    <>
      <title>Donations</title>
      <PageHeader title="Donations" />
      <VerificationNotice />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented<View>
          label="Which donations?"
          value={view}
          onChange={(v) => setParams({ view: v })}
          options={[
            { value: 'available', label: 'Available' },
            { value: 'active', label: 'With us' },
            { value: 'closed', label: 'Finished' },
          ]}
        />
        <Button variant="secondary" size="sm" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)} icon={<SlidersHorizontal aria-hidden />}>
          Filter and sort{active > 0 && ` (${active})`}
        </Button>
      </div>
      {(filtersOpen || active > 0) && (
        <div className="mb-4 grid grid-cols-2 gap-3 rounded-lg border border-line bg-surface p-4 md:grid-cols-5">
          <Field label="Category">
            <Select value={filters.category} onChange={(e) => update({ category: e.target.value })}>
              <option value="">All</option>
              {meta.data?.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Distance">
            <Select value={filters.maxDistanceKm} onChange={(e) => update({ distance: e.target.value })}>
              <option value="">Any</option>
              {[2, 5, 10, 20].map((km) => (
                <option key={km} value={km}>
                  Up to {km} km
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Quantity">
            <Select value={filters.minAmount} onChange={(e) => update({ min: e.target.value })}>
              <option value="">Any</option>
              {[5, 10, 20, 50].map((n) => (
                <option key={n} value={n}>
                  {n} or more
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Urgency">
            <Select value={filters.urgency} onChange={(e) => update({ urgency: e.target.value })}>
              <option value="">Any</option>
              <option value="critical">Under 2 hours</option>
              <option value="soon">2 to 6 hours</option>
              <option value="normal">More than 6 hours</option>
            </Select>
          </Field>
          <Field label="Sort by">
            <Select value={get('sort') || (view === 'available' ? 'urgent' : 'newest')} onChange={(e) => update({ sort: e.target.value })}>
              <option value="urgent">Most urgent</option>
              <option value="nearest">Nearest</option>
              <option value="newest">Newest</option>
              <option value="quantity">Largest</option>
            </Select>
          </Field>
        </div>
      )}
      {stage && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Stage">
          {stages.map((s) => (
            <button key={s} type="button" aria-pressed={s === stage} onClick={() => update({ stage: s === stage ? '' : s, ...(s === stage ? { view } : {}) })} className="min-h-9 rounded-md border border-line-strong bg-surface px-3 text-sm font-semibold aria-pressed:border-brand-800 aria-pressed:bg-brand-800 aria-pressed:text-white">
              {PIPELINE_LABEL[s]}
            </button>
          ))}
        </div>
      )}
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <DonationList>
                {data.items.map((d) => (
                  <DonationRow key={d.id} donation={d} to={`/ngo/donations/${d.id}`} showDonor {...(view === 'available' ? { statusLabel: d.stage === 'review' ? 'In review' : 'New' } : {})} />
                ))}
              </DonationList>
              <Pagination {...data} onPage={(p) => { const next = new URLSearchParams(params); next.set('page', String(p)); setParams(next); }} />
            </>
          ) : (
            <EmptyState icon={PackageSearch} title={active || stage ? 'Nothing matches these filters' : view === 'available' ? 'No open donations in your areas' : 'Nothing here yet'} action={active || stage ? <Button variant="secondary" onClick={() => setParams({ view })}>Clear filters</Button> : undefined}>
              {view === 'available' && !active && !stage ? 'You get a notification as soon as someone posts one.' : 'Try another view.'}
            </EmptyState>
          )
        }
      </QueryView>
    </>
  );
}

/* ------------------------------------------------------------------ One donation */

export function NgoDonationPage() {
  const { id = '' } = useParams();
  const donation = useDonation(id);
  return <QueryView query={donation} skeleton={<PageSkeleton />}>{(d) => <Detail donation={d} />}</QueryView>;
}

function Detail({ donation: d }: { donation: DonationDetailDTO }) {
  const actions = useDonationActions(d.id);
  const [matching, setMatching] = useState(false);
  const [assigning, setAssigning] = useState<AllocationDTO | null>(null);
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState('');
  const closed = ['completed', 'cancelled', 'expired', 'failed'].includes(d.status);
  const mine = d.status !== 'submitted';
  const moving = d.allocations.some((a) => ['picked_up', 'in_transit', 'delivered'].includes(a.status));
  const left = formatQuantity(d.remainingAmount, d.quantity.unit);

  return (
    <>
      <DonationView
        donation={d}
        backTo={mine ? `/ngo/donations?view=${closed ? 'closed' : 'active'}` : '/ngo/donations'}
        backLabel="Donations"
        {...(mine && !closed && d.remainingAmount > 0
          ? {
              deliveriesHeader: (
                <Button size="sm" onClick={() => setMatching(true)}>
                  Match with a household
                </Button>
              ),
            }
          : {})}
        deliveryActions={(a) => <DeliveryActions allocation={a} closed={closed} onAssign={() => setAssigning(a)} />}
        next={
          <>
            {!mine && (
              <section className="grid gap-3 rounded-lg border border-line bg-surface p-5">
                <p className="font-bold">Can you take this?</p>
                <p className="text-sm text-ink-700">When you accept, you see the exact address and take responsibility for finding a household and a volunteer.</p>
                <Button size="lg" loading={actions.accept.isPending} onClick={() => actions.accept.mutate()}>
                  Accept donation
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" onClick={() => setAsking(true)}>
                    Ask the donor
                  </Button>
                  <ConfirmButton
                    trigger={<Button variant="secondary">Decline</Button>}
                    title="Decline this donation?"
                    description="It disappears from your list. Other NGOs can still accept it."
                    action="Decline"
                    reason={{ label: 'Reason, seen only by your team and admins', placeholder: 'For example: no volunteer available tonight' }}
                    onConfirm={(reason) => actions.decline.mutateAsync(reason)}
                  />
                </div>
              </section>
            )}
            {mine && !closed && d.remainingAmount > 0 && (
              <section className="grid gap-3 rounded-lg border border-line bg-surface p-5">
                <p className="font-bold">Next: match {left} with a household</p>
                <Button size="lg" onClick={() => setMatching(true)}>
                  Match with a household
                </Button>
              </section>
            )}
            {mine && !closed && d.allocations.filter((a) => a.status === 'allocated' || a.status === 'failed').map((a) => (
              <section key={a.id} className="grid gap-3 rounded-lg border border-line bg-surface p-5">
                <p className="font-bold">
                  Next: {a.status === 'failed' ? 'choose someone else' : 'choose a volunteer'} for the {a.household.label.toLowerCase()}
                </p>
                <Button size="lg" onClick={() => setAssigning(a)}>
                  Choose a volunteer
                </Button>
              </section>
            ))}
            <div className="flex flex-wrap gap-2">
              {mine && !closed && (
                <Button variant="secondary" size="sm" icon={<CircleHelp aria-hidden />} onClick={() => setAsking(true)}>
                  Ask the donor
                </Button>
              )}
              {d.status === 'accepted' && d.allocations.length === 0 && (
                <ConfirmButton
                  trigger={<Button variant="danger" size="sm">Give it back</Button>}
                  title="Give this donation back?"
                  description="Other NGOs can accept it again. The donor is told."
                  action="Give it back"
                  variant="danger"
                  reason={{ label: 'Why can you not continue?' }}
                  onConfirm={(reason) => actions.release.mutateAsync(reason)}
                />
              )}
              {mine && !closed && !moving && (
                <ConfirmButton
                  trigger={<Button variant="danger" size="sm">Close donation</Button>}
                  title="Close this donation?"
                  description={d.allocations.some((a) => a.status === 'completed') ? `The deliveries that arrived stay completed. ${left} is recorded as unused.` : 'It is recorded as failed because nothing was delivered. Matched households go back to your approved list.'}
                  action="Close donation"
                  variant="danger"
                  reason={{ label: 'What happened?', placeholder: 'For example: the food was no longer good' }}
                  onConfirm={(reason) => actions.finish.mutateAsync(reason)}
                />
              )}
              {mine && <ReportProblem donationId={d.id} />}
            </div>
          </>
        }
      />
      {matching && <MatchDialog donation={d} onClose={() => setMatching(false)} />}
      {assigning && <AssignDialog donation={d} allocation={assigning} onClose={() => setAssigning(null)} />}
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title="Ask the donor"
        description="They get a notification and can answer in the app."
        footer={
          <Button loading={actions.ask.isPending} disabled={question.trim().length < 5} onClick={() => actions.ask.mutate(question.trim(), { onSuccess: () => { setAsking(false); setQuestion(''); } })}>
            Send question
          </Button>
        }
      >
        <Field label="Your question">
          <Textarea rows={3} maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Does it contain nuts? Is it packed in single portions?" />
        </Field>
      </Dialog>
    </>
  );
}

function DeliveryActions({ allocation: a, closed, onAssign }: { allocation: AllocationDTO; closed: boolean; onAssign: () => void }) {
  const release = useReleaseAllocation();
  const confirm = useConfirmDelivery();
  const assignment = useAssignmentActions(a.assignment?.id ?? '');
  const beforePickup = a.assignment && ['assigned', 'accepted', 'en_route_pickup'].includes(a.assignment.status);
  if (a.status === 'completed') {
    return a.assignment ? <RateForm allocationId={a.id} target="volunteer" question={`How did ${a.assignment.volunteer.name.split(' ')[0]} do?`} given={a.myReview} /> : null;
  }
  if (closed) return null;
  return (
    <>
      {(a.status === 'allocated' || a.status === 'failed') && (
        <Button size="sm" onClick={onAssign}>
          {a.status === 'failed' ? 'Assign again' : 'Choose a volunteer'}
        </Button>
      )}
      {a.status === 'delivered' && a.assignment && (
        <div className="grid w-full gap-3">
          <Notice tone={a.beneficiaryConfirmedAt ? 'good' : 'attention'}>{a.beneficiaryConfirmedAt ? 'The household has confirmed. Check the photo and verify the delivery.' : 'The household has not confirmed yet. If they cannot, check the photo and verify it yourself.'}</Notice>
          <ConfirmButton
            trigger={
              <Button size="sm" className="justify-self-start">
                Verify delivery
              </Button>
            }
            title="Verify this delivery?"
            description="You confirm that you checked the photo proof and that the household received the food."
            action="Verify delivery"
            reason={{ label: 'Note', optional: true, placeholder: 'For example: confirmed by phone' }}
            onConfirm={(note) => confirm.mutateAsync({ assignmentId: a.assignment!.id, allGood: true, ...(note ? { note } : {}) })}
          />
        </div>
      )}
      {beforePickup && (
        <ConfirmButton
          trigger={<Button variant="secondary" size="sm">Change volunteer</Button>}
          title="Take this delivery back?"
          description={`${a.assignment!.volunteer.name} is told, and you can choose someone else.`}
          action="Take it back"
          reason={{ label: 'Reason', placeholder: 'For example: no answer for 20 minutes' }}
          onConfirm={(note) => assignment.setStatus.mutateAsync({ status: 'cancelled', note })}
        />
      )}
      {['allocated', 'assigned', 'failed'].includes(a.status) && (
        <ConfirmButton
          trigger={<Button variant="danger" size="sm">Release match</Button>}
          title="Release this match?"
          description="The household stays approved and can be matched with another donation."
          action="Release match"
          variant="danger"
          reason={{ label: 'Reason' }}
          onConfirm={(reason) => release.mutateAsync({ id: a.id, reason })}
        />
      )}
    </>
  );
}
