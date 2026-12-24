import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { DONOR_TYPES, DONOR_TYPE_LABEL, ROLE_LABEL, VEHICLES, VEHICLE_LABEL, type DonorType, type MeDTO, type PublicMeta, type Vehicle } from '@milbaant/shared';
import { PlaceField, type PlaceValue } from '@/components/domain/place-field';
import { Button } from '@/components/ui/button';
import { DemoTag, PageHeader, Panel, QueryView } from '@/components/ui/display';
import { CheckList, Field, FieldError, Input, Select, Textarea } from '@/components/ui/form';
import { useMeta } from '@/features/meta';
import { useAccount, useChangePassword, useSaveAccount, useSaveProfile } from '@/features/session';
import { errorFields, errorMessage } from '@/lib/api';

export function AccountPage() {
  const me = useAccount();
  const meta = useMeta();
  return (
    <div className="max-w-3xl">
      <title>Your account</title>
      <PageHeader title="Your account" description={<span className="flex flex-wrap items-center gap-2">{ROLE_LABEL[me.role]}, {me.email} {me.isDemo && <DemoTag />}</span>} />
      <div className="grid gap-6">
        <Details me={me} />
        {me.role === 'ngo' && (
          <Panel title="Organisation">
            <p className="text-ink-700">The address, service areas and documents of {me.ngo?.name} are on a page of their own.</p>
            <Button asChild variant="secondary" className="mt-4">
              <Link to="/ngo/organisation">Open organisation</Link>
            </Button>
          </Panel>
        )}
        {(me.donor || me.beneficiary || me.volunteer) && (
          <QueryView query={meta}>
            {(m) => (me.donor ? <DonorProfile me={me} meta={m} /> : me.beneficiary ? <HouseholdProfile me={me} meta={m} /> : <VolunteerProfile me={me} meta={m} />)}
          </QueryView>
        )}
        <Password />
      </div>
    </div>
  );
}

/** A panel with a form, its general error and one save button. */
function FormPanel({ title, description, error, pending, action, onSubmit, children }: { title: string; description?: ReactNode; error: unknown; pending: boolean; action: string; onSubmit: () => void; children: ReactNode }) {
  const general = error && Object.keys(errorFields(error)).length === 0 ? errorMessage(error) : null;
  return (
    <Panel title={title} description={description}>
      <form
        noValidate
        className="grid gap-5"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {children}
        {general && <FieldError>{general}</FieldError>}
        <Button type="submit" loading={pending} className="justify-self-start">
          {action}
        </Button>
      </form>
    </Panel>
  );
}

function Details({ me }: { me: MeDTO }) {
  const save = useSaveAccount();
  const [name, setName] = useState(me.name);
  const [phone, setPhone] = useState(me.phone);
  const fields = errorFields(save.error);
  return (
    <FormPanel title="Contact details" error={save.error} pending={save.isPending} action="Save details" onSubmit={() => save.mutate({ name, phone })}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name" error={fields.name}>
          <Input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Phone" error={fields.phone}>
          <Input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      </div>
    </FormPanel>
  );
}

const place = (p: { address: string | null; area: { id: string } | null; location: PlaceValue['location'] }): PlaceValue => ({ address: p.address ?? '', area: p.area?.id ?? '', location: p.location });

function DonorProfile({ me, meta }: { me: MeDTO; meta: PublicMeta }) {
  const donor = me.donor!;
  const save = useSaveProfile();
  const [type, setType] = useState<DonorType>(donor.donorType);
  const [organization, setOrganization] = useState(donor.organizationName ?? '');
  const [where, setWhere] = useState(place(donor));
  const fields = errorFields(save.error);
  return (
    <FormPanel
      title="Donor profile"
      description="Filled in for you each time you donate. You can still change it for every donation."
      error={save.error}
      pending={save.isPending}
      action="Save profile"
      onSubmit={() => save.mutate({ donorType: type, organizationName: organization, address: where.address, area: where.area || null, location: where.location })}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="You donate as">
          <Select value={type} onChange={(e) => setType(e.target.value as DonorType)}>
            {DONOR_TYPES.map((t) => (
              <option key={t} value={t}>
                {DONOR_TYPE_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        {type !== 'individual' && (
          <Field label="Business name" optional error={fields.organizationName}>
            <Input autoComplete="organization" value={organization} onChange={(e) => setOrganization(e.target.value)} />
          </Field>
        )}
      </div>
      <PlaceField value={where} areas={meta.serviceAreas} onChange={(p) => setWhere((w) => ({ ...w, ...p }))} errors={{ address: fields.address, area: fields.area }} addressLabel="Usual pickup address" />
    </FormPanel>
  );
}

function HouseholdProfile({ me, meta }: { me: MeDTO; meta: PublicMeta }) {
  const home = me.beneficiary!;
  const save = useSaveProfile();
  const [size, setSize] = useState(String(home.householdSize));
  const [where, setWhere] = useState(place(home));
  const fields = errorFields(save.error);
  return (
    <FormPanel
      title="Your household"
      description="Only the NGO that helps you and the volunteer who delivers can see your address."
      error={save.error}
      pending={save.isPending}
      action="Save household"
      onSubmit={() => save.mutate({ householdSize: Number(size), address: where.address, ...(where.area ? { area: where.area } : {}), location: where.location })}
    >
      <Field label="How many people live with you, including you?" error={fields.householdSize} className="sm:max-w-xs">
        <Input type="number" inputMode="numeric" min={1} max={100} value={size} onChange={(e) => setSize(e.target.value)} />
      </Field>
      <PlaceField value={where} areas={meta.serviceAreas} onChange={(p) => setWhere((w) => ({ ...w, ...p }))} errors={{ address: fields.address, area: fields.area }} addressLabel="Address" />
    </FormPanel>
  );
}

function VolunteerProfile({ me, meta }: { me: MeDTO; meta: PublicMeta }) {
  const volunteer = me.volunteer!;
  const save = useSaveProfile();
  const [vehicle, setVehicle] = useState<Vehicle>(volunteer.vehicle);
  const [about, setAbout] = useState(volunteer.about ?? '');
  const [areas, setAreas] = useState(volunteer.serviceAreas.map((a) => a.id));
  const fields = errorFields(save.error);
  return (
    <FormPanel title="Volunteer profile" error={save.error} pending={save.isPending} action="Save profile" onSubmit={() => save.mutate({ vehicle, about, serviceAreas: areas })}>
      <Field label="How do you travel?" className="sm:max-w-xs">
        <Select value={vehicle} onChange={(e) => setVehicle(e.target.value as Vehicle)}>
          {VEHICLES.map((v) => (
            <option key={v} value={v}>
              {VEHICLE_LABEL[v]}
            </option>
          ))}
        </Select>
      </Field>
      <CheckList legend="Areas where you can deliver" options={meta.serviceAreas} value={areas} onChange={setAreas} error={fields.serviceAreas} />
      <Field label="About you" optional hint="NGOs read this when they choose a volunteer" error={fields.about}>
        <Textarea maxLength={400} value={about} onChange={(e) => setAbout(e.target.value)} />
      </Field>
    </FormPanel>
  );
}

function Password() {
  const change = useChangePassword();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const fields = errorFields(change.error);
  return (
    <FormPanel
      title="Password"
      description="Changing it signs you out on your other devices."
      error={change.error}
      pending={change.isPending}
      action="Change password"
      onSubmit={() =>
        change.mutate(
          { currentPassword: current, newPassword: next },
          {
            onSuccess: () => {
              setCurrent('');
              setNext('');
              toast.success('Password changed');
            },
          },
        )
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Current password" error={fields.currentPassword}>
          <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password" hint="At least 8 characters, with a letter and a number" error={fields.newPassword}>
          <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
      </div>
    </FormPanel>
  );
}
