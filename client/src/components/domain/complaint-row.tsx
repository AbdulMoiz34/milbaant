import { Link } from 'react-router';
import { COMPLAINT_STATUS, COMPLAINT_TYPE_LABEL, ROLE_LABEL, type ComplaintDTO } from '@milbaant/shared';
import { StatusChip } from '@/components/ui/display';
import { formatAgo } from '@/lib/format';

export function ComplaintRow({ complaint: c, to }: { complaint: ComplaintDTO; to?: string }) {
  return (
    <li className="relative grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-start sm:p-5">
      <div className="min-w-0">
        {to ? (
          <Link to={to} className="font-bold after:absolute after:inset-0 hover:underline">
            {c.subject}
          </Link>
        ) : (
          <p className="font-bold">{c.subject}</p>
        )}
        {c.description && <p className="line-clamp-2 max-w-[75ch] text-ink-700">{c.description}</p>}
        <p className="mt-1 text-sm text-ink-500">
          {COMPLAINT_TYPE_LABEL[c.type]}. {c.code}, {to && `${c.raisedBy.name} (${ROLE_LABEL[c.raisedBy.role].toLowerCase()}), `}
          {formatAgo(c.createdAt)}
        </p>
        {!to && c.resolution && (
          <p className="mt-2 max-w-[75ch] rounded-md bg-brand-50 px-3 py-2 text-sm">
            <strong>Outcome:</strong> {c.resolution}
          </p>
        )}
      </div>
      <StatusChip meta={COMPLAINT_STATUS[c.status]} className="justify-self-start" />
    </li>
  );
}
