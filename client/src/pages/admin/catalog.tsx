import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BRAND, UNITS, UNIT_LABEL, type CategoryDTO, type CategoryGroup, type LatLng, type ServiceAreaDTO, type Unit } from '@milbaant/shared';
import { CATEGORY_ICONS, CategoryIcon, type CategoryIconName } from '@/components/domain/category-icon';
import { MapView, PinPicker } from '@/components/domain/map';
import { Button, IconButton } from '@/components/ui/button';
import { Chip, PageHeader, QueryView } from '@/components/ui/display';
import { ChoiceGroup, Field, FieldError, Input, Select, SwitchRow } from '@/components/ui/form';
import { ConfirmButton, Dialog } from '@/components/ui/overlay';
import { useAreas, useCategories, useDeleteArea, useDeleteCategory, useSaveArea, useSaveCategory } from '@/features/admin';
import { errorFields, errorMessage } from '@/lib/api';

const Off = () => <Chip>Switched off</Chip>;
function RowActions({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => Promise<unknown> }) {
  return (
    <span className="flex">
      <IconButton label={`Edit ${name}`} onClick={onEdit}>
        <Pencil aria-hidden />
      </IconButton>
      <ConfirmButton
        trigger={
          <IconButton label={`Delete ${name}`}>
            <Trash2 aria-hidden />
          </IconButton>
        }
        title={`Delete ${name}?`}
        description="This only works while nothing uses it. Otherwise switch it off: it disappears from forms and old records keep their details."
        action="Delete"
        variant="danger"
        onConfirm={onDelete}
      />
    </span>
  );
}

/* ------------------------------------------------------------------ Categories */

export function CategoriesPage() {
  const categories = useCategories();
  const remove = useDeleteCategory();
  const [editing, setEditing] = useState<CategoryDTO | 'new' | null>(null);
  return (
    <>
      <title>Categories</title>
      <PageHeader title="Categories" description="What people can donate and ask for, and which details donors must give." actions={<Button icon={<Plus aria-hidden />} onClick={() => setEditing('new')}>Add category</Button>} />
      <QueryView query={categories}>
        {(list) => (
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {list.map((c) => (
              <li key={c.id} className="flex items-center gap-4 p-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-md bg-brand-50 text-brand-700">
                  <CategoryIcon name={c.icon} className="size-5.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-bold">
                    {c.name} {!c.active && <Off />}
                  </p>
                  <p className="text-sm text-ink-700">
                    {c.description ? `${c.description}. ` : ''}Counted in {UNIT_LABEL[c.defaultUnit].many}.{c.requiresExpiry ? ' Asks for a safe-until time.' : ''}
                    {c.requiresPreparedAt ? ' Asks when it was cooked.' : ''}
                  </p>
                </div>
                <RowActions name={c.name} onEdit={() => setEditing(c)} onDelete={() => remove.mutateAsync(c.id)} />
              </li>
            ))}
          </ul>
        )}
      </QueryView>
      {editing && <CategoryDialog category={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function CategoryDialog({ category, onClose }: { category: CategoryDTO | null; onClose: () => void }) {
  const save = useSaveCategory();
  const [form, setForm] = useState({
    name: category?.name ?? '',
    group: category?.group ?? ('food' as CategoryGroup),
    description: category?.description ?? '',
    icon: category?.icon ?? 'package',
    requiresExpiry: category?.requiresExpiry ?? true,
    requiresPreparedAt: category?.requiresPreparedAt ?? false,
    defaultUnit: category?.defaultUnit ?? ('boxes' as Unit),
    active: category?.active ?? true,
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const fields = errorFields(save.error);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={category ? `Edit ${category.name}` : 'Add a category'}
      footer={
        <Button loading={save.isPending} onClick={() => save.mutate({ id: category?.id, data: form }, { onSuccess: onClose })}>
          Save category
        </Button>
      }
    >
      <div className="grid gap-5">
        <Field label="Name" error={fields.name}>
          <Input value={form.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Examples" optional hint="Shown to donors when they pick this category" error={fields.description}>
          <Input value={form.description} maxLength={200} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        <ChoiceGroup<CategoryGroup> legend="Type" value={form.group} onChange={(group) => set(group === 'essentials' ? { group, requiresExpiry: false, requiresPreparedAt: false } : { group })} options={[{ value: 'food', label: 'Food' }, { value: 'essentials', label: 'Other essentials' }]} />
        <Field label="Usually counted in">
          <Select value={form.defaultUnit} onChange={(e) => set({ defaultUnit: e.target.value as Unit })}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {UNIT_LABEL[u].many}
              </option>
            ))}
          </Select>
        </Field>
        <ChoiceGroup<CategoryIconName> legend="Icon" columns="grid-cols-5" value={form.icon as CategoryIconName} onChange={(icon) => set({ icon })} options={(Object.keys(CATEGORY_ICONS) as CategoryIconName[]).map((i) => ({ value: i, label: <span className="sr-only">{i}</span>, icon: <CategoryIcon name={i} /> }))} />
        <div className="grid gap-4 border-t border-line pt-4">
          <SwitchRow label="Ask until when it is safe to eat" checked={form.requiresExpiry} onChange={(requiresExpiry) => set({ requiresExpiry })} />
          <SwitchRow label="Ask when it was cooked" checked={form.requiresPreparedAt} onChange={(requiresPreparedAt) => set({ requiresPreparedAt })} />
          <SwitchRow label="Available in forms" hint="Old records keep a category that is switched off." checked={form.active} onChange={(active) => set({ active })} />
        </div>
        {save.error && Object.keys(fields).length === 0 && <FieldError>{errorMessage(save.error)}</FieldError>}
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ Service areas */

export function AreasPage() {
  const areas = useAreas();
  const remove = useDeleteArea();
  const [editing, setEditing] = useState<ServiceAreaDTO | 'new' | null>(null);
  return (
    <>
      <title>Service areas</title>
      <PageHeader title="Service areas" description="NGOs choose the areas they serve. Donations and requests go to the NGOs of their area." actions={<Button icon={<Plus aria-hidden />} onClick={() => setEditing('new')}>Add area</Button>} />
      <QueryView query={areas}>
        {(list) => (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <MapView label="Service areas" className="h-80 lg:sticky lg:top-20 lg:order-2 lg:h-[34rem]" pins={list.filter((a) => a.active).map((a) => ({ id: a.id, kind: 'ngo', position: a.center, label: a.name }))} circles={list.filter((a) => a.active).map((a) => ({ center: a.center, radiusKm: a.radiusKm }))} />
            <ul className="divide-y divide-line rounded-lg border border-line bg-surface lg:order-1">
              {list.map((a) => (
                <li key={a.id} className="flex items-center gap-4 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-bold">
                      {a.name} {!a.active && <Off />}
                    </p>
                    <p className="text-sm text-ink-700">
                      {a.city}, {a.radiusKm} km around the centre
                    </p>
                    {a.aliases.length > 0 && (
                      <p className="text-sm leading-[2.1] text-ink-500">
                        Also called{' '}
                        {a.aliases.map((name, i) => (
                          <span key={name}>
                            {i > 0 && ', '}
                            <bdi>{name}</bdi>
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                  <RowActions name={a.name} onEdit={() => setEditing(a)} onDelete={() => remove.mutateAsync(a.id)} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </QueryView>
      {editing && <AreaDialog area={editing === 'new' ? null : editing} fallback={areas.data?.[0]} onClose={() => setEditing(null)} />}
    </>
  );
}

function AreaDialog({ area, fallback, onClose }: { area: ServiceAreaDTO | null; fallback: ServiceAreaDTO | undefined; onClose: () => void }) {
  const save = useSaveArea();
  const [form, setForm] = useState({
    name: area?.name ?? '',
    city: area?.city ?? fallback?.city ?? BRAND.homeCity,
    center: area?.center ?? (null as LatLng | null),
    radiusKm: String(area?.radiusKm ?? 3),
    aliases: area?.aliases.join(', ') ?? '',
    active: area?.active ?? true,
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const [missing, setMissing] = useState(false);
  const fields = errorFields(save.error);
  const submit = () => {
    setMissing(!form.center);
    if (!form.center) return;
    save.mutate({ id: area?.id, data: { ...form, center: form.center, radiusKm: Number(form.radiusKm), aliases: form.aliases.split(/[,،]/).map((a) => a.trim()).filter(Boolean) } }, { onSuccess: onClose });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={area ? `Edit ${area.name}` : 'Add an area'} footer={<Button loading={save.isPending} onClick={submit}>Save area</Button>}>
      <div className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Name" error={fields.name}>
            <Input value={form.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="City" error={fields.city}>
            <Input value={form.city} maxLength={60} onChange={(e) => set({ city: e.target.value })} />
          </Field>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-semibold">Centre</p>
          <p className="mb-2 text-sm text-ink-500">Tap the map, then drag the pin if needed.</p>
          <PinPicker value={form.center} fallback={fallback?.center ?? BRAND.homeCenter} onChange={(center) => set({ center })} />
          {missing && <FieldError>Set the centre on the map</FieldError>}
        </div>
        <Field label="Radius in km" error={fields.radiusKm}>
          <Input type="number" inputMode="decimal" min={0.5} max={50} step="any" value={form.radiusKm} onChange={(e) => set({ radiusKm: e.target.value })} />
        </Field>
        <Field label="Other names" optional hint="Separate with commas. Voice donations use them to recognise the area, in English or Urdu." error={fields.aliases}>
          <Input dir="auto" value={form.aliases} onChange={(e) => set({ aliases: e.target.value })} />
        </Field>
        <SwitchRow label="Available in forms" checked={form.active} onChange={(active) => set({ active })} />
        {save.error && Object.keys(fields).length === 0 && <FieldError>{errorMessage(save.error)}</FieldError>}
      </div>
    </Dialog>
  );
}
