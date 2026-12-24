import { ChevronDown, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import type { VolunteerDTO } from '@milbaant/shared';
import { DocumentList } from '@/components/domain/documents';
import { VerifyActions } from '@/components/domain/verify-actions';
import { VolunteerRow } from '@/components/domain/volunteer-row';
import { Button } from '@/components/ui/button';
import { EmptyState, ListSkeleton, PageHeader, Pagination, QueryView } from '@/components/ui/display';
import { Segmented } from '@/components/ui/form';
import { useApplicantDocuments, useVolunteers } from '@/features/organisations';
import { useAccount } from '@/features/session';
import { VerificationNotice } from './verification-notice';

type View = 'verified' | 'pending' | 'rejected' | 'suspended';
const EMPTY: Record<View, string> = { verified: 'No verified volunteers yet', pending: 'No applicants right now', rejected: 'Nobody has been declined', suspended: 'Nobody is suspended' };

export function NgoVolunteersPage() {
  const { ngo } = useAccount();
  const [params, setParams] = useSearchParams();
  const view = (params.get('view') as View | null) ?? 'verified';
  const page = Number(params.get('page') ?? 1);
  const list = useVolunteers({ status: view, page, pageSize: 20 });
  const pending = useVolunteers({ status: 'pending', pageSize: 1 });
  const registerUrl = `${window.location.origin}/register?role=volunteer`;
  return (
    <>
      <title>Volunteers</title>
      <PageHeader title="Volunteers" description="Your own volunteers, plus verified independent ones who cover your areas." />
      <VerificationNotice />
      <Segmented<View>
        label="Which volunteers?"
        value={view}
        onChange={(v) => setParams({ view: v })}
        options={[
          { value: 'verified', label: 'Verified' },
          { value: 'pending', label: 'Applicants', count: pending.data?.total },
          { value: 'rejected', label: 'Not approved' },
          { value: 'suspended', label: 'Suspended' },
        ]}
        className="mb-4 w-fit"
      />
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                {data.items.map((v) => (
                  <Item key={v.id} volunteer={v} mine={v.ngo?.id === ngo?.id} canVerify={ngo?.verificationStatus === 'verified'} />
                ))}
              </ul>
              <Pagination {...data} onPage={(p) => setParams({ view, page: String(p) })} />
            </>
          ) : (
            <EmptyState icon={UsersRound} title={EMPTY[view]}>
              {(view === 'verified' || view === 'pending') && (
                <>
                  Share this link with people who want to help. They choose your organisation when they sign up.
                  <span className="mt-2 block rounded-md bg-sunken px-3 py-2 text-sm font-semibold break-all select-all">{registerUrl}</span>
                </>
              )}
            </EmptyState>
          )
        }
      </QueryView>
    </>
  );
}

function Item({ volunteer: v, mine, canVerify }: { volunteer: VolunteerDTO; mine: boolean; canVerify: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <VolunteerRow
      volunteer={v}
      actions={
        mine && (
          <>
            {canVerify && <VerifyActions kind="volunteers" id={v.id} name={v.name} status={v.verificationStatus} size="sm" />}
            <Button variant="quiet" size="sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
              Documents <ChevronDown className={open ? 'rotate-180 transition-transform' : 'transition-transform'} aria-hidden />
            </Button>
          </>
        )
      }
    >
      {open && <Papers id={v.id} />}
    </VolunteerRow>
  );
}
function Papers({ id }: { id: string }) {
  const documents = useApplicantDocuments('volunteers', id);
  return (
    <QueryView query={documents} skeleton={<ListSkeleton rows={1} className="h-14" />}>
      {(list) => (list.length ? <DocumentList documents={list} /> : <p className="text-sm text-ink-700">No documents uploaded yet.</p>)}
    </QueryView>
  );
}
