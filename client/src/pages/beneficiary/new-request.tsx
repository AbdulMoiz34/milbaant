import { ShieldCheck } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { REQUEST_URGENCIES, REQUEST_URGENCY_LABEL, UNITS, UNIT_LABEL, requestInputSchema, type LatLng, type PublicMeta, type RequestUrgency, type Unit } from '@milbaant/shared';
import { CategoryIcon } from '@/components/domain/category-icon';
import { PlaceField } from '@/components/domain/place-field';
import { Button } from '@/components/ui/button';
import { PageHeader, QueryView } from '@/components/ui/display';
import { ChoiceGroup, Field, FieldError, Input, Select, Textarea } from '@/components/ui/form';
import { useMeta } from '@/features/meta';
import { useCreateRequest } from '@/features/requests';
import { useAccount } from '@/features/session';
import { errorFields, errorMessage } from '@/lib/api';

export function NewRequestPage() {
  const meta = useMeta();
  return (
    <div className="max-w-2xl">
      <title>Ask for help</title>
      <PageHeader title="Ask for help" description="Tell us what your household needs. An NGO in your area looks at every request." />
      <QueryView query={meta}>{(m) => <RequestForm meta={m} />}</QueryView>
    </div>
  );
}

interface FormState {
  category: string | null;
  items: string;
  amount: string;
  unit: Unit;
  people: string;
  urgency: RequestUrgency | null;
  address: string;
  area: string;
  location: LatLng | null;
  notes: string;
}

function RequestForm({ meta }: { meta: PublicMeta }) {
  const me = useAccount();
  const navigate = useNavigate();
  const create = useCreateRequest();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState<FormState>({
    category: null,
    items: '',
    amount: '',
    unit: 'meals',
    people: String(me.beneficiary?.householdSize ?? ''),
    urgency: null,
    address: me.beneficiary?.address ?? '',
    area: me.beneficiary?.area?.id ?? '',
    location: me.beneficiary?.location ?? null,
    notes: '',
  });
  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));
  const focusFirst = () => requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.scrollIntoView({ block: 'center' }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = requestInputSchema.safeParse({
      category: form.category ?? '',
      items: form.items,
      quantity: { amount: Number(form.amount), unit: form.unit },
      people: Number(form.people),
      urgency: form.urgency ?? undefined,
      address: form.address,
      area: form.area,
      location: form.location,
      ...(form.notes.trim() ? { notes: form.notes } : {}),
    });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
      if (!form.category) found.category = 'Choose what you need';
      if (!form.urgency) found.urgency = 'Choose when you need it';
      if (!form.area) found.area = 'Choose your area';
      if (!(Number(form.amount) > 0)) found.quantity = 'Enter how much you need';
      if (!(Number(form.people) > 0)) found.people = 'Enter how many people this is for';
      setErrors(found);
      focusFirst();
      return;
    }
    setErrors({});
    create.mutate(parsed.data, {
      onSuccess: (r) => void navigate(`/beneficiary/requests/${r.id}`, { replace: true }),
      onError: (error) => {
        const fields = errorFields(error);
        setErrors(Object.keys(fields).length ? Object.fromEntries(Object.entries(fields).map(([k, v]) => [k.split('.')[0]!, v])) : { form: errorMessage(error) });
        focusFirst();
      },
    });
  };

  return (
    <form ref={formRef} noValidate onSubmit={submit} className="grid gap-8 pb-8">
      <Part title="What do you need?" urdu="آپ کو کیا چاہیے؟">
        <ChoiceGroup
          legend="Category"
          hideLegend
          columns="grid-cols-2 sm:grid-cols-3"
          value={form.category}
          onChange={(category) => set({ category, unit: meta.categories.find((c) => c.id === category)?.defaultUnit ?? form.unit })}
          options={meta.categories.map((c) => ({ value: c.id, label: c.name, icon: <CategoryIcon name={c.icon} /> }))}
          error={errors.category}
        />
        <Field label="In your own words" error={errors.items}>
          <Input value={form.items} maxLength={200} onChange={(e) => set({ items: e.target.value })} placeholder="Dinner for my family" />
        </Field>
      </Part>
      <Part title="How much, and when?" urdu="کتنا اور کب؟">
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_1fr]">
          <Field label="Quantity" error={errors.quantity}>
            <Input type="number" inputMode="decimal" min={0} value={form.amount} onChange={(e) => set({ amount: e.target.value })} placeholder="5" />
          </Field>
          <Field label="Counted in">
            <Select value={form.unit} onChange={(e) => set({ unit: e.target.value as Unit })}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {UNIT_LABEL[u].many}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="For how many people?" error={errors.people}>
            <Input type="number" inputMode="numeric" min={1} value={form.people} onChange={(e) => set({ people: e.target.value })} />
          </Field>
        </div>
        <ChoiceGroup legend="When do you need it?" columns="sm:grid-cols-3" value={form.urgency} onChange={(urgency) => set({ urgency })} options={REQUEST_URGENCIES.map((u) => ({ value: u, label: REQUEST_URGENCY_LABEL[u] }))} error={errors.urgency} />
      </Part>
      <Part title="Where should it be delivered?" urdu="کہاں پہنچانا ہے؟">
        <PlaceField value={{ address: form.address, area: form.area, location: form.location }} areas={meta.serviceAreas} onChange={set} errors={{ address: errors.address, area: errors.area }} addressLabel="Address" />
        <Field label="Anything the NGO should know?" optional hint="For example an allergy, or when you are at home" error={errors.notes}>
          <Textarea maxLength={400} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </Part>
      <p className="flex items-start gap-2.5 rounded-lg bg-brand-50 p-4 text-ink-700">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
        <span>Your name, phone and address are shown only to the NGO that takes your request and the volunteer who delivers. The donor never sees them.</span>
      </p>
      {errors.form && <FieldError>{errors.form}</FieldError>}
      <Button type="submit" size="lg" loading={create.isPending} className="sm:justify-self-start">
        Send request
      </Button>
    </form>
  );
}

function Part({ title, urdu, children }: { title: string; urdu: string; children: ReactNode }) {
  return (
    <section className="grid gap-4">
      <h2 className="flex flex-wrap items-baseline gap-x-4 text-xl font-bold">
        {title}
        <span lang="ur" className="urdu text-lg font-normal text-ink-700">
          {urdu}
        </span>
      </h2>
      {children}
    </section>
  );
}
