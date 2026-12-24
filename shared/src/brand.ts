/** Rename the product here. The server, client and seed data all read from this file. */
export const BRAND = {
  name: 'Milbaant',
  urdu: 'مل بانٹ',
  tagline: 'Good food, handed over',
  description:
    'Milbaant connects food donors, verified NGOs, volunteers and households, so surplus food is picked up, delivered and confirmed.',
  homeCity: 'Karachi',
  /** Where maps open when nothing else is known. */
  homeCenter: { lat: 24.8949, lng: 67.0668 },
  country: 'Pakistan',
  countryCode: 'pk',
  timeZone: 'Asia/Karachi',
} as const;
