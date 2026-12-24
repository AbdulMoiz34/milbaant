import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/display';
import { useAccount } from '@/features/session';

/** Explains why nothing can be accepted yet, and what to do about it. */
export function VerificationNotice() {
  const { ngo } = useAccount();
  if (!ngo || ngo.verificationStatus === 'verified') return null;
  const text = {
    pending: { title: 'Your organisation is waiting for verification', body: 'You can look around and complete your profile. Donations and requests open as soon as an admin has checked your papers.' },
    rejected: { title: 'Your organisation was not approved', body: 'Correct your profile or documents, and it is checked again.' },
    suspended: { title: 'Your organisation is suspended', body: 'Contact the platform team to continue.' },
  }[ngo.verificationStatus];
  return (
    <div className="mb-6">
      <Notice tone={ngo.verificationStatus === 'pending' ? 'attention' : 'problem'} icon={ShieldAlert} title={text.title} action={<Button asChild variant="secondary" size="sm"><Link to="/ngo/organisation">Profile and documents</Link></Button>}>
        {text.body}
        {ngo.verificationNote && <p className="mt-1 font-semibold">Note from the admin: {ngo.verificationNote}</p>}
      </Notice>
    </div>
  );
}
