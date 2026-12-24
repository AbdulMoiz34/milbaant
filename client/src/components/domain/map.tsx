import { DivIcon, latLngBounds, type LatLngBoundsExpression } from 'leaflet';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents, Circle } from 'react-leaflet';
import { BRAND, type LatLng } from '@milbaant/shared';
import { cn } from '@/lib/cn';

export type PinKind = 'pickup' | 'dropoff' | 'volunteer' | 'ngo' | 'you';
const PIN: Record<PinKind, { color: string; path: string }> = {
  pickup: { color: '#0f4c3a', path: 'M8 9.5h8v7H8zM9.5 9.5V8a2.5 2.5 0 0 1 5 0v1.5' },
  dropoff: { color: '#b0520a', path: 'M7.5 12 12 8l4.5 4v5h-9zM10.7 17v-3h2.6v3' },
  volunteer: { color: '#1c2a30', path: 'M8.2 15.5a2 2 0 1 0 0 .01M15.8 15.5a2 2 0 1 0 0 .01M8.2 15.5l2.6-4.5h3l2 4.5M12.6 8.6h2l1 2.4' },
  ngo: { color: '#0b7a57', path: 'M8 17V8.5l4-1.5 4 1.5V17M10.5 11h.01M13.5 11h.01M10.5 13.8h.01M13.5 13.8h.01' },
  you: { color: '#1c2a30', path: 'M12 9.2a1.8 1.8 0 1 0 0 .01M8.5 16.5c.5-2.4 1.8-3.6 3.5-3.6s3 1.2 3.5 3.6' },
};
const icon = (kind: PinKind, faded?: boolean) =>
  new DivIcon({
    className: '',
    iconSize: [36, 44],
    iconAnchor: [18, 42],
    popupAnchor: [0, -38],
    html: `<svg width="36" height="44" viewBox="0 0 24 29" style="opacity:${faded ? 0.6 : 1};filter:drop-shadow(0 2px 3px rgb(8 41 31/.35))"><path d="M12 28C7 22 3 17.500 3 12a9 9 0 0 1 18 0c0 5.500-4 10-9 16z" fill="${PIN[kind].color}" stroke="#fff" stroke-width="1.6"/><path d="${PIN[kind].path}" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  });

export interface MapPin {
  id: string;
  kind: PinKind;
  position: LatLng;
  label: string;
  popup?: ReactNode;
  /** Neighbourhood centre rather than an exact place. */
  approximate?: boolean;
}

function FitBounds({ points }: { points: LatLng[] }) {
  const map = useMap();
  const key = points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join('|');
  useEffect(() => {
    if (!points.length) return;
    const bounds: LatLngBoundsExpression = latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds, { padding: [44, 44], maxZoom: 14, animate: false });
    // The key stands for the points, so the view only moves when a place really changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function Tiles() {
  const [failed, setFailed] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const events = useMemo(() => ({ tileerror: () => setFailed((n) => n + 1), tileload: () => setLoaded(true) }), []);
  return (
    <>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
        referrerPolicy="strict-origin-when-cross-origin"
        eventHandlers={events}
      />
      {failed > 3 && !loaded && (
        <div className="pointer-events-none absolute inset-x-14 top-2.5 z-[500] mx-auto w-fit rounded-md bg-surface/95 px-3 py-1.5 text-center text-xs font-semibold text-ink-700 shadow-sm">Map pictures cannot be loaded. Pins and addresses still work.</div>
      )}
    </>
  );
}

interface MapViewProps {
  pins: MapPin[];
  path?: LatLng[];
  circles?: { center: LatLng; radiusKm: number }[];
  className?: string;
  label: string;
  center?: LatLng;
}
export function MapView({ pins, path, circles, className, label, center }: MapViewProps) {
  const points = pins.length ? pins.map((p) => p.position) : center ? [center] : [];
  const start = points[0] ?? BRAND.homeCenter;
  return (
    <div role="region" aria-label={label} className={cn('relative isolate h-80 overflow-hidden rounded-lg border border-line', className)}>
      <MapContainer center={[start.lat, start.lng]} zoom={12} scrollWheelZoom={false} className="size-full">
        <Tiles />
        <FitBounds points={points} />
        {circles?.map((c) => (
          <Circle key={`${c.center.lat},${c.center.lng}`} center={[c.center.lat, c.center.lng]} radius={c.radiusKm * 1000} pathOptions={{ color: '#0b7a57', weight: 1.5, fillOpacity: 0.08 }} />
        ))}
        {path && path.length > 1 && <Polyline positions={path.map((p) => [p.lat, p.lng])} pathOptions={{ color: '#1c2a30', weight: 4, opacity: 0.6, dashArray: '2 8', lineCap: 'round' }} />}
        {pins.map((p) => (
          <Marker key={p.id} position={[p.position.lat, p.position.lng]} icon={icon(p.kind, p.approximate)} title={p.label} alt={p.label}>
            <Popup>
              {p.popup ?? <strong>{p.label}</strong>}
              {p.approximate && <span className="block text-xs text-ink-500">Area only, not the exact place</span>}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

function PlaceOnClick({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}
/** Tap the map or drag the pin to set an exact place. */
export function PinPicker({ value, fallback, onChange, className }: { value: LatLng | null; fallback: LatLng; onChange: (p: LatLng) => void; className?: string }) {
  const at = value ?? fallback;
  return (
    <div role="region" aria-label="Map to set the exact place" className={cn('relative isolate h-64 overflow-hidden rounded-md border border-line-strong', className)}>
      <MapContainer center={[at.lat, at.lng]} zoom={value ? 15 : 13} scrollWheelZoom={false} className="size-full">
        <Tiles />
        <FitBounds points={[at]} />
        <PlaceOnClick onPick={onChange} />
        {value && (
          <Marker
            draggable
            position={[value.lat, value.lng]}
            icon={icon('pickup')}
            alt="Selected place"
            eventHandlers={{
              dragend: (e) => {
                const p = (e.target as { getLatLng(): LatLng }).getLatLng();
                onChange({ lat: p.lat, lng: p.lng });
              },
            }}
          />
        )}
      </MapContainer>
    </div>
  );
}
