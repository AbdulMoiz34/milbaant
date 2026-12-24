import { CircleAlert, Clock, Phone, Star } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { COMPLAINT_TYPES, COMPLAINT_TYPE_LABEL, ROLE_LABEL, donationUrgency, type ComplaintType, type EventDTO, type Urgency } from '@milbaant/shared';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Field, FieldError, Input, Select, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { useCreateComplaint, useReview } from '@/features/support';
import { errorFields, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDuration, formatTime, formatWhen, dayDifference, formatDate, useNow } from '@/lib/format';

/* ------------------------------------------------------------------ Deadlines */

const URGENCY: Record<Urgency, string> = { critical: 'text-danger-700', soon: 'text-accent-700', normal: 'text-ink-700' };

/** "Pick up before 7:30 PM, 2 h 10 min left". Colour and words both show how urgent it is. */
export function Deadline({ label, at, className, plain }: { label: string; at: string; className?: string; plain?: boolean }) {
  const now = useNow();
  const left = new Date(at).getTime() - now;
  const urgency = donationUrgency({ pickupBy: at }, new Date(now));
  const over = left <= 0;
  return (
    <span className={cn('inline-flex items-start gap-1.5 text-sm font-medium', plain ? 'text-ink-700' : over ? URGENCY.critical : URGENCY[urgency], className)}>
      {!plain && (urgency === 'critical' || over ? <CircleAlert className="mt-[3px] size-4 shrink-0" aria-hidden /> : <Clock className="mt-[3px] size-4 shrink-0" aria-hidden />)}
      <span>
        {label} {formatWhen(at)}
        {!plain && <span className="font-normal">, {over ? 'time is over' : `${formatDuration(left)} left`}</span>}
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------ Timeline */

const DOT: Record<string, string> = {
  'donation.completed': 'bg-brand-800',
  'receipt.confirmed': 'bg-brand-800',
  'assignment.delivered': 'bg-brand-800',
  'assignment.failed': 'bg-danger-600',
  'donation.failed': 'bg-danger-600',
  'donation.expired': 'bg-danger-600',
  'donation.cancelled': 'bg-steel-400',
};
const dayName = (at: string) => {
  const difference = dayDifference(new Date(at));
  return difference === 0 ? 'Today' : difference === -1 ? 'Yesterday' : formatDate(at);
};
export function Timeline({ events }: { events: EventDTO[] }) {
  if (!events.length) return <p className="text-ink-500">Nothing has happened yet.</p>;
  return (
    <ol className="relative grid">
      {events.map((e, i) => {
        const day = dayName(e.at);
        const before = events[i - 1];
        const newDay = !before || dayName(before.at) !== day;
        return (
          <li key={e.id}>
            {newDay && <p className={cn('mb-2 text-sm font-bold', i > 0 && 'mt-2')}>{day}</p>}
            <div className="grid grid-cols-[4.6rem_1rem_1fr] gap-x-2.5">
              <time dateTime={e.at} className="pt-px text-right text-sm text-ink-500 tabular-nums">
                {formatTime(e.at)}
              </time>
              <span aria-hidden className="relative flex justify-center">
                {i < events.length - 1 && <span className="absolute top-3 bottom-[-0.5rem] w-0.5 bg-line-strong" />}
                <span className={cn('relative mt-1.5 size-2.5 rounded-full', DOT[e.type] ?? 'bg-brand-500')} />
              </span>
              <div className="pb-4">
                <p className="font-medium">{e.message}</p>
                {e.note && <p className="mt-0.5 text-sm text-ink-700">“{e.note}”</p>}
                <p className="text-xs text-ink-500">
                  {e.actorRole === 'system' ? 'Automatic' : [e.actorName && e.actorRole !== 'beneficiary' ? e.actorName : null, ROLE_LABEL[e.actorRole]].filter(Boolean).join(', ')}
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------ Contact */

export function CallLink({ phone, children }: { phone: string; children?: ReactNode }) {
  return (
    <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-brand-800 underline-offset-4 hover:underline">
      <Phone className="size-4" aria-hidden /> {children ?? phone}
    </a>
  );
}

/* ------------------------------------------------------------------ Ratings */

export function Rating({ value }: { value: { average: number; count: number } | null }) {
  if (!value) return <span className="text-sm text-ink-500">No ratings yet</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <Star className="size-4 fill-accent-500 text-accent-500" aria-hidden />
      <span className="font-figure">{value.average.toFixed(1)}</span>
      <span className="text-ink-500">
        <span className="sr-only">out of 5, </span>({value.count})
      </span>
    </span>
  );
}

export function RateForm({ allocationId, target, question, given }: { allocationId: string; target: 'ngo' | 'volunteer'; question: string; given: { rating: number } | null | undefined }) {
  const review = useReview();
  const name = useId();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  if (given) {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-700">
        You gave
        <span className="flex" role="img" aria-label={`${given.rating} of 5 stars`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} className={cn('size-4', n <= given.rating ? 'fill-accent-500 text-accent-500' : 'text-steel-300')} aria-hidden />
          ))}
        </span>
      </p>
    );
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (stars) review.mutate({ allocationId, target, rating: stars, ...(comment.trim() ? { comment: comment.trim() } : {}) });
      }}
    >
      <fieldset>
        <legend className="font-semibold">{question}</legend>
        <div className="mt-1 flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="grid size-11 cursor-pointer place-items-center rounded-md has-focus-visible:outline-3 has-focus-visible:outline-accent-500">
              <input type="radio" name={name} value={n} checked={stars === n} onChange={() => setStars(n)} className="sr-only" />
              <Star className={cn('size-7 transition-colors', n <= stars ? 'fill-accent-500 text-accent-500' : 'text-steel-400')} aria-hidden />
              <span className="sr-only">{n} of 5 stars</span>
            </label>
          ))}
        </div>
      </fieldset>
      {stars > 0 && (
        <>
          <Field label="Anything to add?" optional>
            <Textarea rows={2} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
          </Field>
          <Button type="submit" size="sm" loading={review.isPending} className="justify-self-start">
            Send rating
          </Button>
        </>
      )}
    </form>
  );
}

/* ------------------------------------------------------------------ Reporting a problem */

interface ReportProps {
  donationId?: string;
  requestId?: string;
  assignmentId?: string;
  label?: string;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
}
export function ReportProblem({ donationId, requestId, assignmentId, label = 'Report a problem', variant = 'quiet', size = 'sm' }: ReportProps) {
  const [open, setOpen] = useState(false);
  const create = useCreateComplaint();
  const [type, setType] = useState<ComplaintType>('delivery_problem');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const fields = errorFields(create.error);
  const submit = () =>
    create
      .mutateAsync({ type, subject, description, ...(donationId ? { donationId } : {}), ...(requestId ? { requestId } : {}), ...(assignmentId ? { assignmentId } : {}) })
      .then(() => {
        setOpen(false);
        setSubject('');
        setDescription('');
      })
      .catch(() => undefined);
  return (
    <>
      <Button variant={variant} size={size} icon={<CircleAlert aria-hidden />} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Report a problem"
        description="The platform team reads every report. The NGO involved is told as well."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Go back
            </Button>
            <Button loading={create.isPending} onClick={() => void submit()}>
              Send report
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Field label="What is it about?" error={fields.type}>
            <Select value={type} onChange={(e) => setType(e.target.value as ComplaintType)}>
              {COMPLAINT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {COMPLAINT_TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Short title" error={fields.subject}>
            <Input value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field label="What happened?" error={fields.description}>
            <Textarea rows={4} maxLength={1500} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          {create.error && Object.keys(fields).length === 0 && <FieldError>{errorMessage(create.error)}</FieldError>}
        </div>
      </Dialog>
    </>
  );
}
