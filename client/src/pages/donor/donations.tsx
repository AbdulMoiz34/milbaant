import { CircleCheck, Package, Pencil } from 'lucide-react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import type { DonationDetailDTO } from '@milbaant/shared';
import { RateForm, ReportProblem } from '@/components/domain/bits';
import { DonationList, DonationRow } from '@/components/domain/donation-row';
import { DonationView } from '@/components/domain/donation-view';
import { Button } from '@/components/ui/button';
import { EmptyState, Notice, PageHeader, PageSkeleton, Pagination, QueryView, Skeleton } from '@/components/ui/display';
import { Segmented } from '@/components/ui/form';
import { ConfirmButton } from '@/components/ui/overlay';
import { useDonation, useDonationActions, useDonations } from '@/features/donations';
import { useNgos } from '@/features/organisations';
import { useMatching } from '@/features/support';
import { lowerFirst } from '@/lib/format';

export function DonorDonationsPage() {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'closed' ? 'closed' : 'active';
  const page = Number(params.get('page') ?? 1);
  const list = useDonations({ group: view, page, pageSize: 10 });
  return (
    <>
      <title>My donations</title>
      <PageHeader title="My donations" actions={<Button asChild><Link to="/donor/donate">Donate</Link></Button>} />
      <Segmented label="Which donations?" value={view} onChange={(v) => setParams({ view: v })} options={[{ value: 'active', label: 'Active' }, { value: 'closed', label: 'Finished' }]} className="mb-4 w-fit" />
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <DonationList>
                {data.items.map((d) => (
                  <DonationRow key={d.id} donation={d} to={`/donor/donations/${d.id}`} />
                ))}
              </DonationList>
              <Pagination {...data} onPage={(p) => setParams({ view, page: String(p) })} />
            </>
          ) : (
            <EmptyState icon={Package} title={view === 'active' ? 'No active donations' : 'No finished donations yet'} action={<Button asChild><Link to="/donor/donate">Donate food</Link></Button>}>
              {view === 'active' ? 'Post what you have, and follow it here until it arrives.' : 'Completed, cancelled and expired donations are kept here.'}
            </EmptyState>
          )
        }
      </QueryView>
    </>
  );
}

export function DonorDonationPage() {
  const { id = '' } = useParams();
  const donation = useDonation(id);
  return <QueryView query={donation} skeleton={<PageSkeleton />}>{(d) => <Detail donation={d} />}</QueryView>;
}

function Detail({ donation: d }: { donation: DonationDetailDTO }) {
  const actions = useDonationActions(d.id);
  const posted = (useLocation().state as { posted?: boolean } | null)?.posted;
  const cancellable = ['submitted', 'accepted', 'allocated', 'assigned'].includes(d.status) && d.allocations.every((a) => ['allocated', 'assigned', 'failed'].includes(a.status));
  const finished = d.allocations.filter((a) => a.status === 'completed' || a.status === 'delivered');
  const rateable = finished[0];
  return (
    <DonationView
      donation={d}
      backTo="/donor/donations"
      backLabel="My donations"
      ownDonation
      onAnswer={(v) => actions.answer.mutateAsync(v)}
      next={
        <>
          {posted && d.status === 'submitted' && (
            <Notice tone="good" icon={CircleCheck} title="Posted">
              Verified NGOs in {d.pickup.area.name} can see it now. We tell you as soon as one accepts.
            </Notice>
          )}
          {d.status === 'submitted' && <PossibleNgos donationId={d.id} />}
          {d.status === 'delivered' && (
            <Notice tone="good" title="Your donation has arrived">
              We are waiting for the household or the NGO to confirm it.
            </Notice>
          )}
          {rateable && d.ngo && (
            <section className="rounded-lg border border-line bg-surface p-5">
              <RateForm allocationId={rateable.id} target="ngo" question={`How was it with ${d.ngo.name}?`} given={rateable.myReview} />
            </section>
          )}
          <div className="flex flex-wrap gap-2">
            {d.status === 'submitted' && (
              <Button asChild variant="secondary" size="sm">
                <Link to={`/donor/donations/${d.id}/edit`}>
                  <Pencil aria-hidden /> Edit
                </Link>
              </Button>
            )}
            {cancellable && (
              <ConfirmButton
                trigger={
                  <Button variant="danger" size="sm">
                    Cancel donation
                  </Button>
                }
                title="Cancel this donation?"
                description={d.ngo ? `${d.ngo.name} and any volunteer on the way are told at once.` : 'It disappears from the list NGOs can see.'}
                action="Cancel donation"
                variant="danger"
                cancelLabel="Keep it"
                reason={{ label: 'Why are you cancelling?', placeholder: 'For example: the food was already used' }}
                onConfirm={(reason) => actions.cancel.mutateAsync(reason)}
              />
            )}
            <ReportProblem donationId={d.id} />
          </div>
        </>
      }
    />
  );
}

/** Suggested NGOs with reasons. Nothing is assigned: each NGO decides for itself. */
function PossibleNgos({ donationId }: { donationId: string }) {
  const matching = useMatching({ kind: 'ngos', donationId }, true);
  const ngos = useNgos({ pageSize: 100 });
  if (matching.isPending || ngos.isPending) return <Skeleton className="h-40" />;
  if (!matching.data) return null;
  const top = matching.data.suggestions.slice(0, 3);
  return (
    <section className="rounded-lg border border-line bg-surface p-5">
      <h2 className="font-bold">{top.length ? 'NGOs that can take this' : 'No NGO covers this area yet'}</h2>
      {top.length ? (
        <ul className="mt-2 divide-y divide-line">
          {top.map((s) => (
            <li key={s.id} className="py-2.5">
              <p className="font-semibold">{ngos.data?.items.find((n) => n.id === s.id)?.name ?? 'Verified NGO'}</p>
              <p className="text-sm text-ink-700">{s.reasons.map((r, i) => (i ? lowerFirst(r) : r)).join(', ')}</p>
              {s.cautions.length > 0 && <p className="text-sm text-accent-700">{s.cautions.map((r, i) => (i ? lowerFirst(r) : r)).join(', ')}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-ink-700">Your donation stays open. The platform team sees donations that nobody has accepted.</p>
      )}
    </section>
  );
}
