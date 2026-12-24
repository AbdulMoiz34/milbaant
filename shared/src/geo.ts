export interface LatLng {
  lat: number;
  lng: number;
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

/** Link that opens turn-by-turn navigation in Google Maps (app or web). */
export function navigationUrl(target: { location?: LatLng | null; exact?: boolean; address: string }): string {
  const destination =
    target.location && target.exact ? `${target.location.lat},${target.location.lng}` : target.address;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

export interface AreaSeed {
  slug: string;
  name: string;
  city: string;
  center: LatLng;
  radiusKm: number;
  aliases: string[];
}

/**
 * Starter service areas for Karachi. Centres are approximate neighbourhood
 * centres, used only for area-level distance. Admins can edit them in the app.
 */
export const KARACHI_AREAS: AreaSeed[] = [
  { slug: 'gulshan-e-iqbal', name: 'Gulshan-e-Iqbal', city: 'Karachi', center: { lat: 24.918, lng: 67.0971 }, radiusKm: 4, aliases: ['gulshan e iqbal', 'gulshan iqbal', 'gulshan', 'گلشن اقبال', 'گلشنِ اقبال', 'گلشن'] },
  { slug: 'gulistan-e-johar', name: 'Gulistan-e-Johar', city: 'Karachi', center: { lat: 24.9141, lng: 67.1295 }, radiusKm: 4, aliases: ['gulistan e johar', 'gulistan-e-jauhar', 'gulistan e jauhar', 'johar', 'jauhar', 'گلستان جوہر', 'گلستانِ جوہر', 'جوہر'] },
  { slug: 'north-nazimabad', name: 'North Nazimabad', city: 'Karachi', center: { lat: 24.9421, lng: 67.0372 }, radiusKm: 4, aliases: ['nnazimabad', 'n nazimabad', 'نارتھ ناظم آباد', 'شمالی ناظم آباد'] },
  { slug: 'nazimabad', name: 'Nazimabad', city: 'Karachi', center: { lat: 24.9107, lng: 67.0311 }, radiusKm: 3, aliases: ['ناظم آباد'] },
  { slug: 'federal-b-area', name: 'Federal B Area', city: 'Karachi', center: { lat: 24.9285, lng: 67.073 }, radiusKm: 3.5, aliases: ['fb area', 'f b area', 'f.b. area', 'f.b area', 'فیڈرل بی ایریا', 'ایف بی ایریا'] },
  { slug: 'saddar', name: 'Saddar', city: 'Karachi', center: { lat: 24.8556, lng: 67.0226 }, radiusKm: 3, aliases: ['sadar', 'صدر'] },
  { slug: 'clifton', name: 'Clifton', city: 'Karachi', center: { lat: 24.8138, lng: 67.03 }, radiusKm: 4, aliases: ['کلفٹن'] },
  { slug: 'dha', name: 'DHA (Defence)', city: 'Karachi', center: { lat: 24.804, lng: 67.064 }, radiusKm: 5, aliases: ['dha', 'defence', 'defense', 'ڈی ایچ اے', 'ڈیفنس'] },
  { slug: 'pechs', name: 'PECHS', city: 'Karachi', center: { lat: 24.87, lng: 67.064 }, radiusKm: 3, aliases: ['p.e.c.h.s', 'pechs society', 'tariq road', 'پی ای سی ایچ ایس', 'طارق روڈ'] },
  { slug: 'bahadurabad', name: 'Bahadurabad', city: 'Karachi', center: { lat: 24.8826, lng: 67.069 }, radiusKm: 2, aliases: ['bahadarabad', 'بہادر آباد', 'بہادرآباد'] },
  { slug: 'korangi', name: 'Korangi', city: 'Karachi', center: { lat: 24.834, lng: 67.129 }, radiusKm: 5, aliases: ['کورنگی'] },
  { slug: 'landhi', name: 'Landhi', city: 'Karachi', center: { lat: 24.844, lng: 67.187 }, radiusKm: 5, aliases: ['لانڈھی'] },
  { slug: 'malir', name: 'Malir', city: 'Karachi', center: { lat: 24.8937, lng: 67.206 }, radiusKm: 6, aliases: ['malir cantt', 'ملیر'] },
  { slug: 'shah-faisal-colony', name: 'Shah Faisal Colony', city: 'Karachi', center: { lat: 24.878, lng: 67.153 }, radiusKm: 3, aliases: ['shah faisal', 'شاہ فیصل کالونی', 'شاہ فیصل'] },
  { slug: 'orangi-town', name: 'Orangi Town', city: 'Karachi', center: { lat: 24.946, lng: 66.999 }, radiusKm: 5, aliases: ['orangi', 'اورنگی ٹاؤن', 'اورنگی'] },
  { slug: 'lyari', name: 'Lyari', city: 'Karachi', center: { lat: 24.872, lng: 66.996 }, radiusKm: 3, aliases: ['liyari', 'لیاری'] },
  { slug: 'liaquatabad', name: 'Liaquatabad', city: 'Karachi', center: { lat: 24.904, lng: 67.044 }, radiusKm: 2.5, aliases: ['lalukhet', 'liaqatabad', 'لیاقت آباد', 'لالوکھیت'] },
  { slug: 'north-karachi', name: 'North Karachi', city: 'Karachi', center: { lat: 24.986, lng: 67.064 }, radiusKm: 4, aliases: ['نارتھ کراچی', 'شمالی کراچی'] },
  { slug: 'surjani-town', name: 'Surjani Town', city: 'Karachi', center: { lat: 25.028, lng: 67.064 }, radiusKm: 5, aliases: ['surjani', 'سرجانی ٹاؤن', 'سرجانی'] },
  { slug: 'baldia-town', name: 'Baldia Town', city: 'Karachi', center: { lat: 24.927, lng: 66.965 }, radiusKm: 5, aliases: ['baldia', 'بلدیہ ٹاؤن', 'بلدیہ'] },
];
