import { Building2, LocateFixed } from 'lucide-react';
import { Suspense, lazy, useState } from 'react';
import { formatDistance, type LatLng, type NgoDTO } from '@milbaant/shared';
import { CallLink, Rating } from '@/components/domain/bits';
import type { MapPin } from '@/components/domain/map';
import { Button } from '@/components/ui/button';
import { Chip, DemoTag, EmptyState, PageHeader, QueryView, Skeleton } from '@/components/ui/display';
import { Field, FieldError, Select } from '@/components/ui/form';
import { useMeta } from '@/features/meta';
import { useNgos } from '@/features/organisations';
import { useAccount } from '@/features/session';
import { plural } from '@/lib/format';

const MapView = lazy(() => import('@/components/domain/map').then((m) => ({ default: m.MapView })));

export function NearbyNgosPage() {
  const me = useAccount();
  const meta = useMeta();
  const home = me.donor?.location ?? meta.data?.serviceAreas.find((a) => a.id === me.donor?.area?.id)?.center ?? null;
  const [here, setHere] = useState<LatLng | null>(null);
  const [area, setArea] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const from = here ?? home;
  const ngos = useNgos({ lat: from?.lat, lng: from?.lng, area: area || undefined, pageSize: 50 }, !meta.isPending);
  const locate = () => {
    setProblem(null);
    navigator.geolocation?.getCurrentPosition(
      (p) => setHere({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setProblem('Your location is not available. Choose an area instead.'),
      { timeout: 10_000 },
    );
  };
  return (
    <>
      <title>NGOs near you</title>
      <PageHeader title="NGOs near you" description="Every organisation here has been checked by an admin." />
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <Field label="Serving this area" className="w-full sm:w-64">
          <Select value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">All areas</option>
            {meta.data?.serviceAreas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
        <Button variant="secondary" icon={<LocateFixed aria-hidden />} onClick={locate}>
          Measure from my location
        </Button>
        {problem && <FieldError>{problem}</FieldError>}
      </div>
      <QueryView query={ngos}>
        {(data) => {
          if (!data.items.length) {
            return (
              <EmptyState icon={Building2} title="No verified NGO here yet">
                Try another area. You can still post a donation: NGOs see it as soon as they cover the area.
              </EmptyState>
            );
          }
          const pins: MapPin[] = [
            ...data.items.filter((n) => n.location).map((n) => ({ id: n.id, kind: 'ngo' as const, position: n.location!, label: n.name })),
            ...(from ? [{ id: 'me', kind: 'you' as const, position: from, label: here ? 'You are here' : 'Your saved pickup place' }] : []),
          ];
          return (
            <div className="grid items-start gap-5 lg:grid-cols-[1fr_1fr]">
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                {data.items.map((n) => (
                  <NgoItem key={n.id} ngo={n} />
                ))}
              </ul>
              {pins.length > 0 && (
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <MapView pins={pins} label="Map of verified NGOs" className="h-96 lg:sticky lg:top-20 lg:h-[32rem]" />
                </Suspense>
              )}
            </div>
          );
        }}
      </QueryView>
    </>
  );
}

function NgoItem({ ngo: n }: { ngo: NgoDTO }) {
  return (
    <li className="p-5">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="text-lg font-bold">{n.name}</h2>
        {n.isDemo && <DemoTag />}
      </div>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-ink-700">
        {n.distanceKm !== undefined && <span className="font-semibold">{formatDistance(n.distanceKm)} away</span>}
        <Rating value={n.rating} />
        {n.completedDonations !== undefined && <span>{plural(n.completedDonations, 'completed donation')}</span>}
      </p>
      {n.description && <p className="mt-2 max-w-[60ch]">{n.description}</p>}
      <p className="mt-3 flex flex-wrap gap-1.5">
        {n.serviceAreas.map((a) => (
          <Chip key={a.id}>{a.name}</Chip>
        ))}
      </p>
      <p className="mt-2">
        <CallLink phone={n.phone} />
      </p>
    </li>
  );
}
