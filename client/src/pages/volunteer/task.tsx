import { ArrowLeft, CircleCheckBig, House, LocateFixed, MapPin, Navigation, Package, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Suspense, lazy, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ASSIGNMENT_FLOW, ASSIGNMENT_STATUS, FAILURE_REASONS, FAILURE_REASON_LABEL, formatQuantity, navigationUrl, nextAssignmentStatus, type AssignmentDTO, type AssignmentStatus, type FailureReason } from '@milbaant/shared';
import { CallLink, Deadline, ReportProblem } from '@/components/domain/bits';
import { Gallery, Photo, ProofPicker } from '@/components/domain/photos';
import { Button } from '@/components/ui/button';
import { Notice, PageSkeleton, Panel, QueryView, Skeleton, StatusChip } from '@/components/ui/display';
import { ChoiceGroup, Field, FieldError, Input, SwitchRow, Textarea } from '@/components/ui/form';
import { ConfirmButton, Dialog } from '@/components/ui/overlay';
import { useAssignment, useAssignmentActions, useLocationSharing } from '@/features/deliveries';
import { useMeta } from '@/features/meta';
import { errorFields, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatAgo, formatTime, formatWhen, useNow } from '@/lib/format';

const DeliveryMap = lazy(() => import('@/components/domain/delivery-map').then((m) => ({ default: m.DeliveryMap })));

export function VolunteerTaskPage() {
  const { id = '' } = useParams();
  const task = useAssignment(id);
  return (
    <div className="max-w-4xl">
      <Link to="/volunteer" className="mb-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-800 underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> My deliveries
      </Link>
      <QueryView query={task} skeleton={<PageSkeleton />}>
        {(t) => <Task task={t} />}
      </QueryView>
    </div>
  );
}

function Task({ task: t }: { task: AssignmentDTO }) {
  const actions = useAssignmentActions(t.id);
  const sharing = useLocationSharing(t);
  const active = ['accepted', 'en_route_pickup', 'picked_up', 'en_route_delivery'].includes(t.status);
  const position = sharing.state.kind === 'on' ? sharing.state.position : null;
  // The map shows this phone's own live position while sharing, before it has made the round trip.
  const onMap: AssignmentDTO = position ? { ...t, lastLocation: { lat: position.lat, lng: position.lng, accuracy: null, recordedAt: position.at } } : t;
  return (
    <>
      <title>{`${t.donation.title}, ${t.code}`}</title>
      <header className="mb-5 flex items-start justify-between gap-4">
        <div>
          <StatusChip meta={ASSIGNMENT_STATUS[t.status]} className="text-sm" />
          <h1 className="font-display mt-2 text-2xl text-balance text-brand-900 sm:text-3xl">{t.donation.title}</h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-ink-700">
            <span className="font-figure text-xl text-brand-800">{formatQuantity(t.amount, t.unit)}</span>
            <span className="text-sm text-ink-500">
              {t.code}, for {t.ngo.name}
            </span>
            {t.ngo.phone && active && <CallLink phone={t.ngo.phone}>Call the NGO</CallLink>}
          </p>
        </div>
        {t.donation.image && <Photo image={t.donation.image} alt="" className="size-20 shrink-0 rounded-md sm:size-28" />}
      </header>

      <Steps task={t} />
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="grid gap-5">
          <NextStep task={t} actions={actions} />
          {t.ngoNote && <Notice title="Note from the NGO">{t.ngoNote}</Notice>}
          <Stop
            icon={<Package aria-hidden />}
            title="Collect from"
            done={['picked_up', 'en_route_delivery', 'delivered'].includes(t.status)}
            name={t.pickup.contactName}
            address={t.pickup.address}
            area={t.pickup.area.name}
            phone={t.pickup.contactPhone}
            extra={t.pickup.instructions}
            url={t.pickup.address ? navigationUrl({ address: `${t.pickup.address}, ${t.pickup.area.name}`, location: t.pickup.location, exact: t.pickup.exactLocation }) : null}
            hidden={t.status === 'assigned' ? 'The exact address opens after you accept.' : 'Hidden again, because this delivery has ended.'}
          />
          <Stop
            icon={<House aria-hidden />}
            title="Deliver to"
            done={t.status === 'delivered'}
            name={t.dropoff.name}
            address={t.dropoff.address}
            area={`${t.dropoff.area?.name ?? ''}, household of ${t.dropoff.people}`}
            phone={t.dropoff.phone}
            extra={t.dropoff.notes}
            url={t.dropoff.address ? navigationUrl({ address: `${t.dropoff.address}, ${t.dropoff.area?.name ?? ''}`, location: t.dropoff.location, exact: t.dropoff.exactLocation }) : null}
            hidden={t.status === 'assigned' ? 'The exact address opens after you accept.' : 'Hidden again, because this delivery has ended.'}
          />
        </div>
        <div className="grid gap-5">
          {active && <LocationSharing task={t} sharing={sharing} onChange={(on) => actions.setConsent.mutateAsync(on)} />}
          {(active || t.status === 'assigned') && (
            <Suspense fallback={<Skeleton className="h-72" />}>
              <DeliveryMap tasks={[onMap]} className="h-72" />
            </Suspense>
          )}
          {(t.pickupProofs.length > 0 || t.deliveryProofs.length > 0) && (
            <Panel title="Your photos">
              <div className="grid grid-cols-2 gap-4">
                {t.pickupProofs.length > 0 && <ProofGroup label="Pickup" images={t.pickupProofs} />}
                {t.deliveryProofs.length > 0 && <ProofGroup label="Delivery" images={t.deliveryProofs} />}
              </div>
            </Panel>
          )}
          {(active || t.notes.length > 0) && <Notes task={t} onAdd={(n) => actions.addNote.mutateAsync(n)} canAdd={active} />}
          {!['assigned', 'declined', 'cancelled'].includes(t.status) && (
            <div>
              <ReportProblem assignmentId={t.id} label="Report something to the platform team" />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

const ProofGroup = ({ label, images }: { label: string; images: AssignmentDTO['pickupProofs'] }) => (
  <div>
    <p className="mb-2 text-sm font-semibold">{label}</p>
    <Gallery images={images} alt={`${label} photo`} />
  </div>
);

/** The six delivery steps with the time each one happened. */
function Steps({ task: t }: { task: AssignmentDTO }) {
  const at = ASSIGNMENT_FLOW.indexOf(t.status);
  const reached = (s: AssignmentStatus) => t.history.findLast((h) => h.status === s);
  const current = at === -1 ? ASSIGNMENT_FLOW.filter((s) => reached(s)).length - 1 : at;
  return (
    <ol className="grid grid-cols-6 gap-1.5">
      {ASSIGNMENT_FLOW.map((s, i) => {
        const step = reached(s);
        const done = i <= current;
        return (
          <li key={s} aria-current={i === current ? 'step' : undefined}>
            <span aria-hidden className={cn('block h-2 rounded-full', done ? (i === current && t.status !== 'delivered' ? 'bg-accent-500' : 'bg-brand-600') : 'bg-steel-200')} />
            <span className={cn('mt-1.5 hidden text-xs leading-tight sm:block', i === current ? 'font-bold' : 'text-ink-500')}>{ASSIGNMENT_STATUS[s].label}</span>
            <span className="block text-xs text-ink-500 tabular-nums">{step ? formatTime(step.at) : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}

type Actions = ReturnType<typeof useAssignmentActions>;

/** One clear action at a time. */
function NextStep({ task: t, actions }: { task: AssignmentDTO; actions: Actions }) {
  const meta = useMeta();
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState('');
  const next = nextAssignmentStatus(t.status);
  const maxMb = meta.data?.limits.maxUploadMb ?? 8;
  const box = 'grid gap-4 rounded-lg border-2 border-brand-800 bg-surface p-5';
  const problem = <FailureDialog onReport={(v) => actions.setStatus.mutateAsync(v)} />;

  if (t.status === 'assigned') {
    return (
      <section aria-label="Next step" className={box}>
        <div>
          <p className="text-lg font-bold">Can you take this delivery?</p>
          <Deadline label="Collect before" at={t.pickup.windowEnd} className="mt-1" />
        </div>
        <Button size="lg" loading={actions.setStatus.isPending} onClick={() => actions.setStatus.mutate({ status: 'accepted' })}>
          Accept delivery
        </Button>
        <ConfirmButton
          trigger={<Button variant="secondary">I cannot do it</Button>}
          title="Decline this delivery?"
          description="The NGO is told and asks someone else."
          action="Decline"
          reason={{ label: 'Reason', optional: true, placeholder: 'For example: too far tonight' }}
          onConfirm={(reason) => actions.setStatus.mutateAsync({ status: 'declined', ...(reason ? { note: reason } : {}) })}
        />
      </section>
    );
  }
  if (t.status === 'delivered') {
    return (
      <Notice tone="good" icon={CircleCheckBig} title="Delivered. Thank you.">
        {t.beneficiaryConfirmedAt ? `The household confirmed ${formatWhen(t.beneficiaryConfirmedAt)}.` : t.ngoVerifiedAt ? 'The NGO has verified it.' : 'The household has been asked to confirm.'}
      </Notice>
    );
  }
  if (!next) {
    return (
      <Notice tone={t.status === 'failed' ? 'problem' : 'neutral'} icon={TriangleAlert} title={ASSIGNMENT_STATUS[t.status].label}>
        {t.failureReason ? FAILURE_REASON_LABEL[t.failureReason] : t.history.at(-1)?.note ?? 'This delivery has ended.'}
      </Notice>
    );
  }
  if (next === 'picked_up' || next === 'delivered') {
    const pickup = next === 'picked_up';
    const already = pickup ? t.pickupProofs.length : t.deliveryProofs.length;
    const needsPhoto = pickup ? (meta.data?.pickupPhotoRequired ?? true) : true;
    const error = actions.prove.error;
    return (
      <section aria-label="Next step" className={box}>
        <div>
          <p className="text-lg font-bold">{pickup ? 'At the pickup: check and photograph the food' : 'At the door: hand it over and take a photo'}</p>
          <p className="mt-1 text-sm text-ink-700">{pickup ? 'If it looks or smells wrong, do not take it. Report a problem instead.' : 'Photograph the food at the door. Please do not photograph people.'}</p>
        </div>
        <ProofPicker files={files} onChange={setFiles} maxMb={maxMb} label={pickup ? (needsPhoto ? 'Photo of the pickup' : 'Photo of the pickup (optional)') : 'Photo of the delivery'} />
        <Field label="Note" optional>
          <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder={pickup ? 'All boxes sealed and hot' : 'Handed to the family'} />
        </Field>
        {error && <FieldError>{errorFields(error).photos ?? errorMessage(error)}</FieldError>}
        <Button size="lg" loading={actions.prove.isPending} disabled={needsPhoto && files.length === 0 && already === 0} onClick={() => actions.prove.mutate({ step: next, files, ...(note.trim() ? { note: note.trim() } : {}) }, { onSuccess: () => { setFiles([]); setNote(''); } })}>
          {ASSIGNMENT_STATUS[next].action}
        </Button>
        {problem}
      </section>
    );
  }
  return (
    <section aria-label="Next step" className={box}>
      <div>
        <p className="text-lg font-bold">{next === 'en_route_pickup' ? 'Ready to go?' : 'Food collected. Go straight to the household.'}</p>
        <Deadline label={next === 'en_route_pickup' ? 'Collect before' : 'Safe until'} at={next === 'en_route_pickup' ? t.pickup.windowEnd : (t.donation.safeUntil ?? t.pickup.windowEnd)} className={cn('mt-1', next !== 'en_route_pickup' && !t.donation.safeUntil && 'hidden')} />
      </div>
      <Button size="lg" loading={actions.setStatus.isPending} onClick={() => actions.setStatus.mutate({ status: next })}>
        {ASSIGNMENT_STATUS[next].action}
      </Button>
      {problem}
    </section>
  );
}

function FailureDialog({ onReport }: { onReport: (v: { status: 'failed'; failureReason: FailureReason; note?: string }) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<FailureReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        I cannot complete this delivery
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="What went wrong?"
        description="The NGO is told at once and decides what happens next."
        footer={
          <Button
            variant="danger"
            loading={busy}
            disabled={!reason}
            onClick={() => {
              setBusy(true);
              void onReport({ status: 'failed', failureReason: reason!, ...(note.trim() ? { note: note.trim() } : {}) })
                .then(() => setOpen(false))
                .catch(() => undefined)
                .finally(() => setBusy(false));
            }}
          >
            End this delivery
          </Button>
        }
      >
        <ChoiceGroup legend="Reason" hideLegend value={reason} onChange={setReason} options={FAILURE_REASONS.map((r) => ({ value: r, label: FAILURE_REASON_LABEL[r] }))} columns="grid-cols-1" />
        <Field label="Details" optional className="mt-4">
          <Textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Dialog>
    </>
  );
}

function Stop({ icon, title, name, address, area, phone, extra, url, done, hidden }: { icon: ReactNode; title: string; name: string | null; address: string | null; area: string; phone: string | null; extra: string | null; url: string | null; done: boolean; hidden: string }) {
  return (
    <section className={cn('rounded-lg border border-line p-5', done ? 'bg-paper' : 'bg-surface')}>
      <h2 className="flex items-center gap-2 font-bold [&_svg]:size-5 [&_svg]:text-brand-600">
        {icon} {title}
        {done && <span className="ml-auto text-sm font-semibold text-brand-700">Done</span>}
      </h2>
      {address ? (
        <>
          {name && <p className="mt-2 font-semibold">{name}</p>}
          <p className={name ? '' : 'mt-2'}>{address}</p>
          <p className="text-sm text-ink-500">{area}</p>
          {extra && <p className="mt-2 rounded-md bg-sunken px-3 py-2 text-sm">{extra}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            {url && (
              <Button asChild size="sm" variant="secondary">
                <a href={url} target="_blank" rel="noreferrer">
                  <Navigation aria-hidden /> Navigate
                </a>
              </Button>
            )}
            {phone && <CallLink phone={phone} />}
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 font-medium">{area}</p>
          <p className="mt-1 flex items-start gap-1.5 text-sm text-ink-500">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> {hidden}
          </p>
        </>
      )}
    </section>
  );
}

function LocationSharing({ task, sharing, onChange }: { task: AssignmentDTO; sharing: ReturnType<typeof useLocationSharing>; onChange: (on: boolean) => Promise<unknown> }) {
  useNow(10_000);
  const { state, trackable, consented } = sharing;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = (on: boolean) => {
    setBusy(true);
    setError(null);
    onChange(on)
      .catch((e: unknown) => setError(errorMessage(e)))
      .finally(() => setBusy(false));
  };
  return (
    <section className="grid gap-3 rounded-lg border border-line bg-surface p-5">
      <SwitchRow
        label="Share my location"
        hint={trackable ? `${task.ngo.name} sees where you are until this delivery ends. You can switch it off at any time.` : 'You can switch this on once you start the trip.'}
        checked={consented}
        disabled={!trackable || busy}
        onChange={change}
      />
      {consented && (
        <p role="status" className="flex items-center gap-2 text-sm font-medium">
          {state.kind === 'on' ? (
            <>
              <LocateFixed className="size-4 text-brand-600" aria-hidden /> {state.lastSent ? `Position sent ${formatAgo(new Date(state.lastSent).toISOString())}` : 'Position found, sending'}
            </>
          ) : state.kind === 'error' ? (
            <span className="text-danger-700">{state.message}</span>
          ) : (
            <>
              <MapPin className="size-4 text-ink-500" aria-hidden /> Looking for your position
            </>
          )}
        </p>
      )}
      {error && <FieldError>{error}</FieldError>}
    </section>
  );
}

function Notes({ task: t, onAdd, canAdd }: { task: AssignmentDTO; onAdd: (note: string) => Promise<unknown>; canAdd: boolean }) {
  const [text, setText] = useState('');
  return (
    <Panel title="Delivery notes">
      {t.notes.length > 0 && (
        <ul className="mb-4 grid gap-2.5">
          {t.notes.map((n) => (
            <li key={n.id}>
              {n.text} <span className="text-sm text-ink-500">{formatWhen(n.at)}</span>
            </li>
          ))}
        </ul>
      )}
      {canAdd && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) void onAdd(text.trim()).then(() => setText(''), () => undefined);
          }}
        >
          <Input aria-label="New note" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="Traffic on the main road" />
          <Button type="submit" variant="secondary" disabled={!text.trim()}>
            Add
          </Button>
        </form>
      )}
    </Panel>
  );
}
