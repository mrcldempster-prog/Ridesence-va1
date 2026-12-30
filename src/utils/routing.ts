import { HUBS, LOCAL_STREETS, LOWESTOFT_CENTER } from '../data/lowestoft';
import type { HubKey, LatLon, RouteResult, StreetPoint } from '../types';

export function straightMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export async function fetchWithTimeout(
  url: string,
  opts: RequestInit = {},
  ms = 1800
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal });
    window.clearTimeout(timer);
    return res;
  } catch (err) {
    window.clearTimeout(timer);
    throw err;
  }
}

const ROUTE_CACHE_KEY = 'rs_route_cache_v3';
const ROUTE_CACHE_LIMIT = 250;

function routeCacheKey(from: LatLon, to: LatLon): string {
  const r = (n: number) => n.toFixed(3);
  return `${r(from.lat)},${r(from.lon)}->${r(to.lat)},${r(to.lon)}`;
}

function readRouteCache(): Record<string, number> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(ROUTE_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeRouteCache(key: string, miles: number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const cache = readRouteCache();
    cache[key] = miles;
    const keys = Object.keys(cache);
    if (keys.length > ROUTE_CACHE_LIMIT) {
      for (const old of keys.slice(0, keys.length - ROUTE_CACHE_LIMIT)) {
        delete cache[old];
      }
    }
    localStorage.setItem(ROUTE_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getCyclingMiles(from: LatLon, to: LatLon): Promise<RouteResult> {
  if (straightMiles(from.lat, from.lon, to.lat, to.lon) < 0.12) {
    return { miles: 0, exact: true, source: 'Near' };
  }

  const cKey = routeCacheKey(from, to);
  const revKey = routeCacheKey(to, from);
  const cache = readRouteCache();
  const cached = cache[cKey] ?? cache[revKey];
  if (typeof cached === 'number' && Number.isFinite(cached)) {
    return { miles: cached, exact: true, source: 'Cached' };
  }

  try {
    const res = await fetchWithTimeout(
      `https://routing.openstreetmap.de/routed-bike/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false`,
      {},
      2800
    );
    if (res.ok) {
      const data = await res.json();
      if (data.routes?.[0]?.distance != null) {
        const miles = +(data.routes[0].distance / 1609.344).toFixed(2);
        writeRouteCache(cKey, miles);
        return { miles, exact: true, source: 'OSRM' };
      }
    }
  } catch {
    // Fall through to Valhalla
  }

  try {
    const res = await fetchWithTimeout(
      'https://valhalla1.openstreetmap.de/route',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locations: [
            { lat: from.lat, lon: from.lon },
            { lat: to.lat, lon: to.lon },
          ],
          costing: 'bicycle',
          units: 'miles',
        }),
      },
      2800
    );
    if (res.ok) {
      const data = await res.json();
      if (data.trip?.summary?.length) {
        const miles = +data.trip.summary.length.toFixed(2);
        writeRouteCache(cKey, miles);
        return { miles, exact: true, source: 'Valhalla' };
      }
    }
  } catch {
    // Fall through to straight-line estimate
  }

  return {
    miles: +(straightMiles(from.lat, from.lon, to.lat, to.lon) * 1.35).toFixed(2),
    exact: false,
    source: 'Est',
  };
}

export async function geocodeLowestoft(query: string): Promise<StreetPoint | null> {
  const clean = query
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [k, v] of Object.entries(LOCAL_STREETS)) {
    if (clean.includes(k)) return v;
  }

  const pcMatch = clean.match(/\b(nr\d{1,2}\s*\d[a-z]{2})\b/i);
  if (pcMatch) {
    try {
      const res = await fetchWithTimeout(
        `https://api.postcodes.io/postcodes/${encodeURIComponent(pcMatch[1].replace(/\s+/g, ''))}`,
        {},
        1800
      );
      if (res.ok) {
        const data = await res.json();
        if (data.result) {
          return {
            lat: data.result.latitude,
            lon: data.result.longitude,
            label: pcMatch[1].toUpperCase(),
          };
        }
      }
    } catch {
      // Fall through to Nominatim
    }
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=gb&viewbox=1.66,52.56,1.79,52.40&bounded=1&limit=3&q=${encodeURIComponent(clean + ' Lowestoft')}`;
    const res = await fetchWithTimeout(url, {}, 2000);
    if (res.ok) {
      const arr = await res.json();
      if (arr?.[0]) {
        const lat = parseFloat(arr[0].lat);
        const lon = parseFloat(arr[0].lon);
        if (straightMiles(lat, lon, LOWESTOFT_CENTER.lat, LOWESTOFT_CENTER.lon) <= 8) {
          return {
            lat,
            lon,
            label: String(arr[0].display_name || clean).split(',')[0],
          };
        }
      }
    }
  } catch {
    // Unable to geocode online
  }

  return null;
}

export async function runApiDiagnostics(params: {
  hasSpeech: boolean;
  userGPS: LatLon | null;
  gpsWanted: boolean;
  selectedHub: HubKey;
}): Promise<string> {
  const out: string[] = [];
  out.push(`Speech Mic: ${params.hasSpeech ? 'Supported' : 'Not supported in this browser'}`);
  out.push(
    `GPS Lock: ${
      params.userGPS
        ? `${params.userGPS.lat.toFixed(4)}, ${params.userGPS.lon.toFixed(4)}`
        : params.gpsWanted
          ? 'Waiting for GPS signal'
          : `OFF (Using ${params.selectedHub})`
    }`
  );

  try {
    const r = await fetchWithTimeout('https://api.postcodes.io/postcodes/NR330FD', {}, 2500);
    out.push(`Postcodes.io: ${r.ok ? 'OK' : `HTTP ${r.status}`}`);
  } catch {
    out.push('Postcodes.io: Blocked or offline');
  }

  try {
    const r = await fetchWithTimeout(
      'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=Cambridge+Road+Lowestoft',
      {},
      2500
    );
    out.push(`Nominatim Streets: ${r.ok ? 'OK' : `HTTP ${r.status}`}`);
  } catch {
    out.push('Nominatim Streets: Blocked (local table active)');
  }

  const bike = await getCyclingMiles(LOCAL_STREETS['st margaret'], HUBS.kirkley);
  out.push(
    `Bike Router (${bike.source}): ${bike.exact ? `${bike.miles} mi` : `Fallback est ${bike.miles} mi`}`
  );

  return out.join('\n');
}
