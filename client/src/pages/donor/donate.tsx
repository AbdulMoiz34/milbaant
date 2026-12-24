import { CircleAlert, Mic, Quote, RotateCcw, Sparkles, Square } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  CONDITION_LABEL,
  UNITS,
  UNIT_LABEL,
  donationRuleErrors,
  type DonationDetailDTO,
  type PublicMeta,
  type Unit,
  type VoiceParseResult,
} from '@milbaant/shared';
import { PhotoPicker, type PhotoItem } from '@/components/domain/photos';
import { PlaceField } from '@/components/domain/place-field';
import { Button } from '@/components/ui/button';
import { Notice, PageHeader, Panel, QueryView } from '@/components/ui/display';
import { ChoiceGroup, Field, FieldError, Input, Segmented, Select, Textarea } from '@/components/ui/form';
import { applyDraft, buildDonation, conditionsFor, emptyForm, formFromDonation, photosFromDonation, toFormErrors, type DonationForm, type Evidence, type FormErrors, type FormKey } from '@/features/donation-form';
import { useCreateDonation, useDonation, useUpdateDonation } from '@/features/donations';
import { useMeta } from '@/features/meta';
import { useAccount } from '@/features/session';
import { SPEECH_LANGUAGES, useSpeech, type SpeechLanguage } from '@/features/speech';
import { useDescribe, useUnderstand } from '@/features/support';
import { errorFields, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { plural, toLocalInput, useNow } from '@/lib/format';

type Mode = 'voice' | 'text' | 'form';

/* ------------------------------------------------------------------ Page: post a donation */

export function DonatePage() {
  const meta = useMeta();
  return <QueryView query={meta}>{(m) => <Donate meta={m} />}</QueryView>;
}

function Donate({ meta }: { meta: PublicMeta }) {
  const me = useAccount();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const requested = params.get('mode');
  const mode: Mode = requested === 'text' || requested === 'form' ? requested : 'voice';
  const [form, setForm] = useState<DonationForm>(() => emptyForm(me));
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [evidence, setEvidence] = useState<Evidence>({});
  const [result, setResult] = useState<VoiceParseResult | null>(null);
  const understand = useUnderstand();
  const create = useCreateDonation();
  const review = useRef<HTMLDivElement>(null);

  const read = async (transcript: string) => {
    const text = transcript.trim();
    if (text.length < 3) return;
    const parsed = await understand.mutateAsync(text).catch(() => null);
    if (!parsed) return;
    const filled = applyDraft(emptyForm(me), parsed, meta);
    setForm(filled.form);
    setEvidence(filled.evidence);
    setResult(parsed);
  };
  useEffect(() => {
    if (result) review.current?.scrollIntoView({ block: 'start' });
  }, [result]);

  const showForm = mode === 'form' || result !== null;
  return (
    <div className="max-w-3xl">
      <title>Donate</title>
      <PageHeader title="Donate" description="Tell us what you have. You check everything before it is posted." />
      <Segmented
        label="How would you like to enter it?"
        value={mode}
        onChange={(m) => setParams({ mode: m }, { replace: true })}
        options={[
          { value: 'voice', label: 'Speak' },
          { value: 'text', label: 'Type' },
          { value: 'form', label: 'Form' },
        ]}
        className="w-fit"
      />
      {mode !== 'form' && (
        <div className="mt-5">
          {mode === 'voice' ? (
            <VoiceInput busy={understand.isPending} heard={result?.transcript ?? ''} onDone={(t) => void read(t)} onType={() => setParams({ mode: 'text' }, { replace: true })} />
          ) : (
            <TextInput busy={understand.isPending} initial={result?.transcript ?? ''} onDone={(t) => void read(t)} />
          )}
          {understand.error && (
            <div className="mt-3">
              <Notice tone="problem" icon={CircleAlert} title={errorMessage(understand.error)}>
                Your words are still here. Try again, or use the form.
              </Notice>
            </div>
          )}
        </div>
      )}
      {showForm && (
        <div ref={review} className="mt-8 scroll-mt-20">
          {result && mode !== 'form' && (
            <div className="mb-5">
              <h2 className="font-display text-2xl text-brand-900">Check what we understood</h2>
              <p className="mt-1 text-ink-700">
                {result.missing.length ? `${plural(result.missing.length, 'detail')} still needed, marked in orange. ` : 'Everything needed was mentioned. '}
                Correct anything that is not right.
              </p>
            </div>
          )}
          <DonationFields
            meta={meta}
            form={form}
            setForm={setForm}
            photos={photos}
            setPhotos={setPhotos}
            evidence={evidence}
            highlightMissing={result !== null}
            submitLabel="Confirm and post donation"
            submitNote="Verified NGOs in the area can see it as soon as you confirm."
            busy={create.isPending}
            onSubmit={async (category) => {
              const built = buildDonation(form, photos, category, { source: mode === 'form' ? 'form' : mode, transcript: mode === 'form' ? undefined : result?.transcript });
              if (!built.input) return built.errors;
              try {
                const donation = await create.mutateAsync(built.input);
                void navigate(`/donor/donations/${donation.id}`, { state: { posted: true } });
                return null;
              } catch (e) {
                const errors = toFormErrors(errorFields(e));
                return Object.keys(errors).length ? errors : { form: errorMessage(e) };
              }
            }}
          />
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Speaking and typing */

function VoiceInput({ onDone, busy, heard, onType }: { onDone: (transcript: string) => void; busy: boolean; heard: string; onType: () => void }) {
  const [language, setLanguage] = useState<SpeechLanguage>('en-PK');
  const speech = useSpeech(language, onDone);
  const words = speech.listening || speech.transcript ? [speech.transcript, speech.interim].filter(Boolean).join(' ') : heard;
  if (!speech.supported) {
    return (
      <Notice tone="attention" icon={Mic} title="This browser cannot listen" action={<Button onClick={onType}>Type instead</Button>}>
        Voice input works in Chrome, Edge and Safari. Typing fills in the form in the same way.
      </Notice>
    );
  }
  return (
    <section aria-label="Voice input" className="rounded-xl bg-brand-900 p-5 text-white sm:p-7">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <button
          type="button"
          onClick={speech.listening ? speech.stop : speech.start}
          disabled={busy}
          aria-label={speech.listening ? 'Stop and fill in the form' : 'Start speaking'}
          className={cn('grid size-24 shrink-0 place-items-center rounded-full bg-accent-500 text-brand-950 transition-colors hover:bg-[#ee8a34] disabled:opacity-60 sm:size-28', speech.listening && 'animate-[listening_1.6s_ease-out_infinite]')}
        >
          {speech.listening ? <Square className="size-9 fill-current" aria-hidden /> : <Mic className="size-11" strokeWidth={2} aria-hidden />}
        </button>
        <div className="min-w-56 flex-1">
          <p className="font-display text-2xl" aria-live="polite">
            {busy ? 'Filling in the form' : speech.listening ? 'Listening. Tap to finish.' : heard ? 'Tap to say it again' : 'Tap and speak'}
          </p>
          {!speech.listening && !busy && (
            <p className="mt-1 text-white/85">Say what you have, how much, where to collect it, and until when.</p>
          )}
          <div role="group" aria-label="Language you will speak" className="mt-3 inline-flex gap-1 rounded-md bg-white/10 p-1">
            {SPEECH_LANGUAGES.map((l) => (
              <button key={l.value} type="button" aria-pressed={language === l.value} disabled={speech.listening} onClick={() => setLanguage(l.value)} className="min-h-9 min-w-20 rounded-sm px-3 text-sm font-semibold text-white/85 aria-pressed:bg-paper aria-pressed:text-brand-900 disabled:opacity-60">
                <bdi>{l.label}</bdi>
              </button>
            ))}
          </div>
        </div>
      </div>
      {words && (
        <blockquote dir="auto" className={cn('mt-5 flex gap-3 rounded-lg bg-white/10 p-4 text-lg', language === 'ur-PK' && 'font-urdu leading-[2.2]')}>
          <Quote className="mt-1 size-5 shrink-0 text-accent-500" aria-hidden />
          <span aria-live="polite">{words}</span>
        </blockquote>
      )}
      {!words && !speech.error && (
        <p className="mt-5 border-t border-white/20 pt-4 text-sm text-white/85">
          For example: “I have 15 boxes of rice and chicken, freshly prepared. Pickup from Gulshan-e-Iqbal before 7 PM.”
        </p>
      )}
      {speech.error && (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-md bg-paper px-4 py-3 text-ink-900">
          <CircleAlert className="size-5 text-danger-600" aria-hidden />
          <span className="min-w-48 flex-1 font-medium">{speech.error}</span>
          <Button size="sm" variant="secondary" onClick={onType}>
            Type instead
          </Button>
        </div>
      )}
      {words && !speech.listening && !busy && (
        <button type="button" onClick={() => onDone(words)} className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-white underline underline-offset-4">
          <RotateCcw className="size-4" aria-hidden /> Fill in the form from these words again
        </button>
      )}
    </section>
  );
}

function TextInput({ onDone, busy, initial }: { onDone: (text: string) => void; busy: boolean; initial: string }) {
  const [text, setText] = useState(initial);
  return (
    <form
      className="grid gap-3 rounded-lg border border-line bg-surface p-5"
      onSubmit={(e) => {
        e.preventDefault();
        onDone(text);
      }}
    >
      <Field label="What do you have?" hint="Write it as you would in a message, in English, Urdu or Roman Urdu.">
        <Textarea dir="auto" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="15 boxes of biryani, freshly prepared. Pickup from Gulshan before 7 PM." />
      </Field>
      <Button type="submit" loading={busy} disabled={text.trim().length < 3} className="justify-self-start">
        Fill in the form
      </Button>
    </form>
  );
}

/* ------------------------------------------------------------------ The form itself */

interface FieldsProps {
  meta: PublicMeta;
  form: DonationForm;
  setForm: (update: (f: DonationForm) => DonationForm) => void;
  photos: PhotoItem[];
  setPhotos: (update: (p: PhotoItem[]) => PhotoItem[]) => void;
  evidence: Evidence;
  highlightMissing: boolean;
  submitLabel: string;
  submitNote?: string;
  busy: boolean;
  onSubmit: (category: PublicMeta['categories'][number] | undefined) => Promise<FormErrors | null>;
}

/** A button that fills in a time, worked out at the moment it is pressed. */
interface QuickTime {
  label: string;
  at: () => Date;
}
const fromNow = (label: string, hours: number): QuickTime => ({ label, at: () => new Date(Date.now() + hours * 3_600_000) });
const todayAt = (hour: number, now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour);

const COOKED = [fromNow('Just now', 0), fromNow('1 hour ago', -1), fromNow('2 hours ago', -2)];
const SAFE_COOKED = [fromNow('In 2 hours', 2), fromNow('In 4 hours', 4)];
const SAFE_OTHER = [fromNow('Tomorrow', 24), fromNow('In 3 days', 72), fromNow('In a month', 24 * 30)];
const TONIGHT: QuickTime = { label: 'Tonight, 10 PM', at: () => todayAt(22) };

function QuickTimes({ options, onPick }: { options: QuickTime[]; onPick: (value: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o.label} type="button" onClick={() => onPick(toLocalInput(o.at().toISOString()))} className="min-h-9 rounded-md border border-line-strong bg-paper px-2.5 text-sm font-medium text-ink-700 hover:border-ink-400">
          {o.label}
        </button>
      ))}
    </div>
  );
}

function DonationFields({ meta, form, setForm, photos, setPhotos, evidence, highlightMissing, submitLabel, submitNote, busy, onSubmit }: FieldsProps) {
  const [errors, setErrors] = useState<FormErrors>({});
  const [attempted, setAttempted] = useState(false);
  const describe = useDescribe();
  const container = useRef<HTMLFormElement>(null);
  const category = meta.categories.find((c) => c.id === form.category);
  const food = category?.group !== 'essentials';
  const conditions = conditionsFor(category);

  const set = (patch: Partial<DonationForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const key of Object.keys(patch)) delete next[key as FormKey];
      delete next.form;
      return next;
    });
  };
  const required: FormKey[] = ['title', 'category', 'amount', 'condition', 'address', 'area', 'windowEnd', ...(category?.requiresPreparedAt ? (['preparedAt'] as const) : []), ...(category?.requiresExpiry ? (['safeUntil'] as const) : [])];
  const missing = required.filter((k) => !String(form[k] ?? '').trim());

  // Time problems are worth showing straight away: food safety depends on them.
  const at = (v: string) => (v ? new Date(v) : null);
  const timeProblems = category ? donationRuleErrors({ preparedAt: at(form.preparedAt), safeUntil: at(form.safeUntil), windowStart: at(form.windowStart), windowEnd: at(form.windowEnd) }, category) : [];
  const live = toFormErrors(
    Object.fromEntries(
      timeProblems
        .filter((e) => (e.path === 'safeUntil' && form.safeUntil) || (e.path === 'pickup.windowEnd' && form.windowEnd) || (e.path === 'preparedAt' && form.preparedAt))
        .map((e) => [e.path, e.message]),
    ),
  );
  const error = (key: FormKey) => errors[key] ?? live[key];

  /** Marks what is still needed, and shows the donor's own words under each value. */
  const aside = (key: FormKey): ReactNode => (highlightMissing || attempted) && missing.includes(key) ? <span className="rounded-sm bg-accent-100 px-1.5 text-xs font-bold text-accent-700">Needed</span> : evidence[key]?.check && String(form[key]).trim() ? <span className="rounded-sm bg-accent-100 px-1.5 text-xs font-bold text-accent-700">Check this</span> : null;
  const hint = (key: FormKey): ReactNode => {
    const e = evidence[key];
    if (!e?.said && !e?.note) return undefined;
    return (
      <>
        {e.said && (
          <>
            You said “<bdi>{e.said}</bdi>”.{' '}
          </>
        )}
        {e.note}
      </>
    );
  };

  const submit = async () => {
    setAttempted(true);
    const found = await onSubmit(category);
    setErrors(found ?? {});
    if (found) {
      requestAnimationFrame(() => {
        const target = container.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
        target?.scrollIntoView({ block: 'center' });
        if (target?.matches('input,select,textarea')) target.focus({ preventScroll: true });
      });
    }
  };

  const now = useNow(60_000);
  const evening = todayAt(22, new Date(now)).getTime() - now > 3_600_000;

  return (
    <form
      ref={container}
      noValidate
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Panel title="What are you giving?">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Item" className="sm:col-span-2" error={error('title')} hint={hint('title')} aside={aside('title')}>
            <Input value={form.title} maxLength={100} placeholder="Chicken biryani" onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <Field label="Category" error={error('category')} aside={aside('category')}>
            <Select
              value={form.category}
              onChange={(e) => {
                const next = meta.categories.find((c) => c.id === e.target.value);
                const keep = form.condition && conditionsFor(next).includes(form.condition);
                set({ category: e.target.value, ...(keep ? {} : { condition: '' }), ...(form.amount ? {} : { unit: next?.defaultUnit ?? form.unit }) });
              }}
            >
              <option value="">Choose a category</option>
              {meta.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            {category?.description && <p className="text-sm text-ink-500">{category.description}</p>}
          </Field>
          <div className="grid grid-cols-[1fr_1.1fr] items-end gap-2 self-start">
            <Field label="Quantity" error={error('amount')} hint={hint('amount')} aside={aside('amount')}>
              <Input type="number" inputMode="decimal" min={0} step="any" value={form.amount} onChange={(e) => set({ amount: e.target.value })} />
            </Field>
            <Field label={<span className="sr-only">Unit</span>} error={error('unit')}>
              <Select value={form.unit} onChange={(e) => set({ unit: e.target.value as Unit })}>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {UNIT_LABEL[u].many}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {form.unit !== 'boxes' && (
            <Field label="Number of boxes or packages" optional error={error('boxes')}>
              <Input type="number" inputMode="numeric" min={1} value={form.boxes} onChange={(e) => set({ boxes: e.target.value })} />
            </Field>
          )}
          {food && (
            <Field label="How many people can it feed?" optional error={error('servings')}>
              <Input type="number" inputMode="numeric" min={1} value={form.servings} onChange={(e) => set({ servings: e.target.value })} />
            </Field>
          )}
          <div className="sm:col-span-2">
            <ChoiceGroup legend={<span className="flex items-center gap-2">Condition {aside('condition')}</span>} value={form.condition || null} onChange={(condition) => set({ condition })} options={conditions.map((c) => ({ value: c, label: CONDITION_LABEL[c] }))} error={error('condition')} columns="grid-cols-2 sm:grid-cols-3" />
            {hint('condition') && <p className="mt-1.5 text-sm text-ink-500">{hint('condition')}</p>}
          </div>
        </div>
      </Panel>

      {food && (
        <Panel title="Food safety">
          <div className="grid items-start gap-5 sm:grid-cols-2">
            <Field label="Prepared at" {...(category && !category.requiresPreparedAt ? { optional: true } : {})} error={error('preparedAt')} hint={hint('preparedAt')} aside={aside('preparedAt')}>
              <Input type="datetime-local" value={form.preparedAt} onChange={(e) => set({ preparedAt: e.target.value })} />
              <QuickTimes onPick={(preparedAt) => set({ preparedAt })} options={COOKED} />
            </Field>
            <Field label="Safe to eat until" error={error('safeUntil')} hint={hint('safeUntil')} aside={aside('safeUntil')}>
              <Input type="datetime-local" value={form.safeUntil} onChange={(e) => set({ safeUntil: e.target.value })} />
              {category && <QuickTimes onPick={(safeUntil) => set({ safeUntil })} options={category.requiresPreparedAt ? SAFE_COOKED : SAFE_OTHER} />}
            </Field>
            <p className="text-sm text-ink-500 sm:col-span-2">
              Be careful with this one. Cooked food left at room temperature is safe for about two hours, one hour in hot weather.{' '}
              <Link to="/food-safety" target="_blank" className="font-semibold text-brand-800 underline underline-offset-4">
                Food safety rules
              </Link>
            </p>
          </div>
        </Panel>
      )}

      <Panel title="Pickup">
        <div className="grid gap-5">
          <PlaceField
            value={{ address: form.address, area: form.area, location: form.location }}
            areas={meta.serviceAreas}
            onChange={set}
            errors={{ address: error('address'), area: error('area') }}
            addressLabel="Pickup address"
            addressNote={hint('address') ?? 'Only the NGO that accepts, and its volunteer, can see it.'}
          />
          <div className="grid items-start gap-5 sm:grid-cols-2">
            <Field label="Ready from" error={error('windowStart')}>
              <Input type="datetime-local" value={form.windowStart} onChange={(e) => set({ windowStart: e.target.value })} />
            </Field>
            <Field label="Pick up before" error={error('windowEnd')} hint={hint('windowEnd')} aside={aside('windowEnd')}>
              <Input type="datetime-local" value={form.windowEnd} onChange={(e) => set({ windowEnd: e.target.value })} />
              <QuickTimes onPick={(windowEnd) => set({ windowEnd })} options={evening ? [...SAFE_COOKED, TONIGHT] : SAFE_COOKED} />
            </Field>
            <Field label="Phone for the pickup" error={error('contactPhone')}>
              <Input type="tel" value={form.contactPhone} onChange={(e) => set({ contactPhone: e.target.value })} />
            </Field>
            <Field label="Instructions" optional error={error('instructions')}>
              <Input value={form.instructions} maxLength={300} placeholder="Ring the bell at the side gate" onChange={(e) => set({ instructions: e.target.value })} />
            </Field>
          </div>
        </div>
      </Panel>

      <Panel title="Photos">
        <PhotoPicker value={photos} onChange={setPhotos} max={meta.limits.maxDonationPhotos} maxMb={meta.limits.maxUploadMb} />
        {errors.photos && (
          <div className="mt-2">
            <FieldError>{errors.photos}</FieldError>
          </div>
        )}
      </Panel>

      <Panel title="Description">
        <Field
          label="What should the NGO know?"
          optional
          hint="Ingredients people may be allergic to, how it is packed, how to reheat it."
          error={error('description')}
          aside={
            <Button
              variant="quiet"
              size="sm"
              icon={<Sparkles aria-hidden />}
              loading={describe.isPending}
              disabled={form.title.trim().length < 2}
              onClick={() =>
                describe.mutate(
                  {
                    title: form.title,
                    quantity: Number(form.amount) > 0 ? { amount: Number(form.amount), unit: form.unit } : null,
                    boxes: Number(form.boxes) > 0 ? Number(form.boxes) : null,
                    servings: Number(form.servings) > 0 ? Number(form.servings) : null,
                    condition: form.condition || null,
                    preparedAt: form.preparedAt ? new Date(form.preparedAt).toISOString() : null,
                    safeUntil: form.safeUntil ? new Date(form.safeUntil).toISOString() : null,
                    notes: form.description.trim() || undefined,
                  },
                  { onSuccess: (r) => set({ description: r.description }) },
                )
              }
            >
              Write it for me
            </Button>
          }
        >
          <Textarea rows={3} maxLength={600} value={form.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
      </Panel>

      <div className="grid gap-3 rounded-lg border border-line-strong bg-surface p-5">
        {errors.form && <FieldError>{errors.form}</FieldError>}
        {attempted && missing.length > 0 && <FieldError>{plural(missing.length, 'field')} still needed. They are marked above.</FieldError>}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button type="submit" size="lg" loading={busy}>
            {submitLabel}
          </Button>
          {submitNote && <p className="min-w-52 flex-1 text-sm text-ink-500">{submitNote}</p>}
        </div>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ Page: edit before an NGO accepts */

export function EditDonationPage() {
  const { id = '' } = useParams();
  const donation = useDonation(id);
  const meta = useMeta();
  return (
    <div className="max-w-3xl">
      <title>Edit donation</title>
      <QueryView query={donation}>{(d) => <QueryView query={meta}>{(m) => <Edit donation={d} meta={m} />}</QueryView>}</QueryView>
    </div>
  );
}
function Edit({ donation, meta }: { donation: DonationDetailDTO; meta: PublicMeta }) {
  const navigate = useNavigate();
  const save = useUpdateDonation(donation.id);
  const [form, setForm] = useState(() => formFromDonation(donation));
  const [photos, setPhotos] = useState(() => photosFromDonation(donation));
  const back = `/donor/donations/${donation.id}`;
  if (donation.status !== 'submitted') {
    return (
      <Notice tone="attention" title="This donation can no longer be edited" action={<Button asChild variant="secondary"><Link to={back}>Back to the donation</Link></Button>}>
        An NGO has accepted it. Call them if something has changed.
      </Notice>
    );
  }
  return (
    <>
      <PageHeader title="Edit donation" description={`${donation.code}. You can change it until an NGO accepts.`} />
      <DonationFields
        meta={meta}
        form={form}
        setForm={setForm}
        photos={photos}
        setPhotos={setPhotos}
        evidence={{}}
        highlightMissing={false}
        submitLabel="Save changes"
        busy={save.isPending}
        onSubmit={async (category) => {
          const built = buildDonation(form, photos, category, { source: donation.source });
          if (!built.input) return built.errors;
          const { source: _source, transcript: _transcript, confirmed: _confirmed, ...changes } = built.input;
          try {
            await save.mutateAsync({ ...changes, description: changes.description ?? undefined });
            void navigate(back);
            return null;
          } catch (e) {
            const errors = toFormErrors(errorFields(e));
            return Object.keys(errors).length ? errors : { form: errorMessage(e) };
          }
        }}
      />
    </>
  );
}
