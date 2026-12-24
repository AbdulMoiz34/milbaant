import { ArrowLeft, UserSearch } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { AVAILABILITY, DONOR_TYPE_LABEL, ROLES, ROLE_LABEL, VERIFICATION_STATUS, type AdminUserDetail, type Role, type UserDTO, type UserStatus } from '@milbaant/shared';
import { CallLink } from '@/components/domain/bits';
import { CopyLink } from '@/components/domain/copy-link';
import { Button } from '@/components/ui/button';
import { Chip, DataTable, DemoTag, EmptyState, Facts, PageHeader, PageSkeleton, Pagination, Panel, QueryView, StatStrip, StatusChip } from '@/components/ui/display';
import { Field, FieldError, Input, Select } from '@/components/ui/form';
import { ConfirmButton } from '@/components/ui/overlay';
import { useUser, useUserActions, useUsers } from '@/features/admin';
import { useAccount } from '@/features/session';
import { errorMessage } from '@/lib/api';
import { formatAgo, formatDate, formatWhen } from '@/lib/format';
import { useSearchText, withoutEmpty } from '@/lib/search';

const StatusOf = ({ status }: { status: UserStatus }) => <Chip tone={status === 'active' ? 'progress' : 'problem'}>{status === 'active' ? 'Active' : 'Suspended'}</Chip>;

export function UsersPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const role = params.get('role') ?? '';
  const status = params.get('status') ?? '';
  const page = Number(params.get('page') ?? 1);
  const [text, setText, search] = useSearchText();
  const list = useUsers({ role: role || undefined, status: status || undefined, search, page, pageSize: 20 });
  const go = (patch: Record<string, string>) => setParams(withoutEmpty({ role, status, ...patch }));
  return (
    <>
      <title>Users</title>
      <PageHeader title="Users" />
      <div className="mb-4 flex flex-wrap gap-3">
        <Input type="search" aria-label="Search by name, email or phone" placeholder="Name, email or phone" value={text} onChange={(e) => setText(e.target.value)} className="sm:w-72" />
        <Select aria-label="Role" value={role} onChange={(e) => go({ role: e.target.value })} className="flex-1 sm:w-44 sm:flex-none">
          <option value="">Every role</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </Select>
        <Select aria-label="Status" value={status} onChange={(e) => go({ status: e.target.value })} className="flex-1 sm:w-44 sm:flex-none">
          <option value="">Every status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </Select>
      </div>
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <DataTable<UserDTO>
                caption="Users"
                rows={data.items}
                onRow={(u) => void navigate(`/admin/users/${u.id}`)}
                columns={[
                  {
                    key: 'name',
                    header: 'Name',
                    primary: true,
                    cell: (u) => (
                      <span className="flex flex-wrap items-center gap-2">
                        <Link to={`/admin/users/${u.id}`} className="font-bold text-brand-800 underline-offset-4 hover:underline">
                          {u.name}
                        </Link>
                        {u.isDemo && <DemoTag />}
                      </span>
                    ),
                  },
                  { key: 'role', header: 'Role', cell: (u) => ROLE_LABEL[u.role] },
                  { key: 'email', header: 'Email', cell: (u) => u.email },
                  { key: 'last', header: 'Last sign-in', cell: (u) => (u.lastLoginAt ? formatAgo(u.lastLoginAt) : 'Never') },
                  { key: 'status', header: 'Status', cell: (u) => <StatusOf status={u.status} /> },
                ]}
              />
              <Pagination {...data} onPage={(p) => go({ page: String(p) })} />
            </>
          ) : (
            <EmptyState icon={UserSearch} title="Nobody matches">
              Try another name, or clear the filters.
            </EmptyState>
          )
        }
      </QueryView>
    </>
  );
}

export function UserPage() {
  const { id = '' } = useParams();
  const user = useUser(id);
  return (
    <div className="max-w-4xl">
      <Link to="/admin/users" className="mb-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-800 underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Users
      </Link>
      <QueryView query={user} skeleton={<PageSkeleton />}>
        {(d) => <Detail detail={d} />}
      </QueryView>
    </div>
  );
}

function Detail({ detail: d }: { detail: AdminUserDetail }) {
  const { user: u } = d;
  const me = useAccount();
  const own = me.id === u.id;
  const actions = useUserActions(u.id);
  return (
    <>
      <title>{u.name}</title>
      <PageHeader
        title={u.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {ROLE_LABEL[u.role]} <StatusOf status={u.status} /> {u.isDemo && <DemoTag />}
          </span>
        }
        actions={
          !own &&
          (u.status === 'active' ? (
            <ConfirmButton
              trigger={<Button variant="danger">Suspend account</Button>}
              title={`Suspend ${u.name}?`}
              description="They are signed out at once and cannot sign in until you lift the suspension."
              action="Suspend account"
              variant="danger"
              reason={{ label: 'Reason, kept in the audit log' }}
              onConfirm={(reason) => actions.setStatus.mutateAsync({ status: 'suspended', reason })}
            />
          ) : (
            <ConfirmButton trigger={<Button>Lift suspension</Button>} title={`Let ${u.name} back in?`} description="They can sign in again straight away." action="Lift suspension" onConfirm={() => actions.setStatus.mutateAsync({ status: 'active' })} />
          ))
        }
      />
      <div className="grid gap-5">
        <StatStrip
          items={[
            { label: 'Donations posted', value: d.activity.donations },
            { label: 'Requests sent', value: d.activity.requests },
            { label: 'Deliveries made', value: d.activity.deliveries },
            { label: 'Problems reported', value: d.activity.complaints },
          ]}
        />
        <Panel title="Account">
          <Facts
            items={[
              { label: 'Email', value: u.email },
              { label: 'Phone', value: <CallLink phone={u.phone} /> },
              { label: 'Joined', value: formatDate(u.createdAt) },
              { label: 'Last sign-in', value: u.lastLoginAt ? formatWhen(u.lastLoginAt) : 'Never' },
              ...(d.donor
                ? [
                    { label: 'Donor type', value: DONOR_TYPE_LABEL[d.donor.donorType] },
                    { label: 'Organisation', value: d.donor.organizationName ?? 'None' },
                  ]
                : []),
              ...(d.volunteer
                ? [
                    { label: 'Volunteer status', value: <StatusChip meta={VERIFICATION_STATUS[d.volunteer.verificationStatus]} /> },
                    { label: 'Availability', value: AVAILABILITY[d.volunteer.availability].label },
                    { label: 'With', value: d.volunteer.ngo?.name ?? 'Independent' },
                  ]
                : []),
              ...(d.ngo
                ? [
                    { label: 'Organisation', value: <Link to={`/admin/verifications/ngos/${d.ngo.id}`} className="text-brand-800 underline underline-offset-4">{d.ngo.name}</Link> },
                    { label: 'Organisation status', value: <StatusChip meta={VERIFICATION_STATUS[d.ngo.verificationStatus]} /> },
                  ]
                : []),
              ...(d.beneficiary
                ? [
                    { label: 'Household', value: `${d.beneficiary.householdSize} ${d.beneficiary.householdSize === 1 ? 'person' : 'people'}` },
                    { label: 'Area', value: d.beneficiary.area?.name ?? 'None' },
                  ]
                : []),
            ]}
          />
          {d.volunteer && (
            <p className="mt-5">
              <Link to={`/admin/verifications/volunteers/${d.volunteer.id}`} className="font-semibold text-brand-800 underline underline-offset-4">
                Open verification
              </Link>
            </p>
          )}
        </Panel>
        {!own && (
          <div className="grid gap-5 md:grid-cols-2">
            <RoleForm user={u} setRole={(role) => actions.setRole.mutateAsync(role)} />
            <Panel title="Password help">
              <p className="mb-4 text-ink-700">Create a link that lets this person choose a new password. It works once, for 24 hours. Send it to them yourself.</p>
              {actions.resetLink.data ? (
                <CopyLink url={actions.resetLink.data.url} />
              ) : (
                <Button variant="secondary" loading={actions.resetLink.isPending} onClick={() => actions.resetLink.mutate()}>
                  Create reset link
                </Button>
              )}
            </Panel>
          </div>
        )}
      </div>
    </>
  );
}

function RoleForm({ user, setRole }: { user: UserDTO; setRole: (role: Role) => Promise<unknown> }) {
  const [role, choose] = useState<Role>(user.role);
  const [error, setError] = useState<string | null>(null);
  if (user.role === 'ngo') {
    return (
      <Panel title="Role">
        <p className="text-ink-700">NGO accounts belong to a team. The owner of the organisation adds and removes people on the Team page.</p>
      </Panel>
    );
  }
  return (
    <Panel title="Role">
      <Field label="What this person may do" hint={<Link to="/admin/roles" className="underline underline-offset-4">Compare roles</Link>}>
        <Select value={role} onChange={(e) => choose(e.target.value as Role)}>
          {ROLES.filter((r) => r !== 'ngo').map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </Select>
      </Field>
      <div className="mt-4 grid gap-3">
        <ConfirmButton
          trigger={
            <Button variant="secondary" disabled={role === user.role} className="justify-self-start">
              Change role
            </Button>
          }
          title={`Make ${user.name} a ${ROLE_LABEL[role].toLowerCase()}?`}
          description={role === 'admin' ? 'They get full access to every record and setting on this platform.' : 'They are signed out and see the new dashboard at their next sign-in.'}
          action="Change role"
          variant={role === 'admin' ? 'danger' : 'primary'}
          onConfirm={() =>
            setRole(role).catch((e: unknown) => {
              setError(errorMessage(e));
              throw e;
            })
          }
        />
        {error && <FieldError>{error}</FieldError>}
      </div>
    </Panel>
  );
}
