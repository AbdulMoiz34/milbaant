import { UserMinus } from 'lucide-react';
import { useState } from 'react';
import { DOCUMENT_TYPE_LABEL, VERIFICATION_STATUS, type InviteDTO, type NgoDTO, type PublicMeta } from '@milbaant/shared';
import { CopyLink } from '@/components/domain/copy-link';
import { MyDocuments } from '@/components/domain/documents';
import { PlaceField } from '@/components/domain/place-field';
import { Button, IconButton } from '@/components/ui/button';
import { Avatar, Notice, PageHeader, Panel, QueryView, StatusChip } from '@/components/ui/display';
import { CheckList, Field, FieldError, Input, Textarea } from '@/components/ui/form';
import { ConfirmButton } from '@/components/ui/overlay';
import { useMeta } from '@/features/meta';
import { useCancelInvite, useInvite, useRemoveMember, useTeam } from '@/features/organisations';
import { useAccount, useSaveProfile } from '@/features/session';
import { errorFields, errorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';

/* ------------------------------------------------------------------ Team */

export function NgoTeamPage() {
  const me = useAccount();
  const owner = me.ngoRole === 'owner';
  const team = useTeam();
  const remove = useRemoveMember();
  const cancel = useCancelInvite();
  return (
    <>
      <title>Team</title>
      <PageHeader title="Team" description="Everyone here can accept donations, review requests and assign volunteers." />
      <QueryView query={team}>
        {(t) => (
          <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
            <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
              {t.members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 p-4">
                  <Avatar name={m.name} className="size-11" />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">
                      {m.name} {m.id === me.id && <span className="font-normal text-ink-500">(you)</span>}
                    </p>
                    <p className="text-sm break-words text-ink-700">
                      {m.title ?? (m.role === 'owner' ? 'Owner' : 'Coordinator')}, {m.email}
                    </p>
                    <p className="text-xs text-ink-500">Since {formatDate(m.joinedAt)}</p>
                  </div>
                  {owner && m.role !== 'owner' && (
                    <ConfirmButton
                      trigger={
                        <IconButton label={`Remove ${m.name}`}>
                          <UserMinus aria-hidden />
                        </IconButton>
                      }
                      title={`Remove ${m.name}?`}
                      description="They are signed out at once and can no longer open your organisation."
                      action="Remove"
                      variant="danger"
                      onConfirm={() => remove.mutateAsync(m.id)}
                    />
                  )}
                </li>
              ))}
              {t.invites.map((i: InviteDTO) => (
                <li key={i.id} className="flex items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold break-words">{i.email}</p>
                    <p className="text-sm text-ink-500">Invited, link works until {formatDate(i.expiresAt)}</p>
                  </div>
                  {owner && (
                    <Button variant="quiet" size="sm" onClick={() => cancel.mutate(i.id)}>
                      Cancel invitation
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            {owner ? <InviteForm /> : <Notice>Only the owner can invite or remove people.</Notice>}
          </div>
        )}
      </QueryView>
    </>
  );
}

function InviteForm() {
  const invite = useInvite();
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('');
  const fields = errorFields(invite.error);
  return (
    <Panel title="Invite a colleague">
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          invite.mutate({ email, ...(title.trim() ? { title: title.trim() } : {}) }, { onSuccess: () => { setEmail(''); setTitle(''); } });
        }}
      >
        <Field label="Their email" error={fields.email}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Job" optional error={fields.title}>
          <Input value={title} maxLength={60} placeholder="Driver coordinator" onChange={(e) => setTitle(e.target.value)} />
        </Field>
        {invite.error && Object.keys(fields).length === 0 && <FieldError>{errorMessage(invite.error)}</FieldError>}
        <Button type="submit" loading={invite.isPending} disabled={!email.trim()}>
          Create invitation link
        </Button>
        {invite.data && (
          <div className="grid gap-2" role="status">
            <p className="text-sm">Send this link to your colleague. It works once, for seven days.</p>
            <CopyLink url={invite.data.url} />
          </div>
        )}
      </form>
    </Panel>
  );
}

/* ------------------------------------------------------------------ Organisation profile */

export function NgoOrganisationPage() {
  const me = useAccount();
  const meta = useMeta();
  const ngo = me.ngo!;
  return (
    <>
      <title>Organisation</title>
      <PageHeader title="Organisation" actions={<StatusChip meta={VERIFICATION_STATUS[ngo.verificationStatus]} className="text-sm" />} />
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <QueryView query={meta}>{(m) => <ProfileForm ngo={ngo} meta={m} owner={me.ngoRole === 'owner'} />}</QueryView>
        <Panel title="Verification documents" description={`An admin needs at least your ${DOCUMENT_TYPE_LABEL.registration_certificate.toLowerCase()}.`}>
          <MyDocuments types={['registration_certificate', 'tax_exemption', 'representative_id', 'other']} />
        </Panel>
      </div>
    </>
  );
}

function ProfileForm({ ngo, meta, owner }: { ngo: NgoDTO; meta: PublicMeta; owner: boolean }) {
  const save = useSaveProfile();
  const [form, setForm] = useState({
    organizationName: ngo.name,
    registrationNumber: ngo.registrationNumber,
    description: ngo.description ?? '',
    phone: ngo.phone,
    address: ngo.address,
    location: ngo.location,
    serviceAreas: ngo.serviceAreas.map((a) => a.id),
    categories: ngo.categories.map((c) => c.id),
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const fields = errorFields(save.error);
  const identityChanged = form.organizationName !== ngo.name || form.registrationNumber !== ngo.registrationNumber;
  return (
    <Panel title="Profile">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(form);
        }}
      >
        <fieldset disabled={!owner} className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Name" error={fields.organizationName}>
              <Input value={form.organizationName} onChange={(e) => set({ organizationName: e.target.value })} />
            </Field>
            <Field label="Registration number" error={fields.registrationNumber}>
              <Input value={form.registrationNumber} onChange={(e) => set({ registrationNumber: e.target.value })} />
            </Field>
          </div>
          {identityChanged && ngo.verificationStatus === 'verified' && <Notice tone="attention">Changing the name or registration number sends your organisation back to an admin. You cannot accept donations until it is checked.</Notice>}
          <Field label="What you do" optional error={fields.description}>
            <Textarea maxLength={600} value={form.description} onChange={(e) => set({ description: e.target.value })} />
          </Field>
          <Field label="Phone" error={fields.phone}>
            <Input type="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
          </Field>
          <OfficePlace form={form} set={set} meta={meta} error={fields.address} />
          <CheckList legend="Areas you serve" hint="You see donations and requests from these areas." options={meta.serviceAreas} value={form.serviceAreas} onChange={(serviceAreas) => set({ serviceAreas })} error={fields.serviceAreas} />
          <CheckList legend="Categories you accept" hint="Choose none to accept everything." options={meta.categories} value={form.categories} onChange={(categories) => set({ categories })} error={fields.categories} />
          {save.error && Object.keys(fields).length === 0 && <FieldError>{errorMessage(save.error)}</FieldError>}
          {owner ? (
            <Button type="submit" loading={save.isPending} className="justify-self-start">
              Save profile
            </Button>
          ) : (
            <p className="text-sm text-ink-500">Only the owner can edit the profile.</p>
          )}
        </fieldset>
      </form>
    </Panel>
  );
}

/** The office address with a pin. The area is only used to centre the map here. */
function OfficePlace({ form, set, meta, error }: { form: { address: string; location: NgoDTO['location']; serviceAreas: string[] }; set: (p: { address?: string; location?: NgoDTO['location'] }) => void; meta: PublicMeta; error: string | undefined }) {
  const [area, setArea] = useState(form.serviceAreas[0] ?? '');
  return (
    <PlaceField
      value={{ address: form.address, area, location: form.location }}
      areas={meta.serviceAreas}
      errors={{ address: error }}
      addressLabel="Office address"
      addressNote="A pin here makes distances accurate."
      areaNote="Only used to find the address on the map"
      onChange={({ area: a, ...rest }) => {
        if (a !== undefined) setArea(a);
        set(rest);
      }}
    />
  );
}
