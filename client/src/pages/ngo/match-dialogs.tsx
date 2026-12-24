import { HandHeart, Info, Sparkles, UsersRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { REQUEST_URGENCY_LABEL, UNIT_LABEL, VEHICLE_LABEL, formatQuantity, type AllocationDTO, type DonationDetailDTO, type MatchSuggestion, type MatchingResult } from '@milbaant/shared';
import { Rating } from '@/components/domain/bits';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/display';
import { Field, FieldError, Input } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { useAllocate, useAssign } from '@/features/deliveries';
import { useVolunteers } from '@/features/organisations';
import { useRequests } from '@/features/requests';
import { useMatching } from '@/features/support';
import { errorMessage } from '@/lib/api';
import { formatAgo } from '@/lib/format';

/** Where the order comes from. The person choosing always decides. */
const RANKED_BY: Record<MatchingResult['kind'], string> = {
  requests: 'Ranked by category, distance, urgency and amount.',
  volunteers: 'Ranked by area, current load and past deliveries.',
  ngos: 'Ranked by area, category and rating.',
};
function SuggestionNote({ result }: { result: MatchingResult }) {
  if (!result.suggestions.length || !result.summary) return null;
  return (
    <p className="mb-4 flex items-start gap-2.5 rounded-md bg-brand-50 px-3.5 py-3 text-sm">
      {result.source === 'ai' ? <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden /> : <Info className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />}
      <span>
        {result.summary} <span className="text-ink-500">{result.source === 'ai' ? 'Suggested by AI.' : RANKED_BY[result.kind]} You decide.</span>
      </span>
    </p>
  );
}
function Reasons({ suggestion }: { suggestion: MatchSuggestion | undefined }) {
  if (!suggestion) return null;
  return (
    <span className="mt-1 block text-sm">
      <span className="text-ink-700">{suggestion.reasons.join('. ')}</span>
      {suggestion.cautions.length > 0 && <span className="block text-accent-700">{suggestion.cautions.join('. ')}</span>}
    </span>
  );
}
function Option({ name, checked, onSelect, children }: { name: string; checked: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <label className="grid cursor-pointer grid-cols-[1.25rem_1fr] gap-3 rounded-md border border-line-strong p-3.5 transition-colors hover:border-ink-400 has-checked:border-brand-700 has-checked:bg-brand-50 has-checked:ring-1 has-checked:ring-brand-700 has-focus-visible:outline-3 has-focus-visible:outline-accent-500">
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="mt-1 size-5 accent-brand-800" />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

export function MatchDialog({ donation: d, onClose }: { donation: DonationDetailDTO; onClose: () => void }) {
  const approved = useRequests({ scope: 'mine', status: 'approved', pageSize: 100 });
  const matching = useMatching({ kind: 'requests', donationId: d.id }, true);
  const allocate = useAllocate();
  const [chosen, setChosen] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const requests = approved.data?.items ?? [];
  const order = matching.data?.suggestions ?? [];
  // Best suggestion first; requests the ranking left out stay available at the end.
  const ranked = [...order.flatMap((s) => requests.filter((r) => r.id === s.id)), ...requests.filter((r) => !order.some((s) => s.id === r.id))];
  const select = (id: string) => {
    const r = requests.find((x) => x.id === id)!;
    setChosen(id);
    setAmount(String(r.quantity.unit === d.quantity.unit ? Math.min(r.quantity.amount, d.remainingAmount) : d.remainingAmount));
  };
  const loading = approved.isPending || matching.isPending;
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      wide
      title="Match with a household"
      description={`${formatQuantity(d.remainingAmount, d.quantity.unit)} of ${d.title} to give out`}
      footer={
        ranked.length > 0 && (
          <Button size="lg" disabled={!chosen || !(Number(amount) > 0)} loading={allocate.isPending} onClick={() => allocate.mutate({ donationId: d.id, requestId: chosen!, amount: Number(amount) }, { onSuccess: onClose })}>
            Match {Number(amount) > 0 ? formatQuantity(Number(amount), d.quantity.unit) : ''}
          </Button>
        )
      }
    >
      {loading ? (
        <ListSkeleton rows={3} />
      ) : approved.error ? (
        <ErrorState error={approved.error} onRetry={() => void approved.refetch()} />
      ) : ranked.length === 0 ? (
        <EmptyState icon={HandHeart} compact title="No approved requests yet" action={<Button asChild><Link to="/ngo/requests">Review requests</Link></Button>}>
          Approve a household request first. Then you can match it with this donation.
        </EmptyState>
      ) : (
        <>
          {matching.data && <SuggestionNote result={matching.data} />}
          <fieldset className="grid gap-2.5">
            <legend className="sr-only">Approved requests</legend>
            {ranked.map((r) => (
              <Option key={r.id} name="request" checked={chosen === r.id} onSelect={() => select(r.id)}>
                <span className="font-bold">{r.private?.name ?? r.code}</span>{' '}
                <span className="text-ink-700">
                  {r.people} {r.people === 1 ? 'person' : 'people'}, {r.area.name}
                </span>
                <span className="block">
                  {r.items} ({formatQuantity(r.quantity.amount, r.quantity.unit)}), {REQUEST_URGENCY_LABEL[r.urgency].toLowerCase()}, asked {formatAgo(r.createdAt)}
                </span>
                <Reasons suggestion={order.find((s) => s.id === r.id)} />
              </Option>
            ))}
          </fieldset>
          {chosen && (
            <div className="mt-5 max-w-xs">
              <Field label={`How many ${UNIT_LABEL[d.quantity.unit].many}?`} hint={`Up to ${formatQuantity(d.remainingAmount, d.quantity.unit)}`}>
                <Input type="number" inputMode="decimal" min={0} max={d.remainingAmount} step={UNIT_LABEL[d.quantity.unit].decimals ? 'any' : 1} value={amount} onChange={(e) => setAmount(e.target.value)} />
              </Field>
            </div>
          )}
          {allocate.error && (
            <div className="mt-4">
              <FieldError>{errorMessage(allocate.error)}</FieldError>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}

export function AssignDialog({ donation, allocation, onClose }: { donation: DonationDetailDTO; allocation: AllocationDTO; onClose: () => void }) {
  const volunteers = useVolunteers({ assignable: true, pageSize: 100 });
  const matching = useMatching({ kind: 'volunteers', donationId: donation.id, allocationId: allocation.id }, true);
  const assign = useAssign();
  const [chosen, setChosen] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const people = volunteers.data?.items ?? [];
  const order = matching.data?.suggestions ?? [];
  const ranked = [...order.flatMap((s) => people.filter((v) => v.id === s.id)), ...people.filter((v) => !order.some((s) => s.id === v.id))];
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      wide
      title="Choose a volunteer"
      description={`${formatQuantity(allocation.amount, allocation.unit)} for the ${allocation.household.label.toLowerCase()} in ${allocation.household.area?.name ?? 'the area'}`}
      footer={
        ranked.length > 0 && (
          <Button size="lg" disabled={!chosen} loading={assign.isPending} onClick={() => assign.mutate({ allocationId: allocation.id, volunteerId: chosen!, ...(note.trim() ? { note: note.trim() } : {}) }, { onSuccess: onClose })}>
            Ask this volunteer
          </Button>
        )
      }
    >
      {volunteers.isPending || matching.isPending ? (
        <ListSkeleton rows={3} />
      ) : volunteers.error ? (
        <ErrorState error={volunteers.error} onRetry={() => void volunteers.refetch()} />
      ) : ranked.length === 0 ? (
        <EmptyState icon={UsersRound} compact title="Nobody is available right now" action={<Button asChild variant="secondary"><Link to="/ngo/volunteers">See your volunteers</Link></Button>}>
          Only verified volunteers who are switched to Available can be asked. Call one of yours and ask them to switch.
        </EmptyState>
      ) : (
        <>
          {matching.data && <SuggestionNote result={matching.data} />}
          <fieldset className="grid gap-2.5">
            <legend className="sr-only">Available volunteers</legend>
            {ranked.map((v) => (
              <Option key={v.id} name="volunteer" checked={chosen === v.id} onSelect={() => setChosen(v.id)}>
                <span className="flex flex-wrap items-center gap-x-3">
                  <span className="font-bold">{v.name}</span>
                  <span className="text-ink-700">{VEHICLE_LABEL[v.vehicle]}</span>
                  <Rating value={v.rating} />
                  {!v.ngo && <span className="text-sm text-ink-500">Independent</span>}
                </span>
                <Reasons suggestion={order.find((s) => s.id === v.id)} />
              </Option>
            ))}
          </fieldset>
          <div className="mt-5">
            <Field label="Note for the volunteer" optional>
              <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Please bring an insulated bag" />
            </Field>
          </div>
          {assign.error && (
            <div className="mt-4">
              <FieldError>{errorMessage(assign.error)}</FieldError>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
