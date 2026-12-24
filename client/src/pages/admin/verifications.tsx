import { BadgeCheck, FileWarning } from 'lucide-react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { VEHICLE_LABEL, VERIFICATION_STATUS, type NgoDTO, type VerificationStatus, type VolunteerDTO } from '@milbaant/shared';
import { CallLink, Rating } from '@/components/domain/bits';
import { DocumentList } from '@/components/domain/documents';
import { VerifyActions } from '@/components/domain/verify-actions';
import { DataTable, DemoTag, EmptyState, Facts, ListSkeleton, Notice, PageHeader, PageSkeleton, Pagination, Panel, QueryView, StatusChip } from '@/components/ui/display';
import { Input, Segmented, Select } from '@/components/ui/form';
import { useApplicantDocuments, useNgo, useNgos, useVolunteer, useVolunteers } from '@/features/organisations';
import { formatAgo, formatDate } from '@/lib/format';
import { useSearchText } from '@/lib/search';

type Kind = 'ngos' | 'volunteers';
const STATUSES: VerificationStatus[] = ['pending', 'verified', 'rejected', 'suspended'];

export function VerificationsPage() {
  const [params, setParams] = useSearchParams();
  const kind: Kind = params.get('kind') === 'volunteers' ? 'volunteers' : 'ngos';
  const status = (params.get('status') as VerificationStatus | null) ?? 'pending';
  const page = Number(params.get('page') ?? 1);
  const [text, setText, search] = useSearchText();
  const filters = { status, page, pageSize: 15, search };
  const pendingNgos = useNgos({ status: 'pending', pageSize: 1 });
  const pendingVolunteers = useVolunteers({ status: 'pending', pageSize: 1 });
  const go = (patch: Record<string, string>) => setParams({ kind, status, ...patch });
  return (
    <>
      <title>Verifications</title>
      <PageHeader title="Verifications" description="Only verified NGOs and volunteers can take part in deliveries." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented<Kind>
          label="Who?"
          value={kind}
          onChange={(k) => go({ kind: k })}
          options={[
            { value: 'ngos', label: 'NGOs', count: pendingNgos.data?.total },
            { value: 'volunteers', label: 'Volunteers', count: pendingVolunteers.data?.total },
          ]}
        />
        <Select aria-label="Status" value={status} onChange={(e) => go({ status: e.target.value })} className="w-full sm:w-52">
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {VERIFICATION_STATUS[s].label}
            </option>
          ))}
        </Select>
        <Input type="search" aria-label="Search by name" placeholder="Search by name" value={text} onChange={(e) => setText(e.target.value)} className="sm:w-64" />
      </div>
      {kind === 'ngos' ? <NgoList filters={filters} onPage={(p) => go({ page: String(p) })} /> : <VolunteerList filters={filters} onPage={(p) => go({ page: String(p) })} />}
    </>
  );
}

type ListProps = { filters: Record<string, string | number | undefined>; onPage: (page: number) => void };

function Nothing() {
  return (
    <EmptyState icon={BadgeCheck} title="Nobody here right now">
      New applications arrive here. You also get a notification.
    </EmptyState>
  );
}
function NgoList({ filters, onPage }: ListProps) {
  const list = useNgos(filters);
  const navigate = useNavigate();
  return (
    <QueryView query={list}>
      {(data) =>
        data.items.length ? (
          <>
            <DataTable<NgoDTO>
              caption="NGOs"
              rows={data.items}
              onRow={(n) => void navigate(`/admin/verifications/ngos/${n.id}`)}
              columns={[
                {
                  key: 'name',
                  header: 'Organisation',
                  primary: true,
                  cell: (n) => (
                    <span className="flex flex-wrap items-center gap-2">
                      <Link to={`/admin/verifications/ngos/${n.id}`} className="font-bold text-brand-800 underline-offset-4 hover:underline">
                        {n.name}
                      </Link>
                      {n.isDemo && <DemoTag />}
                    </span>
                  ),
                },
                { key: 'number', header: 'Registration number', cell: (n) => n.registrationNumber },
                { key: 'areas', header: 'Areas', cell: (n) => n.serviceAreas.map((a) => a.name).join(', ') || 'None' },
                { key: 'when', header: 'Applied', cell: (n) => formatAgo(n.createdAt) },
                { key: 'status', header: 'Status', cell: (n) => <StatusChip meta={VERIFICATION_STATUS[n.verificationStatus]} /> },
              ]}
            />
            <Pagination {...data} onPage={onPage} />
          </>
        ) : (
          <Nothing />
        )
      }
    </QueryView>
  );
}
function VolunteerList({ filters, onPage }: ListProps) {
  const list = useVolunteers(filters);
  const navigate = useNavigate();
  return (
    <QueryView query={list}>
      {(data) =>
        data.items.length ? (
          <>
            <DataTable<VolunteerDTO>
              caption="Volunteers"
              rows={data.items}
              onRow={(v) => void navigate(`/admin/verifications/volunteers/${v.id}`)}
              columns={[
                {
                  key: 'name',
                  header: 'Volunteer',
                  primary: true,
                  cell: (v) => (
                    <span className="flex flex-wrap items-center gap-2">
                      <Link to={`/admin/verifications/volunteers/${v.id}`} className="font-bold text-brand-800 underline-offset-4 hover:underline">
                        {v.name}
                      </Link>
                      {v.isDemo && <DemoTag />}
                    </span>
                  ),
                },
                { key: 'ngo', header: 'With', cell: (v) => v.ngo?.name ?? 'Independent' },
                { key: 'vehicle', header: 'Travels by', cell: (v) => VEHICLE_LABEL[v.vehicle] },
                { key: 'when', header: 'Applied', cell: (v) => formatAgo(v.createdAt) },
                { key: 'status', header: 'Status', cell: (v) => <StatusChip meta={VERIFICATION_STATUS[v.verificationStatus]} /> },
              ]}
            />
            <Pagination {...data} onPage={onPage} />
          </>
        ) : (
          <Nothing />
        )
      }
    </QueryView>
  );
}

/* ------------------------------------------------------------------ One application */

const Back = ({ kind }: { kind: Kind }) => (
  <Link to={`/admin/verifications?kind=${kind}`} className="mb-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-800 underline-offset-4 hover:underline">
    <ArrowLeft className="size-4" aria-hidden /> Verifications
  </Link>
);

function Papers({ kind, id }: { kind: Kind; id: string }) {
  const documents = useApplicantDocuments(kind, id);
  return (
    <Panel title="Documents" description="Private. Only the applicant and the people who verify them can open these files.">
      <QueryView query={documents} skeleton={<ListSkeleton rows={2} className="h-14" />}>
        {(list) =>
          list.length ? (
            <DocumentList documents={list} />
          ) : (
            <Notice tone="attention" icon={FileWarning} title="No documents yet">
              Ask for them before you verify this application.
            </Notice>
          )
        }
      </QueryView>
    </Panel>
  );
}

export function NgoVerificationPage() {
  const { id = '' } = useParams();
  const ngo = useNgo(id);
  return (
    <div className="max-w-4xl">
      <Back kind="ngos" />
      <QueryView query={ngo} skeleton={<PageSkeleton />}>
        {(n) => (
          <>
            <title>{n.name}</title>
            <PageHeader
              title={n.name}
              description={
                <span className="flex flex-wrap items-center gap-2">
                  <StatusChip meta={VERIFICATION_STATUS[n.verificationStatus]} /> {n.verifiedAt && `since ${formatDate(n.verifiedAt)}`} {n.isDemo && <DemoTag />}
                </span>
              }
              actions={<VerifyActions kind="ngos" id={n.id} name={n.name} status={n.verificationStatus} />}
            />
            <div className="grid gap-5">
              {n.verificationNote && (
                <Notice title="Last note sent to them">{n.verificationNote}</Notice>
              )}
              <Papers kind="ngos" id={n.id} />
              <Panel title="Application">
                <Facts
                  items={[
                    { label: 'Registration number', value: n.registrationNumber },
                    { label: 'Applied', value: formatDate(n.createdAt) },
                    { label: 'Phone', value: <CallLink phone={n.phone} /> },
                    { label: 'Email', value: n.email },
                    { label: 'Office', value: n.address },
                    { label: 'Areas', value: n.serviceAreas.map((a) => a.name).join(', ') || 'None chosen' },
                    { label: 'Accepts', value: n.categories.map((c) => c.name).join(', ') || 'Every category' },
                    { label: 'Donations completed', value: (n.completedDonations ?? 0).toLocaleString('en') },
                    { label: 'Rating', value: <Rating value={n.rating} /> },
                  ]}
                />
                {n.description && <p className="mt-5 max-w-[65ch] border-t border-line pt-4 text-ink-700">{n.description}</p>}
              </Panel>
            </div>
          </>
        )}
      </QueryView>
    </div>
  );
}

export function VolunteerVerificationPage() {
  const { id = '' } = useParams();
  const volunteer = useVolunteer(id);
  return (
    <div className="max-w-4xl">
      <Back kind="volunteers" />
      <QueryView query={volunteer} skeleton={<PageSkeleton />}>
        {(v) => (
          <>
            <title>{v.name}</title>
            <PageHeader
              title={v.name}
              description={
                <span className="flex flex-wrap items-center gap-2">
                  <StatusChip meta={VERIFICATION_STATUS[v.verificationStatus]} /> {v.isDemo && <DemoTag />}
                </span>
              }
              actions={<VerifyActions kind="volunteers" id={v.id} name={v.name} status={v.verificationStatus} />}
            />
            <div className="grid gap-5">
              {v.verificationNote && <Notice title="Last note sent to them">{v.verificationNote}</Notice>}
              <Papers kind="volunteers" id={v.id} />
              <Panel title="Application">
                <Facts
                  items={[
                    { label: 'With', value: v.ngo?.name ?? 'Independent' },
                    { label: 'Applied', value: formatDate(v.createdAt) },
                    { label: 'Phone', value: <CallLink phone={v.phone} /> },
                    { label: 'Email', value: v.email },
                    { label: 'Travels by', value: VEHICLE_LABEL[v.vehicle] },
                    { label: 'Areas', value: v.serviceAreas.map((a) => a.name).join(', ') || 'None chosen' },
                    { label: 'Deliveries made', value: v.completedTasks },
                    { label: 'Rating', value: <Rating value={v.rating} /> },
                  ]}
                />
                {v.about && <p className="mt-5 max-w-[65ch] border-t border-line pt-4 text-ink-700">{v.about}</p>}
              </Panel>
            </div>
          </>
        )}
      </QueryView>
    </div>
  );
}
