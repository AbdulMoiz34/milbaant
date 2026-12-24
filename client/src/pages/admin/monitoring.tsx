import { HandHeart, Lock, PackageSearch } from 'lucide-react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router';
import { ACTIVE_DONATION_STATUSES, DONATION_STATUS, DONATION_STATUSES, REQUEST_STATUS, REQUEST_STATUSES, formatQuantity, type DonationDTO, type RequestDTO, type RequestDetailDTO } from '@milbaant/shared';
import { DeliveriesBoard } from '@/components/domain/deliveries-board';
import { DonationView } from '@/components/domain/donation-view';
import { HouseholdFacts, RequestView } from '@/components/domain/request-view';
import { Button } from '@/components/ui/button';
import { DataTable, DemoTag, EmptyState, PageHeader, PageSkeleton, Pagination, QueryView, StatusChip } from '@/components/ui/display';
import { Input, Select } from '@/components/ui/form';
import { ConfirmButton } from '@/components/ui/overlay';
import { useOpenContact } from '@/features/admin';
import { useDonation, useDonationActions, useDonations } from '@/features/donations';
import { useMeta } from '@/features/meta';
import { useNgos } from '@/features/organisations';
import { useRequest, useRequestStatus, useRequests } from '@/features/requests';
import { formatAgo } from '@/lib/format';
import { useSearchText } from '@/lib/search';

/** Filters live in the address, so a filtered list can be bookmarked or shared. */
function useFilters(keys: string[]) {
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(keys.map((k) => [k, params.get(k) ?? '']));
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    next.delete('page');
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  return { values, set, page: Number(params.get('page') ?? 1), clear: () => setParams({}) };
}

export function AdminDonationsPage() {
  const { values: f, set, page, clear } = useFilters(['status', 'group', 'category', 'area', 'ngo']);
  const [text, setText, search] = useSearchText();
  const meta = useMeta();
  const ngos = useNgos({ status: 'verified', pageSize: 100 });
  const navigate = useNavigate();
  const list = useDonations({ ...f, search, page, pageSize: 20, sort: 'newest' });
  const statusValue = f.status || (f.group === 'active' ? 'active' : f.group === 'closed' ? 'closed' : '');
  return (
    <>
      <title>Donations</title>
      <PageHeader title="Donations" />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Input type="search" aria-label="Search by item or code" placeholder="Item or code" value={text} onChange={(e) => setText(e.target.value)} />
        <Select aria-label="Status" value={statusValue} onChange={(e) => set(['active', 'closed'].includes(e.target.value) ? { group: e.target.value, status: '' } : { group: '', status: e.target.value })}>
          <option value="">Every status</option>
          <option value="active">Active</option>
          <option value="closed">Finished</option>
          <option value="expired,failed">Expired or failed</option>
          {DONATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {DONATION_STATUS[s].label}
            </option>
          ))}
        </Select>
        <Select aria-label="Category" value={f.category} onChange={(e) => set({ category: e.target.value })}>
          <option value="">Every category</option>
          {meta.data?.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Area" value={f.area} onChange={(e) => set({ area: e.target.value })}>
          <option value="">Every area</option>
          {meta.data?.serviceAreas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
        <Select aria-label="NGO" value={f.ngo} onChange={(e) => set({ ngo: e.target.value })}>
          <option value="">Every NGO</option>
          {ngos.data?.items.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </Select>
      </div>
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <DataTable<DonationDTO>
                caption="Donations"
                rows={data.items}
                onRow={(d) => void navigate(`/admin/donations/${d.id}`)}
                columns={[
                  {
                    key: 'title',
                    header: 'Donation',
                    primary: true,
                    cell: (d) => (
                      <span className="flex flex-wrap items-center gap-x-2">
                        <Link to={`/admin/donations/${d.id}`} className="font-bold text-brand-800 underline-offset-4 hover:underline">
                          {d.title}
                        </Link>
                        {d.isDemo && <DemoTag />}
                        <span className="w-full text-ink-500">{d.code}</span>
                      </span>
                    ),
                  },
                  { key: 'quantity', header: 'Quantity', cell: (d) => formatQuantity(d.quantity.amount, d.quantity.unit) },
                  { key: 'donor', header: 'Donor', cell: (d) => d.donor.name },
                  { key: 'ngo', header: 'NGO', cell: (d) => d.ngo?.name ?? <span className="text-ink-500">None yet</span> },
                  { key: 'area', header: 'Area', cell: (d) => d.pickup.area.name },
                  { key: 'posted', header: 'Posted', className: 'whitespace-nowrap', cell: (d) => formatAgo(d.createdAt) },
                  { key: 'status', header: 'Status', cell: (d) => <StatusChip meta={DONATION_STATUS[d.status]} /> },
                ]}
              />
              <Pagination {...data} onPage={(p) => set({ page: String(p) })} />
            </>
          ) : (
            <EmptyState icon={PackageSearch} title="No donations match" action={<Button variant="secondary" onClick={() => { setText(''); clear(); }}>Clear filters</Button>} />
          )
        }
      </QueryView>
    </>
  );
}

export function AdminDonationPage() {
  const { id = '' } = useParams();
  const donation = useDonation(id);
  const actions = useDonationActions(id);
  return (
    <QueryView query={donation} skeleton={<PageSkeleton />}>
      {(d) => {
        const moving = d.allocations.some((a) => ['picked_up', 'in_transit', 'delivered', 'completed'].includes(a.status));
        return (
          <DonationView
            donation={d}
            backTo="/admin/donations"
            backLabel="Donations"
            next={
              ACTIVE_DONATION_STATUSES.includes(d.status) ? (
                <section className="grid gap-3 rounded-lg border border-line bg-surface p-5">
                  <p className="font-bold">Oversight</p>
                  <p className="text-sm text-ink-700">{moving ? 'Food is already on the way or has arrived, so this donation can no longer be cancelled. The NGO closes it.' : 'Cancel only when something is wrong with this post. The donor, the NGO and the volunteer are told.'}</p>
                  {!moving && (
                    <ConfirmButton
                      trigger={
                        <Button variant="danger" className="justify-self-start">
                          Cancel donation
                        </Button>
                      }
                      title="Cancel this donation?"
                      description="Everyone involved is told, together with your reason."
                      action="Cancel donation"
                      cancelLabel="Keep it"
                      variant="danger"
                      reason={{ label: 'Reason, shown to everyone involved' }}
                      onConfirm={(reason) => actions.cancel.mutateAsync(reason)}
                    />
                  )}
                </section>
              ) : null
            }
          />
        );
      }}
    </QueryView>
  );
}

export function AdminRequestsPage() {
  const { values: f, set, page, clear } = useFilters(['status', 'category', 'area']);
  const [text, setText, search] = useSearchText();
  const meta = useMeta();
  const navigate = useNavigate();
  const list = useRequests({ ...f, search, page, pageSize: 20 });
  return (
    <>
      <title>Requests</title>
      <PageHeader title="Requests from households" description="Contact details stay private. Open them on a request only when you need to reach the household." />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input type="search" aria-label="Search by item or code" placeholder="Item or code" value={text} onChange={(e) => setText(e.target.value)} />
        <Select aria-label="Status" value={f.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">Every status</option>
          <option value="submitted,in_review">Waiting for a decision</option>
          {REQUEST_STATUSES.map((s) => (
            <option key={s} value={s}>
              {REQUEST_STATUS[s].label}
            </option>
          ))}
        </Select>
        <Select aria-label="Category" value={f.category} onChange={(e) => set({ category: e.target.value })}>
          <option value="">Every category</option>
          {meta.data?.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Area" value={f.area} onChange={(e) => set({ area: e.target.value })}>
          <option value="">Every area</option>
          {meta.data?.serviceAreas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
      </div>
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <DataTable<RequestDTO>
                caption="Requests"
                rows={data.items}
                onRow={(r) => void navigate(`/admin/requests/${r.id}`)}
                columns={[
                  {
                    key: 'items',
                    header: 'Request',
                    primary: true,
                    cell: (r) => (
                      <span className="flex flex-wrap items-center gap-x-2">
                        <Link to={`/admin/requests/${r.id}`} className="font-bold text-brand-800 underline-offset-4 hover:underline">
                          {r.items}
                        </Link>
                        {r.isDemo && <DemoTag />}
                        <span className="w-full text-ink-500">{r.code}</span>
                      </span>
                    ),
                  },
                  { key: 'quantity', header: 'Quantity', cell: (r) => formatQuantity(r.quantity.amount, r.quantity.unit) },
                  { key: 'people', header: 'People', cell: (r) => r.people },
                  { key: 'ngo', header: 'NGO', cell: (r) => r.ngo?.name ?? <span className="text-ink-500">None yet</span> },
                  { key: 'area', header: 'Area', cell: (r) => r.area.name },
                  { key: 'asked', header: 'Asked', className: 'whitespace-nowrap', cell: (r) => formatAgo(r.createdAt) },
                  { key: 'status', header: 'Status', cell: (r) => <StatusChip meta={REQUEST_STATUS[r.status]} /> },
                ]}
              />
              <Pagination {...data} onPage={(p) => set({ page: String(p) })} />
            </>
          ) : (
            <EmptyState icon={HandHeart} title="No requests match" action={<Button variant="secondary" onClick={() => { setText(''); clear(); }}>Clear filters</Button>} />
          )
        }
      </QueryView>
    </>
  );
}

export function AdminRequestPage() {
  const { id = '' } = useParams();
  const request = useRequest(id);
  return (
    <QueryView query={request} skeleton={<PageSkeleton />}>
      {(r) => (
        <RequestView
          request={r}
          backTo="/admin/requests"
          household={<ContactGate requestId={r.id} area={r.area.name} />}
          {...(['submitted', 'in_review', 'approved'].includes(r.status) ? { next: <RequestOversight request={r} /> } : {})}
        />
      )}
    </QueryView>
  );
}

function RequestOversight({ request: r }: { request: RequestDetailDTO }) {
  const status = useRequestStatus(r.id);
  const where = { submitted: 'No NGO has taken this yet', in_review: `${r.ngo?.name ?? 'An NGO'} is reviewing this`, approved: `${r.ngo?.name ?? 'The NGO'} is looking for a donation` }[r.status as 'submitted' | 'in_review' | 'approved'];
  return (
    <section className="grid gap-3 rounded-lg border border-line bg-surface p-5">
      <p className="font-bold">{where}</p>
      <p className="text-sm text-ink-700">NGOs review requests, because they know the households in their area. Cancel one only when something is wrong with it.</p>
      <ConfirmButton
        trigger={
          <Button variant="danger" className="justify-self-start">
            Cancel request
          </Button>
        }
        title="Cancel this request?"
        description="The household and the NGO are told, together with your reason."
        action="Cancel request"
        cancelLabel="Keep it"
        variant="danger"
        reason={{ label: 'Reason, shown to the household' }}
        onConfirm={(note) => status.mutateAsync({ status: 'cancelled', note })}
      />
    </section>
  );
}

/** Household contact details stay closed until an admin needs them, and each opening is recorded. */
function ContactGate({ requestId, area }: { requestId: string; area: string }) {
  const open = useOpenContact(requestId);
  if (open.data) return <HouseholdFacts contact={open.data} area={area} />;
  return (
    <div className="grid gap-3">
      <p className="flex items-start gap-2.5 text-ink-700">
        <Lock className="mt-0.5 size-5 shrink-0 text-ink-500" aria-hidden /> Name, phone and address are kept private. Open them only when you need to contact this household.
      </p>
      <ConfirmButton
        trigger={
          <Button variant="secondary" size="sm" className="justify-self-start">
            Show contact details
          </Button>
        }
        title="Show contact details?"
        description="This is recorded in the audit log with your name and the time."
        action="Show contact details"
        onConfirm={() => open.mutateAsync()}
      />
    </div>
  );
}

export function AdminDeliveriesPage() {
  return (
    <>
      <title>Deliveries</title>
      <PageHeader title="Deliveries" description="Every delivery on the platform. A volunteer appears on the map only after choosing to share their location." />
      <DeliveriesBoard base="/admin" />
    </>
  );
}
