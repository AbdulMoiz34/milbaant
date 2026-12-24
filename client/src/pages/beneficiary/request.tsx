import { ArrowLeft, Bike } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { REQUEST_STATUS, REQUEST_URGENCY_LABEL, formatQuantity, travelsBy, type RequestDetailDTO, type RequestStatus } from '@milbaant/shared';
import { CallLink, RateForm, ReportProblem } from '@/components/domain/bits';
import { Gallery } from '@/components/domain/photos';
import { Button } from '@/components/ui/button';
import { DemoTag, Facts, Notice, PageSkeleton, Panel, QueryView, StatusChip } from '@/components/ui/display';
import { ConfirmButton } from '@/components/ui/overlay';
import { useRequest, useRequestStatus } from '@/features/requests';
import { ConfirmReceipt, RequestSteps } from './parts';

export function BeneficiaryRequestPage() {
  const { id = '' } = useParams();
  const request = useRequest(id);
  return (
    <div className="max-w-3xl">
      <Link to="/beneficiary/requests" className="mb-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-800 underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> My requests
      </Link>
      <QueryView query={request} skeleton={<PageSkeleton />}>
        {(r) => <Detail request={r} />}
      </QueryView>
    </div>
  );
}

function Detail({ request: r }: { request: RequestDetailDTO }) {
  const status = useRequestStatus(r.id);
  const a = r.allocation;
  const times: Partial<Record<RequestStatus, string>> = {};
  if (r.status === 'received' && a?.deliveredAt) times.received = a.deliveredAt;
  times.submitted = r.createdAt;
  const problem = ['rejected', 'cancelled'].includes(r.status);
  return (
    <div className="grid gap-6">
      <title>{r.items}</title>
      <header>
        <StatusChip meta={REQUEST_STATUS[r.status]} className="text-sm" />
        <h1 className="font-display mt-2 text-2xl text-balance text-brand-900 sm:text-3xl">{r.items}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-lg text-ink-700">
          {formatQuantity(r.quantity.amount, r.quantity.unit)} for {r.people} {r.people === 1 ? 'person' : 'people'}
          <span className="text-sm text-ink-500">{r.code}</span>
          {r.isDemo && <DemoTag />}
        </p>
      </header>

      {r.status === 'delivered' && a?.assignmentId && <ConfirmReceipt assignmentId={a.assignmentId} what={`${formatQuantity(a.amount, a.unit)} of ${a.donationTitle}`} />}

      {problem && (
        <Notice tone={r.status === 'rejected' ? 'problem' : 'neutral'} title={r.status === 'rejected' ? 'This request was not approved' : 'This request was cancelled'} action={<Button asChild size="sm" variant="secondary"><Link to="/beneficiary/new">Ask again</Link></Button>}>
          {r.decisionNote ?? 'You can send a new request at any time.'}
        </Notice>
      )}

      <div className="grid items-start gap-6 md:grid-cols-[1.2fr_1fr]">
        {!problem && (
          <Panel title="Where it is now">
            <RequestSteps status={r.status} times={times} />
          </Panel>
        )}
        <div className="grid gap-6">
          {a && (
            <Panel title={['delivered', 'received'].includes(r.status) ? 'What arrived' : 'What is coming'}>
              <p className="font-semibold">{a.donationTitle}</p>
              <p>{formatQuantity(a.amount, a.unit)}</p>
              {a.volunteer && (
                <div className="mt-3 border-t border-line pt-3">
                  <p className="flex items-center gap-2 font-semibold">
                    <Bike className="size-5 text-brand-600" aria-hidden /> {a.volunteer.name}
                  </p>
                  <p className="text-sm text-ink-500">{['delivered', 'received'].includes(r.status) ? 'Came' : 'Comes'} {travelsBy(a.volunteer.vehicle)}</p>
                  {a.volunteer.phone && <CallLink phone={a.volunteer.phone} />}
                </div>
              )}
              {a.proofs.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-sm font-semibold">Photo from the volunteer</p>
                  <Gallery images={a.proofs} alt="Photo of your delivery" />
                </div>
              )}
            </Panel>
          )}
          {r.ngo && (
            <Panel title="Your NGO">
              <p className="font-semibold">{r.ngo.name}</p>
              {r.decisionNote && !problem && <p className="mt-1 text-ink-700">{r.decisionNote}</p>}
            </Panel>
          )}
          {r.status === 'received' && a && (
            <Panel title="Your opinion">
              <RateForm allocationId={a.id} target="ngo" question="How was the help you received?" given={a.myReview} />
            </Panel>
          )}
        </div>
      </div>

      <Panel title="What you asked for">
        <Facts
          items={[
            { label: 'Category', value: r.category.name },
            { label: 'When', value: REQUEST_URGENCY_LABEL[r.urgency] },
            { label: 'Address', value: `${r.private?.address ?? ''}, ${r.area.name}` },
            { label: 'Notes', value: r.private?.notes ?? 'None' },
          ]}
        />
      </Panel>
      <div className="flex flex-wrap gap-2">
        {['submitted', 'in_review', 'approved'].includes(r.status) && (
          <ConfirmButton
            trigger={
              <Button variant="danger" size="sm">
                Cancel request
              </Button>
            }
            title="Cancel this request?"
            description="The NGO stops looking for a donation. You can ask again at any time."
            action="Cancel request"
            cancelLabel="Keep it"
            variant="danger"
            onConfirm={() => status.mutateAsync({ status: 'cancelled' })}
          />
        )}
        <ReportProblem requestId={r.id} />
      </div>
    </div>
  );
}
