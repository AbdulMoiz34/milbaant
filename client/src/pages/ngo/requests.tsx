import { HandHeart } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router';
import { REQUEST_URGENCIES, REQUEST_URGENCY_LABEL, type RequestDetailDTO } from '@milbaant/shared';
import { RequestList, RequestRow, RequestView } from '@/components/domain/request-view';
import { Button } from '@/components/ui/button';
import { EmptyState, Notice, PageHeader, PageSkeleton, Pagination, QueryView } from '@/components/ui/display';
import { Field, Segmented, Select } from '@/components/ui/form';
import { ConfirmButton } from '@/components/ui/overlay';
import { useMeta } from '@/features/meta';
import { useRequest, useRequestStatus, useRequests } from '@/features/requests';
import { withoutEmpty } from '@/lib/search';
import { VerificationNotice } from './verification-notice';

type View = 'open' | 'review' | 'approved' | 'moving' | 'closed';
const QUERY: Record<View, Record<string, string>> = {
  open: { scope: 'open' },
  review: { scope: 'mine', status: 'in_review' },
  approved: { scope: 'mine', status: 'approved' },
  moving: { scope: 'mine', status: 'matched,assigned,out_for_delivery,delivered' },
  closed: { scope: 'mine', group: 'closed' },
};
const EMPTY: Record<View, [string, string]> = {
  open: ['No open requests in your areas', 'New requests from households appear here, the longest waiting first.'],
  review: ['Nothing in review', 'Requests you start reviewing move here.'],
  approved: ['No approved requests waiting', 'Approved households wait here until you match them with a donation.'],
  moving: ['Nothing on the way', 'Matched requests stay here until the household confirms.'],
  closed: ['Nothing finished yet', 'Received and declined requests are kept here.'],
};

export function NgoRequestsPage() {
  const [params, setParams] = useSearchParams();
  const meta = useMeta();
  const view = (params.get('view') as View | null) ?? 'open';
  const page = Number(params.get('page') ?? 1);
  const list = useRequests({ ...QUERY[view], category: params.get('category') ?? undefined, urgency: params.get('urgency') ?? undefined, page, pageSize: 10 });
  const set = (patch: Record<string, string>) => {
    setParams(withoutEmpty({ view, category: params.get('category') ?? '', urgency: params.get('urgency') ?? '', ...patch }));
  };
  return (
    <>
      <title>Requests</title>
      <PageHeader title="Requests from households" />
      <VerificationNotice />
      <Segmented<View>
        label="Which requests?"
        value={view}
        onChange={(v) => set({ view: v })}
        options={[
          { value: 'open', label: 'Open' },
          { value: 'review', label: 'In review' },
          { value: 'approved', label: 'Approved' },
          { value: 'moving', label: 'On the way' },
          { value: 'closed', label: 'Finished' },
        ]}
        className="mb-4 w-fit"
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <Field label="Category" className="w-full sm:w-56">
          <Select value={params.get('category') ?? ''} onChange={(e) => set({ category: e.target.value })}>
            <option value="">All categories</option>
            {meta.data?.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Needed" className="w-full sm:w-44">
          <Select value={params.get('urgency') ?? ''} onChange={(e) => set({ urgency: e.target.value })}>
            <option value="">Any time</option>
            {REQUEST_URGENCIES.map((u) => (
              <option key={u} value={u}>
                {REQUEST_URGENCY_LABEL[u]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <RequestList>
                {data.items.map((r) => (
                  <RequestRow key={r.id} request={r} to={`/ngo/requests/${r.id}`} />
                ))}
              </RequestList>
              <Pagination {...data} onPage={(p) => set({ page: String(p) })} />
            </>
          ) : (
            <EmptyState icon={HandHeart} title={EMPTY[view][0]}>
              {EMPTY[view][1]}
            </EmptyState>
          )
        }
      </QueryView>
    </>
  );
}

export function NgoRequestPage() {
  const { id = '' } = useParams();
  const request = useRequest(id);
  return <QueryView query={request} skeleton={<PageSkeleton />}>{(r) => <Detail request={r} />}</QueryView>;
}

function Detail({ request: r }: { request: RequestDetailDTO }) {
  const status = useRequestStatus(r.id);
  const decline = (
    <ConfirmButton
      trigger={<Button variant="danger">Decline</Button>}
      title="Decline this request?"
      description="The household sees your reason, so write it kindly and clearly."
      action="Decline request"
      variant="danger"
      reason={{ label: 'Reason for the household', placeholder: 'For example: we can only help with food' }}
      onConfirm={(note) => status.mutateAsync({ status: 'rejected', note })}
    />
  );
  return (
    <RequestView
      request={r}
      backTo="/ngo/requests"
      next={
        r.status === 'submitted' ? (
          <section className="grid gap-3 rounded-lg border border-line bg-surface p-5">
            <p className="font-bold">Can you help this household?</p>
            <p className="text-sm text-ink-700">Starting a review reserves the request for you and opens the contact details.</p>
            <Button size="lg" loading={status.isPending} onClick={() => status.mutate({ status: 'in_review' })}>
              Start review
            </Button>
          </section>
        ) : r.status === 'in_review' ? (
          <section className="grid gap-3 rounded-lg border border-line bg-surface p-5">
            <p className="font-bold">Your decision</p>
            <p className="text-sm text-ink-700">Call the household if something is unclear. After you approve, you can match them with a donation.</p>
            <Button size="lg" loading={status.isPending} onClick={() => status.mutate({ status: 'approved' })}>
              Approve request
            </Button>
            <div className="grid grid-cols-2 gap-2">
              {decline}
              <Button variant="secondary" onClick={() => status.mutate({ status: 'submitted' })} disabled={status.isPending}>
                Return it
              </Button>
            </div>
          </section>
        ) : r.status === 'approved' ? (
          <Notice tone="good" title="Approved, waiting for a donation">
            Open one of your accepted donations and match it with this household.
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link to="/ngo/donations?view=active">Your donations</Link>
              </Button>
              {decline}
            </div>
          </Notice>
        ) : r.status === 'delivered' ? (
          <Notice tone="attention" title="Delivered, waiting for the household">
            If they cannot confirm, open the donation, check the photo and verify the delivery.
          </Notice>
        ) : undefined
      }
    />
  );
}
