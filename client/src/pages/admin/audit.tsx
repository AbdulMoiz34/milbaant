import { FileClock } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { ROLE_LABEL, type AuditLogDTO } from '@milbaant/shared';
import { DataTable, EmptyState, PageHeader, Pagination, QueryView } from '@/components/ui/display';
import { Field, Input, Select } from '@/components/ui/form';
import { useAuditLogs } from '@/features/admin';
import { formatWhen } from '@/lib/format';
import { useSearchText } from '@/lib/search';

const ACTION: Record<string, string> = {
  'account.created': 'Created an account',
  'account.reset_link_created': 'Created a password reset link',
  'admin.signed_in': 'Signed in as admin',
  'allocation.created': 'Matched a donation with a household',
  'allocation.released': 'Released a match',
  'area.created': 'Added an area',
  'area.updated': 'Changed an area',
  'area.deleted': 'Deleted an area',
  'assignment.created': 'Asked a volunteer to deliver',
  'assignment.accepted': 'Accepted a delivery',
  'assignment.declined': 'Declined a delivery',
  'assignment.en_route_pickup': 'Left for the pickup',
  'assignment.picked_up': 'Picked up the donation',
  'assignment.en_route_delivery': 'Left for the household',
  'assignment.delivered': 'Delivered the donation',
  'assignment.failed': 'Reported a failed delivery',
  'assignment.cancelled': 'Took a delivery back',
  'category.created': 'Added a category',
  'category.updated': 'Changed a category',
  'category.deleted': 'Deleted a category',
  'complaint.created': 'Reported a problem',
  'complaint.open': 'Reopened a report',
  'complaint.in_review': 'Started looking into a report',
  'complaint.resolved': 'Resolved a report',
  'complaint.dismissed': 'Dismissed a report',
  'delivery.verified': 'Verified a delivery',
  'demo.loaded': 'Loaded the demo data',
  'document.added': 'Added a verification document',
  'donation.created': 'Posted a donation',
  'donation.updated': 'Changed a donation',
  'donation.accepted': 'Accepted a donation',
  'donation.declined': 'Declined a donation',
  'donation.released': 'Gave a donation back',
  'donation.completed': 'Completed a donation',
  'donation.cancelled': 'Cancelled a donation',
  'donation.expired': 'Donation expired',
  'donation.failed': 'Donation failed',
  'ngo.updated': 'Changed an NGO profile',
  'ngo.verified': 'Verified an NGO',
  'ngo.rejected': 'Did not approve an NGO',
  'ngo.suspended': 'Suspended an NGO',
  'report.exported': 'Downloaded a report',
  'request.created': 'Asked for help',
  'request.contact_opened': 'Opened household contact details',
  'request.submitted': 'Returned a request',
  'request.in_review': 'Started reviewing a request',
  'request.approved': 'Approved a request',
  'request.rejected': 'Declined a request',
  'request.cancelled': 'Cancelled a request',
  'settings.updated': 'Changed settings',
  'team.invited': 'Invited a team member',
  'team.joined': 'Joined an NGO team',
  'team.removed': 'Removed a team member',
  'user.role_changed': 'Changed a role',
  'user.suspended': 'Suspended an account',
  'user.reactivated': 'Lifted a suspension',
  'volunteer.verified': 'Verified a volunteer',
  'volunteer.rejected': 'Did not approve a volunteer',
  'volunteer.suspended': 'Suspended a volunteer',
};
const actionLabel = (action: string) => ACTION[action] ?? action.replace(/[._]/g, ' ');

const ENTITIES: Record<string, string> = {
  donation: 'Donations',
  request: 'Requests',
  allocation: 'Matches',
  assignment: 'Deliveries',
  ngo: 'NGOs',
  volunteer: 'Volunteers',
  user: 'Accounts',
  complaint: 'Problem reports',
  document: 'Documents',
  category: 'Categories',
  area: 'Service areas',
  settings: 'Settings',
  report: 'Downloads',
};

/** "reason: Hall closed early" from whatever was recorded with an action. */
function describe(details: AuditLogDTO['details']): string {
  if (!details) return '';
  const text = (v: unknown): string => {
    if (v && typeof v === 'object' && 'from' in v && 'to' in v) return `${String(v.from)} to ${String(v.to)}`;
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
  };
  return Object.entries(details)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `${k.replace(/([A-Z])/g, ' $1').toLowerCase()}: ${text(v)}`)
    .join('; ');
}

export function AuditLogPage() {
  const [params, setParams] = useSearchParams();
  const [text, setText, search] = useSearchText();
  const page = Number(params.get('page') ?? 1);
  const get = (k: string) => params.get(k) ?? '';
  const filters = { entityType: get('type'), from: get('from'), to: get('to') };
  const list = useAuditLogs({ ...filters, search, page, pageSize: 25 });
  const go = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    next.delete('page');
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  return (
    <>
      <title>Audit log</title>
      <PageHeader title="Audit log" description="Every important action, who did it and when. Entries cannot be changed or deleted here." />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Search">
          <Input type="search" placeholder="Person, code or name" value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <Field label="About">
          <Select value={filters.entityType} onChange={(e) => go({ type: e.target.value })}>
            <option value="">Everything</option>
            {Object.entries(ENTITIES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="From">
          <Input type="date" value={filters.from} onChange={(e) => go({ from: e.target.value })} />
        </Field>
        <Field label="To">
          <Input type="date" value={filters.to} onChange={(e) => go({ to: e.target.value })} />
        </Field>
      </div>
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <DataTable<AuditLogDTO>
                caption="Audit log"
                rows={data.items}
                columns={[
                  { key: 'action', header: 'Action', primary: true, cell: (l) => <span className="font-semibold">{actionLabel(l.action)}</span> },
                  { key: 'entity', header: 'About', cell: (l) => l.entity.label ?? ENTITIES[l.entity.type] ?? l.entity.type },
                  {
                    key: 'actor',
                    header: 'By',
                    cell: (l) => (
                      <>
                        {l.actor.name}
                        <span className="block text-ink-500">{l.actor.role === 'system' ? 'Automatic' : ROLE_LABEL[l.actor.role]}</span>
                      </>
                    ),
                  },
                  { key: 'details', header: 'Details', className: 'max-w-80', cell: (l) => <span className="break-words text-ink-700">{describe(l.details)}</span> },
                  { key: 'at', header: 'When', className: 'whitespace-nowrap', cell: (l) => <time dateTime={l.at}>{formatWhen(l.at)}</time> },
                ]}
              />
              <Pagination {...data} onPage={(p) => { const next = new URLSearchParams(params); next.set('page', String(p)); setParams(next); }} />
            </>
          ) : (
            <EmptyState icon={FileClock} title="Nothing matches">
              Change the dates or clear the search.
            </EmptyState>
          )
        }
      </QueryView>
    </>
  );
}
