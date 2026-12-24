import { zodResolver } from '@hookform/resolvers/zod';
import { Bike, Building2, House, Package } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { DONOR_TYPES, DONOR_TYPE_LABEL, SELF_REGISTER_ROLES, VEHICLES, VEHICLE_LABEL, registerSchema, type PublicMeta, type RegisterInput, type SelfRegisterRole } from '@milbaant/shared';
import { Button } from '@/components/ui/button';
import { Notice, QueryView } from '@/components/ui/display';
import { CheckList, ChoiceGroup, Field, FieldError, Input, Select, Textarea } from '@/components/ui/form';
import { useMeta } from '@/features/meta';
import { useRegister } from '@/features/session';
import { applyServerErrors } from '@/lib/form';
import { AuthFrame } from './auth-frame';

const ROLE_OPTIONS = [
  { value: 'donor' as const, label: 'I want to donate', hint: 'Home, restaurant, hall or shop', icon: <Package aria-hidden /> },
  { value: 'beneficiary' as const, label: 'I need help', hint: 'Food or essentials for my household', icon: <House aria-hidden /> },
  { value: 'volunteer' as const, label: 'I want to deliver', hint: 'Volunteer some of my time', icon: <Bike aria-hidden /> },
  { value: 'ngo' as const, label: 'I represent an NGO', hint: 'Collect and give out donations', icon: <Building2 aria-hidden /> },
];

export function RegisterPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('role') as SelfRegisterRole | null;
  const role = requested && SELF_REGISTER_ROLES.includes(requested) ? requested : null;
  const meta = useMeta();
  return (
    <AuthFrame
      wide
      title="Create an account"
      lead={
        <>
          Already have one?{' '}
          <Link to="/login" className="font-semibold text-brand-800 underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <QueryView query={meta}>
        {(data) =>
          data.allowRegistration ? (
            <>
              <ChoiceGroup legend="What would you like to do?" value={role} options={ROLE_OPTIONS} onChange={(r) => setParams({ role: r }, { replace: true })} />
              {role && <RegisterForm key={role} role={role} meta={data} />}
            </>
          ) : (
            <Notice tone="attention" title="New accounts are closed at the moment">
              Please come back later, or contact the platform team.
            </Notice>
          )
        }
      </QueryView>
    </AuthFrame>
  );
}

/** One flat set of fields. The shared schema decides which of them each role needs. */
interface Values {
  role: SelfRegisterRole;
  name: string;
  email: string;
  phone: string;
  password: string;
  donorType: (typeof DONOR_TYPES)[number];
  organizationName: string;
  registrationNumber: string;
  description: string;
  address: string;
  serviceAreas: string[];
  vehicle: (typeof VEHICLES)[number] | '';
  ngo: string;
  householdSize: number | null;
  area: string;
}
const FIELDS = ['name', 'email', 'phone', 'password', 'donorType', 'organizationName', 'registrationNumber', 'description', 'address', 'serviceAreas', 'vehicle', 'ngo', 'householdSize', 'area'];

const NOTES: Partial<Record<SelfRegisterRole, string>> = {
  ngo: 'An admin checks your papers before you can accept donations. You can upload them right after this step.',
  volunteer: 'Your NGO or an admin verifies you before your first delivery.',
  beneficiary: 'Your address is shown only to the NGO that helps you, and to the volunteer during a delivery.',
};
const SUBMIT: Record<SelfRegisterRole, string> = { donor: 'Create donor account', ngo: 'Register NGO', volunteer: 'Sign up as a volunteer', beneficiary: 'Create account' };

function RegisterForm({ role, meta }: { role: SelfRegisterRole; meta: PublicMeta }) {
  const create = useRegister();
  const [message, setMessage] = useState<string | null>(null);
  const { register, control, handleSubmit, setError, formState } = useForm<Values, unknown, RegisterInput>({
    resolver: zodResolver(registerSchema) as never,
    defaultValues: { role, name: '', email: '', phone: '', password: '', donorType: 'individual', organizationName: '', registrationNumber: '', description: '', address: '', serviceAreas: [], vehicle: '', ngo: undefined as unknown as string, householdSize: null, area: role === 'donor' ? (undefined as unknown as string) : '' },
  });
  const errors = formState.errors as Partial<Record<keyof Values, { message?: string }>>;
  const business = useWatch({ control, name: 'donorType' }) !== 'individual';
  const areaOptions = meta.serviceAreas.map((a) => (
    <option key={a.id} value={a.id}>
      {a.name}
    </option>
  ));
  return (
    <form
      noValidate
      className="mt-8 grid gap-5 sm:grid-cols-2"
      onSubmit={(e) => {
        setMessage(null);
        void handleSubmit((values) => create.mutateAsync(values).then(() => undefined, (err: unknown) => setMessage(applyServerErrors(err, setError, FIELDS))))(e);
      }}
    >
      {NOTES[role] && (
        <div className="sm:col-span-2">
          <Notice>{NOTES[role]}</Notice>
        </div>
      )}
      {role === 'ngo' && (
        <>
          <Field label="Organisation name" error={errors.organizationName?.message}>
            <Input autoComplete="organization" {...register('organizationName')} />
          </Field>
          <Field label="Registration number" error={errors.registrationNumber?.message}>
            <Input {...register('registrationNumber')} />
          </Field>
        </>
      )}
      <Field label={role === 'ngo' ? 'Your full name' : 'Full name'} error={errors.name?.message}>
        <Input autoComplete="name" {...register('name')} />
      </Field>
      <Field label="Phone" error={errors.phone?.message}>
        <Input type="tel" autoComplete="tel" placeholder="0300 1234567" {...register('phone')} />
      </Field>
      <Field label="Email" error={errors.email?.message}>
        <Input type="email" autoComplete="email" {...register('email')} />
      </Field>
      <Field label="Password" hint="8 or more characters, with a letter and a number" error={errors.password?.message}>
        <Input type="password" autoComplete="new-password" {...register('password')} />
      </Field>

      {role === 'donor' && (
        <>
          <Field label="You donate as" error={errors.donorType?.message}>
            <Select {...register('donorType')}>
              {DONOR_TYPES.map((t) => (
                <option key={t} value={t}>
                  {DONOR_TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          </Field>
          {business && (
            <Field label="Business name" optional error={errors.organizationName?.message}>
              <Input autoComplete="organization" {...register('organizationName')} />
            </Field>
          )}
        </>
      )}
      {role === 'beneficiary' && (
        <>
          <Field label="People in your household" error={errors.householdSize?.message}>
            <Input type="number" inputMode="numeric" min={1} max={100} {...register('householdSize', { setValueAs: (v: string) => (v === '' || v === null ? undefined : Number(v)) })} />
          </Field>
          <Field label="Area" error={errors.area?.message}>
            <Select {...register('area')}>
              <option value="">Choose your area</option>
              {areaOptions}
            </Select>
          </Field>
        </>
      )}
      {role === 'volunteer' && (
        <>
          <Field label="How will you travel?" error={errors.vehicle?.message}>
            <Select {...register('vehicle')}>
              <option value="">Choose one</option>
              {VEHICLES.map((v) => (
                <option key={v} value={v}>
                  {VEHICLE_LABEL[v]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="NGO you want to work with" optional hint="Leave empty to help any NGO in your areas" error={errors.ngo?.message}>
            <Select {...register('ngo', { setValueAs: (v: string) => v || undefined })}>
              <option value="">Any verified NGO</option>
              {meta.ngos.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </Select>
          </Field>
        </>
      )}
      {(role === 'ngo' || role === 'beneficiary') && (
        <Field className="sm:col-span-2" label={role === 'ngo' ? 'Office address' : 'Home address'} error={errors.address?.message}>
          <Input autoComplete="street-address" placeholder="House, street, block" {...register('address')} />
        </Field>
      )}
      {(role === 'ngo' || role === 'volunteer') && (
        <div className="sm:col-span-2">
          <Controller
            control={control}
            name="serviceAreas"
            render={({ field }) => (
              <CheckList legend={role === 'ngo' ? 'Areas you serve' : 'Areas you can cover'} options={meta.serviceAreas} value={field.value} onChange={field.onChange} error={errors.serviceAreas?.message} />
            )}
          />
        </div>
      )}
      {role === 'ngo' && (
        <Field className="sm:col-span-2" label="What does your organisation do?" optional error={errors.description?.message}>
          <Textarea maxLength={600} {...register('description')} />
        </Field>
      )}
      <div className="grid gap-3 sm:col-span-2">
        {message && <FieldError>{message}</FieldError>}
        <Button type="submit" size="lg" loading={create.isPending} className="justify-self-start">
          {SUBMIT[role]}
        </Button>
        <p className="text-sm text-ink-500">
          Read how we handle your details on the{' '}
          <Link to="/privacy" className="font-semibold text-brand-800 underline underline-offset-4">
            privacy page
          </Link>
          .
        </p>
      </div>
    </form>
  );
}
