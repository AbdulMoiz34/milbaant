import { Check, CircleCheckBig, X } from 'lucide-react';
import { useState } from 'react';
import { REQUEST_FLOW, REQUEST_STATUS, type ComplaintType, type RequestStatus } from '@milbaant/shared';
import { Button } from '@/components/ui/button';
import { ChoiceGroup, Field, FieldError, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { useConfirmDelivery } from '@/features/deliveries';
import { errorFields, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatWhen } from '@/lib/format';

/** Short explanations in plain words, with the step name in Urdu underneath. */
const STEP: Partial<Record<RequestStatus, { urdu: string; now: string }>> = {
  submitted: { urdu: 'درخواست بھیج دی گئی', now: 'An NGO in your area will look at it.' },
  in_review: { urdu: 'این جی او دیکھ رہی ہے', now: 'They may call you if something is unclear.' },
  approved: { urdu: 'منظور ہو گئی', now: 'The NGO is looking for a donation that fits.' },
  matched: { urdu: 'عطیہ مل گیا', now: 'The NGO is asking a volunteer to bring it.' },
  assigned: { urdu: 'رضاکار مقرر ہو گیا', now: 'The volunteer collects the donation first.' },
  out_for_delivery: { urdu: 'راستے میں ہے', now: 'Please keep your phone with you.' },
  received: { urdu: 'وصول ہو گیا', now: 'Thank you for confirming.' },
};

/** Where a request stands, as a short vertical path. */
export function RequestSteps({ status, times = {} }: { status: RequestStatus; times?: Partial<Record<RequestStatus, string>> }) {
  if (status === 'rejected' || status === 'cancelled') return null;
  // "Delivered" is the moment between "out for delivery" and "received".
  const at = status === 'delivered' ? REQUEST_FLOW.indexOf('received') - 1 : REQUEST_FLOW.indexOf(status);
  return (
    <ol className="grid">
      {REQUEST_FLOW.map((s, i) => {
        const done = i < at || status === 'received' || (status === 'delivered' && i === at);
        const current = i === at && !done;
        const time = times[s];
        return (
          <li key={s} aria-current={current ? 'step' : undefined} className="grid grid-cols-[2rem_1fr] gap-x-3.5">
            <span aria-hidden className="relative flex justify-center">
              {i < REQUEST_FLOW.length - 1 && <span className={cn('absolute top-8 bottom-0 w-1 rounded-full', done ? 'bg-brand-600' : 'bg-steel-200')} />}
              <span className={cn('relative grid size-8 place-items-center rounded-full [&_svg]:size-4.5', done ? 'bg-brand-600 text-white' : current ? 'bg-accent-500 text-brand-950' : 'bg-steel-200 text-ink-500')}>{done ? <Check strokeWidth={3} /> : <span className="font-figure text-sm">{i + 1}</span>}</span>
            </span>
            <div className={cn('-mt-1.5 min-h-14', i < REQUEST_FLOW.length - 1 ? 'pb-4' : '', !done && !current && 'text-ink-500')}>
              <p className={cn('flex flex-wrap items-baseline gap-x-3', current ? 'text-lg font-bold' : 'font-semibold')}>
                {REQUEST_STATUS[s].label}
                <span lang="ur" className="urdu text-[0.95em] font-normal">
                  {STEP[s]?.urdu}
                </span>
              </p>
              {current && <p className="text-ink-700">{STEP[s]?.now}</p>}
              {time && <p className="text-sm text-ink-500">{formatWhen(time)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const PROBLEMS: { value: ComplaintType; label: string }[] = [
  { value: 'missing_items', label: 'Something was missing' },
  { value: 'wrong_items', label: 'It was not what I asked for' },
  { value: 'food_quality', label: 'The food was not good' },
  { value: 'other', label: 'Something else' },
];

/** The last step of a delivery: the household says whether everything arrived. */
export function ConfirmReceipt({ assignmentId, what }: { assignmentId: string; what: string }) {
  const confirm = useConfirmDelivery();
  const [reporting, setReporting] = useState(false);
  const [type, setType] = useState<ComplaintType | null>(null);
  const [note, setNote] = useState('');
  const fields = errorFields(confirm.error);
  return (
    <section className="grid gap-4 rounded-xl border-2 border-accent-500 bg-accent-50 p-5 sm:p-6">
      <div>
        <h2 className="text-xl font-bold">Did everything arrive?</h2>
        <p lang="ur" className="urdu mt-2 w-fit text-lg text-ink-700">
          کیا سب کچھ مل گیا؟
        </p>
        <p className="mt-1 text-ink-700">{what}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Button size="lg" block loading={confirm.isPending && !reporting} icon={<CircleCheckBig aria-hidden />} onClick={() => confirm.mutate({ assignmentId, allGood: true })}>
          Yes, I received it
        </Button>
        <Button size="lg" block variant="secondary" icon={<X aria-hidden />} onClick={() => setReporting(true)}>
          Something is wrong
        </Button>
      </div>
      {confirm.error && !reporting && <FieldError>{errorMessage(confirm.error)}</FieldError>}
      <Dialog
        open={reporting}
        onOpenChange={setReporting}
        title="What went wrong?"
        description="The NGO and the platform team read this and follow up."
        footer={
          <Button
            loading={confirm.isPending}
            disabled={!type}
            onClick={() =>
              void confirm
                .mutateAsync({ assignmentId, allGood: false, issueType: type!, note })
                .then(() => setReporting(false))
                .catch(() => undefined)
            }
          >
            Send report
          </Button>
        }
      >
        <ChoiceGroup legend="Choose one" value={type} onChange={setType} options={PROBLEMS} columns="grid-cols-1" />
        <Field label="Tell us more" error={fields.note} className="mt-4">
          <Textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Two of the five boxes were missing" />
        </Field>
        {confirm.error && !fields.note && (
          <div className="mt-3">
            <FieldError>{errorMessage(confirm.error)}</FieldError>
          </div>
        )}
      </Dialog>
    </section>
  );
}
