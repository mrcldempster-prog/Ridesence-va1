import type { Hub, HubKey, LatLon, RideSettings, StreetPoint, Vendor } from '../types';

export const LOWESTOFT_CENTER: LatLon = { lat: 52.4728, lon: 1.749 };

export const HUBS: Record<Exclude<HubKey, 'none'>, Hub> = {
  town: { name: 'Town Centre', lat: 52.474, lon: 1.752 },
  kirkley: { name: 'Kirkley', lat: 52.4665, lon: 1.7385 },
  northquay: { name: 'North Quay', lat: 52.4771, lon: 1.7333 },
  tower: { name: 'Tower Road', lat: 52.4459, lon: 1.7236 },
  leisure: { name: 'Leisure Way', lat: 52.5016, lon: 1.7353 },
  oulton: { name: 'Oulton Broad', lat: 52.4725, lon: 1.7105 },
};

export const HUB_BUTTONS: { key: HubKey; label: string }[] = [
  { key: 'none', label: 'Skip (0 mi)' },
  { key: 'town', label: 'Town' },
  { key: 'kirkley', label: 'Kirkley' },
  { key: 'northquay', label: 'N. Quay' },
  { key: 'tower', label: 'Tower Rd' },
  { key: 'leisure', label: 'Leisure' },
  { key: 'oulton', label: 'Oulton' },
];

export const LOCAL_STREETS: Record<string, StreetPoint> = {
  'alexandra road': { lat: 52.478, lon: 1.7506, label: 'Alexandra Road' },
  'cambridge road': { lat: 52.4844, lon: 1.7514, label: 'Cambridge Road' },
  'clarence road': { lat: 52.4838, lon: 1.7508, label: 'Clarence Road' },
  'edinburgh road': { lat: 52.4834, lon: 1.7495, label: 'Edinburgh Road' },
  'melbourne road': { lat: 52.483, lon: 1.749, label: 'Melbourne Road' },
  'st margaret': { lat: 52.4865, lon: 1.7465, label: "St Margaret's Road" },
  'margaret road': { lat: 52.4865, lon: 1.7465, label: "St Margaret's Road" },
  margret: { lat: 52.4865, lon: 1.7465, label: "St Margaret's Road" },
  'yarmouth road': { lat: 52.49, lon: 1.7425, label: 'Yarmouth Road' },
  'london road south': { lat: 52.463, lon: 1.744, label: 'London Road South' },
  'london road north': { lat: 52.4765, lon: 1.7523, label: 'London Road North' },
  'marine parade': { lat: 52.464, lon: 1.745, label: 'Marine Parade' },
  hollingsworth: { lat: 52.4885, lon: 1.7395, label: 'Hollingsworth Road' },
  normanston: { lat: 52.4825, lon: 1.733, label: 'Normanston Drive' },
  'denmark road': { lat: 52.4748, lon: 1.7405, label: 'Denmark Road' },
  'peto way': { lat: 52.4775, lon: 1.7335, label: 'Peto Way' },
  'waveney drive': { lat: 52.4685, lon: 1.737, label: 'Waveney Drive' },
  'notley road': { lat: 52.4655, lon: 1.726, label: 'Notley Road' },
  'oulton road': { lat: 52.4805, lon: 1.724, label: 'Oulton Road' },
  bloodmoor: { lat: 52.4485, lon: 1.708, label: 'Bloodmoor Road' },
  elmhurst: { lat: 52.459, lon: 1.733, label: 'Elmhurst Avenue' },
  stradbroke: { lat: 52.4545, lon: 1.7375, label: 'Stradbroke Road' },
  cliftonville: { lat: 52.457, lon: 1.739, label: 'Cliftonville Road' },
  'pakefield road': { lat: 52.4585, lon: 1.741, label: 'Pakefield Road' },
  pakefield: { lat: 52.4565, lon: 1.7375, label: 'Pakefield' },
  'carlton colville': { lat: 52.4495, lon: 1.699, label: 'Carlton Colville' },
  kessingland: { lat: 52.419, lon: 1.725, label: 'Kessingland' },
  corton: { lat: 52.518, lon: 1.742, label: 'Corton' },
  gunton: { lat: 52.502, lon: 1.743, label: 'Gunton' },
  hopton: { lat: 52.54, lon: 1.729, label: 'Hopton' },
  blundeston: { lat: 52.519, lon: 1.703, label: 'Blundeston' },
  'oulton broad': { lat: 52.4725, lon: 1.7105, label: 'Oulton Broad' },
  'oulton village': { lat: 52.4885, lon: 1.7145, label: 'Oulton Village' },
  gisleham: { lat: 52.4425, lon: 1.7145, label: 'Gisleham' },
  whitton: { lat: 52.46, lon: 1.729, label: 'Whitton' },
  'town centre': { lat: 52.474, lon: 1.752, label: 'Town Centre' },
  'north quay': { lat: 52.4771, lon: 1.7333, label: 'North Quay' },
  kirkley: { lat: 52.4665, lon: 1.7385, label: 'Kirkley' },
  'leisure way': { lat: 52.5016, lon: 1.7353, label: 'Leisure Way' },
  'arbor lane': { lat: 52.4481, lon: 1.7326, label: 'Arbor Lane' },
  'horn hill': { lat: 52.4716, lon: 1.7413, label: 'Horn Hill' },
  'tower road': { lat: 52.4459, lon: 1.7236, label: 'Tower Road' },
};

export const VENDORS: Vendor[] = [
  { keys: ['burger king'], name: 'Burger King North Quay', lat: 52.4771, lon: 1.7333, offWait: 22, peakWait: 25, type: 'always_slow', mapDest: 'Burger King, North Quay Retail Park, Lowestoft NR32 2ED' },
  { keys: ['asda'], name: 'ASDA Horn Hill', lat: 52.4716, lon: 1.7413, offWait: 15, peakWait: 40, type: 'supermarket', mapDest: 'Asda, Horn Hill, Lowestoft NR33 0PX' },
  { keys: ['morrisons tower'], name: 'Morrisons Tower Rd', lat: 52.4429, lon: 1.7216, offWait: 15, peakWait: 40, type: 'supermarket', mapDest: 'Morrisons, Tower Road, Lowestoft NR33 7NG' },
  { keys: ['morrisons'], name: 'Morrisons North Quay', lat: 52.4778, lon: 1.7325, offWait: 15, peakWait: 40, type: 'supermarket', mapDest: 'Morrisons, North Quay Retail Park, Lowestoft NR32 2ED' },
  { keys: ['sainsbury', 'sainsburys'], name: "Sainsbury's Tower Rd", lat: 52.4429, lon: 1.7216, offWait: 15, peakWait: 40, type: 'supermarket', mapDest: "Sainsbury's, Tower Road, Lowestoft NR33 7NG" },
  { keys: ['tesco'], name: 'Tesco Leisure Way', lat: 52.5016, lon: 1.7353, offWait: 15, peakWait: 40, type: 'supermarket', mapDest: 'Tesco, Leisure Way, Lowestoft NR32 4TZ' },
  { keys: ['mcdonalds leisure', 'leisure way'], name: "McDonald's Leisure Way", lat: 52.5016, lon: 1.7353, offWait: 5, peakWait: 15, type: 'fastfood', mapDest: "McDonald's, Leisure Way, Lowestoft NR32 4TZ" },
  { keys: ['mcdonalds arbor', 'arbor lane', 'pakefield mcdonald'], name: "McDonald's Arbor Lane", lat: 52.4481, lon: 1.7326, offWait: 5, peakWait: 15, type: 'fastfood', mapDest: "McDonald's, Arbor Lane, Lowestoft NR33 7BG" },
  { keys: ['mcdonalds town', 'mcdonalds london', 'london road mcdonald', 'london road north mcdonald'], name: "McDonald's London Rd", lat: 52.474, lon: 1.752, offWait: 5, peakWait: 15, type: 'fastfood', mapDest: "McDonald's, 37 London Road North, Lowestoft NR32 1BH" },
  { keys: ['mcdonalds kirkley', 'kirkley rise'], name: "McDonald's Kirkley", lat: 52.4665, lon: 1.7385, offWait: 5, peakWait: 15, type: 'fastfood', mapDest: "McDonald's, Kirkley Rise, Lowestoft NR33 0FD" },
  { keys: ['mcdonalds', 'mcdonald', 'maccies', 'maccy'], name: "McDonald's Kirkley", lat: 52.4665, lon: 1.7385, offWait: 5, peakWait: 15, type: 'fastfood', mapDest: "McDonald's, Kirkley Rise, Lowestoft NR33 0FD" },
  { keys: ['tower road', 'gateway'], name: 'Tower Road / Gateway', lat: 52.4459, lon: 1.7236, offWait: 5, peakWait: 15, type: 'fastfood', mapDest: 'Gateway Retail Park, Tower Road, Lowestoft NR33 7ND' },
  { keys: ['kfc'], name: 'KFC Marine Parade', lat: 52.4689, lon: 1.7463, offWait: 5, peakWait: 15, type: 'fastfood', mapDest: 'KFC, Marine Parade, Lowestoft NR33 0QN' },
  { keys: ['taco bell', 'taco belle'], name: 'Taco Bell London Rd', lat: 52.474, lon: 1.752, offWait: 5, peakWait: 15, type: 'fastfood', mapDest: 'Taco Bell, 35 London Road North, Lowestoft NR32 1BH' },
  { keys: ['greggs', 'gregs'], name: 'Greggs London Rd', lat: 52.474, lon: 1.752, offWait: 4, peakWait: 7, type: 'quick', mapDest: 'Greggs, London Road North, Lowestoft NR32 1BH' },
  { keys: ['subway'], name: 'Subway North Quay', lat: 52.4771, lon: 1.7333, offWait: 4, peakWait: 7, type: 'quick', mapDest: 'Subway, North Quay Retail Park, Lowestoft NR32 2ED' },
  { keys: ['dominos', 'domino'], name: "Domino's Lowestoft", lat: 52.474, lon: 1.75, offWait: 6, peakWait: 12, type: 'fastfood', mapDest: "Domino's Pizza, Lowestoft" },
  { keys: ['co-op', 'co op', 'coop'], name: 'Co-op Lowestoft', lat: 52.474, lon: 1.7515, offWait: 4, peakWait: 6, type: 'quick', mapDest: 'Co-op Food, Lowestoft' },
];

export const DEFAULT_VENDOR: Vendor = {
  keys: [],
  name: 'Lowestoft Shop',
  lat: null,
  lon: null,
  offWait: 5,
  peakWait: 12,
  type: 'normal',
  mapDest: 'Lowestoft, UK',
};

export const DEFAULT_SETTINGS: RideSettings = {
  offPeakHourly: 12.0,
  peakHourly: 13.5,
  maxApproach: 1.5,
  returnTrigger: 2.5,
  defaultDeadhead: 1.0,
  avgSpeed: 12.0,
  bufferMins: 4,
};

export const bikeMapUrl = (dest: string): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=bicycling`;
