import { BRAND, distanceKm, type LatLng } from '@milbaant/shared';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import { toLatLng } from '../utils/misc';
import { catalog } from './catalog';

export interface PlaceResult {
  label: string;
  location: LatLng;
  areaId: string | null;
  source: 'area' | 'map';
}

/* Nominatim allows one request per second per app, so calls are queued and remembered. */
const cache = new Map<string, unknown>();
let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;

async function nominatim<T>(path: string, params: Record<string, string>): Promise<T | null> {
  if (env.GEOCODER === 'off') return null;
  const url = `${env.NOMINATIM_URL}/${path}?${new URLSearchParams({ format: 'jsonv2', 'accept-language': 'en', ...params }).toString()}`;
  if (cache.has(url)) return cache.get(url) as T;
  const run = queue.then(async () => {
    const wait = 1100 - (Date.now() - lastCall);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();
    const contact = env.CONTACT_EMAIL ?? env.clientOrigins[0];
    const response = await fetch(url, {
      headers: { 'User-Agent': `${BRAND.name}/1.0 (${contact})` },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error(`Address search answered ${response.status}`);
    return (await response.json()) as T;
  });
  queue = run.catch(() => undefined);
  try {
    const data = await run;
    if (cache.size > 1000) cache.clear();
    cache.set(url, data);
    return data;
  } catch (error) {
    logger.warn({ error: String(error) }, 'Address search is unavailable');
    return null;
  }
}

async function nearestArea(point: LatLng): Promise<string | null> {
  const { areas } = await catalog();
  let best: { id: string; km: number } | null = null;
  for (const a of areas.values()) {
    if (!a.active) continue;
    const km = distanceKm(point, toLatLng(a.center)!);
    if (km <= a.radiusKm * 1.5 && (!best || km < best.km)) best = { id: String(a._id), km };
  }
  return best?.id ?? null;
}

export async function searchPlaces(query: string): Promise<{ results: PlaceResult[]; mapSearch: boolean }> {
  const q = query.trim().toLowerCase();
  const { areas } = await catalog();
  const results: PlaceResult[] = [...areas.values()]
    .filter((a) => a.active && [a.name, ...a.aliases].some((n) => n.toLowerCase().includes(q) || q.includes(n.toLowerCase())))
    .slice(0, 3)
    .map((a) => ({ label: `${a.name}, ${a.city}`, location: toLatLng(a.center)!, areaId: String(a._id), source: 'area' as const }));
  const found = await nominatim<{ display_name: string; lat: string; lon: string }[]>('search', {
    q: q.includes(BRAND.homeCity.toLowerCase()) ? query : `${query}, ${BRAND.homeCity}`,
    countrycodes: BRAND.countryCode,
    limit: '5',
  });
  for (const f of found ?? []) {
    const location = { lat: Number(f.lat), lng: Number(f.lon) };
    results.push({ label: f.display_name, location, areaId: await nearestArea(location), source: 'map' });
  }
  return { results, mapSearch: found !== null };
}

export async function describePoint(point: LatLng): Promise<{ address: string | null; areaId: string | null }> {
  const [areaId, found] = await Promise.all([
    nearestArea(point),
    nominatim<{ display_name?: string }>('reverse', { lat: point.lat.toFixed(5), lon: point.lng.toFixed(5), zoom: '18' }),
  ]);
  return { address: found?.display_name ?? null, areaId };
}
