import type { VerificationStatus } from '@milbaant/shared';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/overlay';
import { useVerify } from '@/features/organisations';

/** Approve, decline or suspend an NGO or volunteer. A reason is required for anything but approval. */
export function VerifyActions({ kind, id, name, status, size = 'md' }: { kind: 'ngos' | 'volunteers'; id: string; name: string; status: VerificationStatus; size?: 'sm' | 'md' }) {
  const verify = useVerify(kind, id);
  const reason = { label: 'Reason, shown to them', placeholder: 'For example: the certificate is not readable' };
  return (
    <>
      {status !== 'verified' && (
        <ConfirmButton
          trigger={<Button size={size}>{status === 'suspended' ? 'Lift suspension' : 'Verify'}</Button>}
          title={`Verify ${name}?`}
          description={kind === 'ngos' ? 'They can accept donations, see household requests and assign volunteers straight away.' : 'They can be asked to collect and deliver donations straight away.'}
          action="Verify"
          onConfirm={() => verify.mutateAsync({ decision: 'verified' })}
        />
      )}
      {status === 'pending' && (
        <ConfirmButton
          trigger={<Button variant="danger" size={size}>Do not approve</Button>}
          title={`Do not approve ${name}?`}
          description="They are told why, and can correct their details and try again."
          action="Do not approve"
          variant="danger"
          reason={reason}
          onConfirm={(note) => verify.mutateAsync({ decision: 'rejected', note })}
        />
      )}
      {status === 'verified' && (
        <ConfirmButton
          trigger={<Button variant="danger" size={size}>Suspend</Button>}
          title={`Suspend ${name}?`}
          description={kind === 'ngos' ? 'They can no longer accept donations or review requests. Deliveries already on the way are not stopped.' : 'They can no longer be asked to deliver.'}
          action="Suspend"
          variant="danger"
          reason={reason}
          onConfirm={(note) => verify.mutateAsync({ decision: 'suspended', note })}
        />
      )}
    </>
  );
}
