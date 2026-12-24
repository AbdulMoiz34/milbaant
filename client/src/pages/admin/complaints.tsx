import { ArrowLeft, MessageSquareWarning } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { COMPLAINT_STATUS, COMPLAINT_STATUSES, COMPLAINT_TYPE_LABEL, ROLE_LABEL, type ComplaintDTO, type ComplaintStatus } from '@milbaant/shared';
import { ComplaintRow } from '@/components/domain/complaint-row';
import { Button } from '@/components/ui/button';
import { EmptyState, Facts, PageHeader, PageSkeleton, Pagination, Panel, QueryView, StatusChip } from '@/components/ui/display';
import { ChoiceGroup, Field, FieldError, Input, Segmented, Textarea } from '@/components/ui/form';
import { useComplaint, useComplaints, useUpdateComplaint } from '@/features/support';
import { errorFields, errorMessage } from '@/lib/api';
import { formatWhen } from '@/lib/format';
import { useSearchText } from '@/lib/search';

type View = 'waiting' | 'closed';

export function ComplaintsPage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get('view') === 'closed' ? 'closed' : 'waiting';
  const page = Number(params.get('page') ?? 1);
  const [text, setText, search] = useSearchText();
  const list = useComplaints({ status: view === 'waiting' ? 'open,in_review' : 'resolved,dismissed', search, page, pageSize: 15 });
  return (
    <>
      <title>Problem reports</title>
      <PageHeader title="Problem reports" description="Sent by donors, NGOs, volunteers and households." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented<View> label="Which reports?" value={view} onChange={(v) => setParams({ view: v })} options={[{ value: 'waiting', label: 'Waiting' }, { value: 'closed', label: 'Closed' }]} />
        <Input type="search" aria-label="Search by title or code" placeholder="Title or code" value={text} onChange={(e) => setText(e.target.value)} className="sm:w-64" />
      </div>
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                {data.items.map((c) => (
                  <ComplaintRow key={c.id} complaint={c} to={`/admin/complaints/${c.id}`} />
                ))}
              </ul>
              <Pagination {...data} onPage={(p) => setParams({ view, page: String(p) })} />
            </>
          ) : (
            <EmptyState icon={MessageSquareWarning} title={view === 'waiting' ? 'No reports are waiting' : 'No closed reports yet'} />
          )
        }
      </QueryView>
    </>
  );
}

export function ComplaintPage() {
  const { id = '' } = useParams();
  const complaint = useComplaint(id);
  return (
    <div className="max-w-5xl">
      <Link to="/admin/complaints" className="mb-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-800 underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Problem reports
      </Link>
      <QueryView query={complaint} skeleton={<PageSkeleton />}>
        {(c) => (
          <>
            <title>{c.subject}</title>
            <PageHeader title={c.subject} description={`${c.code}, reported ${formatWhen(c.createdAt)}`} actions={<StatusChip meta={COMPLAINT_STATUS[c.status]} className="text-sm" />} />
            <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
              <Panel title="What happened">
                <p className="mb-5 max-w-[65ch] whitespace-pre-line">{c.description || 'No details were given.'}</p>
                <Facts
                  items={[
                    { label: 'About', value: COMPLAINT_TYPE_LABEL[c.type] },
                    {
                      label: 'Reported by',
                      value: (
                        <Link to={`/admin/users/${c.raisedBy.id}`} className="text-brand-800 underline underline-offset-4">
                          {c.raisedBy.name}, {ROLE_LABEL[c.raisedBy.role].toLowerCase()}
                        </Link>
                      ),
                    },
                    ...(c.donation ? [{ label: 'Donation', value: <Link to={`/admin/donations/${c.donation.id}`} className="text-brand-800 underline underline-offset-4">{c.donation.title} ({c.donation.code})</Link> }] : []),
                    ...(c.request ? [{ label: 'Request', value: <Link to={`/admin/requests/${c.request.id}`} className="text-brand-800 underline underline-offset-4">{c.request.code}</Link> }] : []),
                  ]}
                />
              </Panel>
              <Handle key={c.updatedAt} complaint={c} />
            </div>
          </>
        )}
      </QueryView>
    </div>
  );
}

const HINT: Record<ComplaintStatus, string> = {
  open: 'Nobody has looked at it yet',
  in_review: 'You are looking into it',
  resolved: 'It has been put right',
  dismissed: 'No action is needed',
};
function Handle({ complaint: c }: { complaint: ComplaintDTO }) {
  const update = useUpdateComplaint(c.id);
  const [status, setStatus] = useState<ComplaintStatus>(c.status);
  const [resolution, setResolution] = useState(c.resolution ?? '');
  const closing = status === 'resolved' || status === 'dismissed';
  const fields = errorFields(update.error);
  return (
    <Panel title="Handle this report">
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate({ status, ...(resolution.trim() ? { resolution: resolution.trim() } : {}) });
        }}
      >
        <ChoiceGroup legend="Status" hideLegend columns="grid-cols-1" value={status} onChange={setStatus} options={COMPLAINT_STATUSES.map((s) => ({ value: s, label: COMPLAINT_STATUS[s].label, hint: HINT[s] }))} />
        {closing && (
          <Field label="Outcome" hint={`${c.raisedBy.name.split(' ')[0]} sees this.`} error={fields.resolution}>
            <Textarea rows={4} maxLength={1000} value={resolution} onChange={(e) => setResolution(e.target.value)} />
          </Field>
        )}
        {update.error && !fields.resolution && <FieldError>{errorMessage(update.error)}</FieldError>}
        <Button type="submit" loading={update.isPending} disabled={status === c.status && resolution === (c.resolution ?? '')} className="justify-self-start">
          Save
        </Button>
      </form>
    </Panel>
  );
}
