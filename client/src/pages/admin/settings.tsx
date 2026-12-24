import { CircleCheckBig, CircleDashed } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { PlatformSettings, SystemStatus } from '@milbaant/shared';
import { Button } from '@/components/ui/button';
import { PageHeader, PageSkeleton, Panel, QueryView } from '@/components/ui/display';
import { Field, FieldError, Input, SwitchRow } from '@/components/ui/form';
import { useSaveSettings, useSettings, useSystem } from '@/features/admin';
import { errorFields, errorMessage } from '@/lib/api';

export function SettingsPage() {
  const settings = useSettings();
  const system = useSystem();
  return (
    <>
      <title>Settings</title>
      <PageHeader title="Settings" />
      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <QueryView query={settings} skeleton={<PageSkeleton />}>
          {(s) => <SettingsForm key={JSON.stringify(s)} initial={s} />}
        </QueryView>
        <QueryView query={system}>{(s) => <Services status={s} />}</QueryView>
      </div>
    </>
  );
}

type NumberKey = 'maxActiveTasksPerVolunteer' | 'maxDonationPhotos' | 'pickupReminderMinutes' | 'trackingRetentionDays';
const NUMBERS: { key: NumberKey; label: string; hint: string; min: number; max: number }[] = [
  { key: 'maxActiveTasksPerVolunteer', label: 'Deliveries one volunteer can have at once', hint: 'Between 1 and 10', min: 1, max: 10 },
  { key: 'maxDonationPhotos', label: 'Photos per donation', hint: 'Between 1 and 10', min: 1, max: 10 },
  { key: 'pickupReminderMinutes', label: 'Remind volunteers before the pickup time ends (minutes)', hint: 'Between 10 and 240', min: 10, max: 240 },
  { key: 'trackingRetentionDays', label: 'Keep location history for (days)', hint: 'Positions are deleted after this. Between 1 and 365', min: 1, max: 365 },
];

function SettingsForm({ initial }: { initial: PlatformSettings }) {
  const save = useSaveSettings();
  const [form, setForm] = useState(initial);
  const set = (patch: Partial<PlatformSettings>) => setForm((f) => ({ ...f, ...patch }));
  const fields = errorFields(save.error);
  const changed = JSON.stringify(form) !== JSON.stringify(initial);
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(form);
      }}
    >
      <Panel title="Rules">
        <div className="grid gap-5">
          <SwitchRow label="New people can create accounts" hint="When this is off, only invited NGO team members can join." checked={form.allowRegistration} onChange={(allowRegistration) => set({ allowRegistration })} />
          <SwitchRow label="NGOs verify every delivery" hint="When this is off, a delivery is complete as soon as the household confirms it. A delivery with a reported problem always needs the NGO." checked={form.requireNgoVerification} onChange={(requireNgoVerification) => set({ requireNgoVerification })} />
          <SwitchRow label="Photo needed at pickup" hint="A photo at the household is always needed." checked={form.requirePickupProof} onChange={(requirePickupProof) => set({ requirePickupProof })} />
        </div>
      </Panel>
      <Panel title="Limits and times">
        <div className="grid gap-5 sm:grid-cols-2">
          {NUMBERS.map((n) => (
            <Field key={n.key} label={n.label} hint={n.hint} error={fields[n.key]} className="content-between">
              <Input type="number" inputMode="numeric" min={n.min} max={n.max} value={Number.isNaN(form[n.key]) ? '' : form[n.key]} onChange={(e) => set({ [n.key]: e.target.valueAsNumber })} />
            </Field>
          ))}
        </div>
      </Panel>
      {save.error && Object.keys(fields).length === 0 && <FieldError>{errorMessage(save.error)}</FieldError>}
      <div className="flex gap-2">
        <Button type="submit" loading={save.isPending} disabled={!changed}>
          Save settings
        </Button>
        {changed && (
          <Button variant="quiet" onClick={() => setForm(initial)}>
            Undo changes
          </Button>
        )}
      </div>
    </form>
  );
}

function Services({ status: s }: { status: SystemStatus }) {
  const rows: { name: string; on: boolean; text: ReactNode }[] = [
    { name: 'AI assistance', on: s.ai.connected, text: s.ai.connected ? `Connected to ${s.ai.model}` : 'Not connected. The built-in parser, ranking rules and summaries are used. Add GEMINI_API_KEY to connect it.' },
    { name: 'Photo storage', on: true, text: s.storage === 'cloudinary' ? 'Cloudinary' : 'On this server. Back up the upload folder, or switch STORAGE_PROVIDER to cloudinary.' },
    { name: 'Address search', on: s.addressSearch, text: s.addressSearch ? 'OpenStreetMap Nominatim' : 'Off. People choose an area and place the pin themselves.' },
    { name: 'Database', on: true, text: s.database === 'external' ? 'Connected through MONGODB_URI' : 'Local development database. Set MONGODB_URI before going live.' },
    { name: 'Demo mode', on: s.demoMode, text: s.demoMode ? 'On. Demo sign-ins are shown on the sign-in page. Set DEMO_MODE=false before going live.' : 'Off' },
  ];
  return (
    <Panel title="Services" description="Set in the server’s .env file. Keys are never shown here.">
      <ul className="grid gap-4">
        {rows.map((r) => (
          <li key={r.name} className="grid grid-cols-[1.25rem_1fr] gap-3">
            {r.on ? <CircleCheckBig className="mt-0.5 size-5 text-brand-600" role="img" aria-label="On" /> : <CircleDashed className="mt-0.5 size-5 text-ink-400" role="img" aria-label="Off" />}
            <div>
              <p className="font-semibold">{r.name}</p>
              <p className="text-sm break-words text-ink-700">{r.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
