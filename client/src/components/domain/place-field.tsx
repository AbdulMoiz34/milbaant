import { LocateFixed, MapPin, Search, X } from 'lucide-react';
import { Suspense, lazy, useState, type ReactNode } from 'react';
import { BRAND, type LatLng, type ServiceAreaDTO } from '@milbaant/shared';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/display';
import { Field, FieldError, Input, Select } from '@/components/ui/form';
import { describePoint, searchPlaces, type PlaceResult } from '@/features/support';
import { errorMessage } from '@/lib/api';

const PinPicker = lazy(() => import('./map').then((m) => ({ default: m.PinPicker })));

export interface PlaceValue {
  address: string;
  area: string;
  location: LatLng | null;
}
interface Props {
  value: PlaceValue;
  areas: ServiceAreaDTO[];
  onChange: (patch: Partial<PlaceValue>) => void;
  errors?: { address?: string | undefined; area?: string | undefined };
  addressLabel: string;
  addressNote?: ReactNode;
  areaNote?: ReactNode;
}

/** Address, area and an optional exact pin. Works without any map service. */
export function PlaceField({ value, areas, onChange, errors, addressLabel, addressNote, areaNote }: Props) {
  const [results, setResults] = useState<PlaceResult[] | null>(null);
  const [busy, setBusy] = useState<'search' | 'locate' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(value.location !== null);
  const area = areas.find((a) => a.id === value.area);
  const fallback = area?.center ?? areas[0]?.center ?? BRAND.homeCenter;

  const search = async () => {
    if (value.address.trim().length < 2) return;
    setBusy('search');
    setMessage(null);
    try {
      const found = await searchPlaces([value.address, area?.name].filter(Boolean).join(', '));
      setResults(found.results);
      if (!found.results.length) setMessage(found.mapSearch ? 'No match on the map. Place the pin yourself, or leave it: the written address is enough.' : 'Map search is not available. Place the pin yourself, or leave it: the written address is enough.');
      setMapOpen(true);
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const locate = () => {
    if (!('geolocation' in navigator)) {
      setMessage('This browser cannot find your location.');
      return;
    }
    setBusy('locate');
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const location = { lat: p.coords.latitude, lng: p.coords.longitude };
        setMapOpen(true);
        onChange({ location });
        describePoint(location)
          .then((d) => {
            onChange({ ...(d.address && !value.address.trim() ? { address: d.address.slice(0, 200) } : {}), ...(d.areaId ? { area: d.areaId } : {}) });
          })
          .catch(() => undefined)
          .finally(() => setBusy(null));
      },
      (e) => {
        setBusy(null);
        setMessage(e.code === e.PERMISSION_DENIED ? 'Location is blocked for this site. You can type the address instead.' : 'Your location could not be found. You can type the address instead.');
      },
      { enableHighAccuracy: true, timeout: 12_000 },
    );
  };

  return (
    <div className="grid gap-4">
      <Field label={addressLabel} hint={addressNote} error={errors?.address}>
        <Input value={value.address} maxLength={200} autoComplete="street-address" placeholder="House or shop, street, block" onChange={(e) => onChange({ address: e.target.value })} />
      </Field>
      <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto]">
        <Field label="Area" hint={areaNote} error={errors?.area}>
          <Select value={value.area} onChange={(e) => onChange({ area: e.target.value })}>
            <option value="">Choose the area</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="md" loading={busy === 'locate'} onClick={locate} icon={<LocateFixed aria-hidden />}>
            Use my location
          </Button>
          <Button variant="secondary" size="md" loading={busy === 'search'} disabled={value.address.trim().length < 2} onClick={() => void search()} icon={<Search aria-hidden />}>
            Find on map
          </Button>
        </div>
      </div>
      {message && <FieldError>{message}</FieldError>}
      {results && results.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-md border border-line-strong">
          {results.map((r) => (
            <li key={`${r.label}-${r.location.lat}`}>
              <button
                type="button"
                className="flex w-full items-start gap-2.5 bg-surface px-3 py-2.5 text-left text-sm hover:bg-paper"
                onClick={() => {
                  onChange({ location: r.source === 'area' ? null : r.location, ...(r.areaId ? { area: r.areaId } : {}) });
                  setResults(null);
                }}
              >
                <MapPin className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                <span>
                  {r.label}
                  {r.source === 'area' && <span className="block text-xs text-ink-500">Use this area only, without an exact pin</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {mapOpen ? (
        <div className="grid gap-2">
          <Suspense fallback={<Skeleton className="h-64" />}>
            <PinPicker value={value.location} fallback={fallback} onChange={(location) => onChange({ location })} />
          </Suspense>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-500">
            <span>{value.location ? 'Drag the pin to the exact entrance.' : 'Tap the map to place a pin at the exact entrance.'}</span>
            {value.location && (
              <Button variant="quiet" size="sm" icon={<X aria-hidden />} onClick={() => onChange({ location: null })}>
                Remove pin
              </Button>
            )}
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setMapOpen(true)} className="inline-flex min-h-9 items-center gap-1.5 justify-self-start text-sm font-semibold text-brand-800 underline underline-offset-4">
          <MapPin className="size-4" aria-hidden /> Add an exact pin on the map
        </button>
      )}
    </div>
  );
}
