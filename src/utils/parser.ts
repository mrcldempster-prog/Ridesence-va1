import { DEFAULT_VENDOR, HUBS, VENDORS, bikeMapUrl } from '../data/lowestoft';
import type {
  HubKey,
  LatLon,
  OfferSnapshot,
  PeakOverride,
  ReturnMode,
  RideSettings,
  VerdictDisplay,
} from '../types';
import { geocodeLowestoft, getCyclingMiles, straightMiles } from './routing';

export function isPeakTime(peakOverride: PeakOverride): boolean {
  if (peakOverride === 'peak') return true;
  if (peakOverride === 'off') return false;
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  return (mins >= 720 && mins <= 840) || (mins >= 1020 && mins <= 1170);
}

export function wordsToNumbers(str: string): string {
  const map: Record<string, number> = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
    ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
    seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
    sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  };

  let s = str
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[,]/g, ' ')
    .replace(/\ba mile and a half\b/g, '1.5 miles')
    .replace(/\bhalf a mile\b/g, '0.5 miles')
    .replace(/\bpoint\b/g, '.');

  s = s.replace(
    /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\s+(one|two|three|four|five|six|seven|eight|nine)\b/g,
    (_, a: string, b: string) => String(map[a] + map[b])
  );

  Object.keys(map).forEach((w) => {
    s = s.replace(new RegExp(`\\b${w}\\b`, 'g'), String(map[w]));
  });

  s = s
    .replace(/(\d+)\s+and\s+a\s+half/g, (_, n: string) => `${n}.5`)
    .replace(/(\d)\s*\.\s*(\d)\s+(\d)\b/g, '$1.$2$3')
    .replace(/(\d)\s*\.\s*(\d)/g, '$1.$2');

  return s
    .replace(/\b(\d{1,2})\s+(?:oh|o)\s+(\d)\b/g, '$1.0$2')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ParsedOfferInput {
  pay: number | null;
  spokenMiles: number | null;
  dropQuery: string | null;
  workText: string;
}

export function parseOfferTranscript(rawText: string): ParsedOfferInput {
  const text = wordsToNumbers(rawText);
  let spokenMiles: number | null = null;
  let workText = text;

  const mileMatch = workText.match(/(\d+(?:\.\d+)?)\s*(?:miles?|mi\b)/);
  if (mileMatch) {
    spokenMiles = parseFloat(mileMatch[1]);
    workText = workText.replace(mileMatch[0], ' ');
  }

  // Extract pay first when explicitly marked with £ or pounds/quid so trailing pay doesn't break 'to <street>'
  let pay: number | null = null;
  const explicitPay =
    workText.match(/£\s*(\d{1,2})\s+(\d{2})\b/) ||
    workText.match(/£\s*(\d+(?:\.\d{1,2})?)/) ||
    workText.match(/(\d+)\s*(?:pounds?|quid)(?:\s+(?:and\s+)?(\d{1,2})(?:\s*(?:pence|p\b))?)?/);

  if (explicitPay) {
    if (explicitPay[2] !== undefined) {
      const pence = explicitPay[2].length === 1 ? `0${explicitPay[2]}` : explicitPay[2];
      pay = parseFloat(`${explicitPay[1]}.${pence}`);
    } else {
      pay = parseFloat(explicitPay[1]);
    }
    workText = workText.replace(explicitPay[0], ' ').replace(/\s+/g, ' ').trim();
  }

  let dropQuery: string | null = null;
  const lastTo =
    workText.match(/^(.*)\b(?:to|towards|too)\s+([a-z0-9\s.-]{2,45})$/i) ||
    workText.match(/^(.*)\b2\s+([a-z]{3,}(?:\s+[a-z0-9-]{2,}){0,4})$/i);
  if (lastTo) {
    dropQuery = lastTo[2].trim();
    workText = lastTo[1].trim();
  }

  if (pay === null) {
    const payText = workText.replace(/\b(\d{1,2}):(\d{2})\b/g, '$1.$2');
    const pm =
      payText.match(/(\d{1,2})\s+(\d{2})\b/) ||
      payText.match(/(\d+\.\d{1,2})/) ||
      payText.match(/\b(\d{1,2})\b/);

    if (pm) {
      if (pm[2] !== undefined) {
        const pence = pm[2].length === 1 ? `0${pm[2]}` : pm[2];
        pay = parseFloat(`${pm[1]}.${pence}`);
      } else {
        pay = parseFloat(pm[1]);
      }
    }
  }

  return { pay, spokenMiles, dropQuery, workText };
}

export function speakText(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-GB';
  utterance.rate = 1.08;
  window.speechSynthesis.speak(utterance);
}

export async function evaluateOffer(params: {
  parsed: ParsedOfferInput;
  peak: boolean;
  fromPos: LatLon | null;
  startSource: string;
  returnMode: ReturnMode;
  settings: RideSettings;
}): Promise<{ verdict: VerdictDisplay; offer: OfferSnapshot | null; spoken: string }> {
  const { parsed, peak, fromPos, startSource, returnMode, settings } = params;

  if (!parsed.pay || (!parsed.spokenMiles && !parsed.dropQuery)) {
    return {
      verdict: {
        tone: 'idle',
        label: 'RETRY',
        rate: `£${settings.minHourly.toFixed(2)}+`,
        reason: "Say: Pay + Shop + 'to Street' (or miles).",
        payText: '—',
        milesText: '—',
        timeText: '—',
        endZoneText: '—',
        showAccept: false,
        acceptUrl: '#',
      },
      offer: null,
      spoken: 'Need pay and either street or miles.',
    };
  }

  let vendor = DEFAULT_VENDOR;
  for (const v of VENDORS) {
    if (v.keys.some((k) => parsed.workText.includes(k))) {
      vendor = v;
      break;
    }
  }

  const waitMins = peak ? vendor.peakWait : vendor.offWait;

  const [appRes, dropGeo] = await Promise.all([
    vendor.lat !== null && vendor.lon !== null && fromPos
      ? getCyclingMiles(fromPos, { lat: vendor.lat, lon: vendor.lon })
      : Promise.resolve({ miles: 0, exact: false, source: 'Off' }),
    parsed.dropQuery ? geocodeLowestoft(parsed.dropQuery) : Promise.resolve(null),
  ]);

  const approachMiles = appRes.miles;
  let offerMiles = parsed.spokenMiles;
  let jobExact = false;

  if (dropGeo && vendor.lat !== null && vendor.lon !== null) {
    const jobRes = await getCyclingMiles({ lat: vendor.lat, lon: vendor.lon }, dropGeo);
    jobExact = jobRes.exact;
    offerMiles = parsed.spokenMiles ? Math.max(parsed.spokenMiles, jobRes.miles) : jobRes.miles;
  }

  if (!offerMiles) {
    return {
      verdict: {
        tone: 'idle',
        label: 'RETRY',
        rate: `£${settings.minHourly.toFixed(2)}+`,
        reason: `Couldn't locate "${parsed.dropQuery}". Try adding miles (e.g. 1.7 miles).`,
        payText: `£${parsed.pay.toFixed(2)} (${startSource})`,
        milesText: '—',
        timeText: '—',
        endZoneText: '—',
        showAccept: false,
        acceptUrl: '#',
      },
      offer: null,
      spoken: 'Street not found. Say miles as well.',
    };
  }

  const trigger = settings.returnTrigger || 2.5;
  const retPen = settings.defaultDeadhead || 1.0;
  let deadhead = 0;
  let endZoneText = `Rule (${offerMiles >= trigger ? `+${retPen} mi` : '0 mi'})`;

  if (returnMode === 'forceOut') {
    deadhead = retPen;
    endZoneText = `Forced +${retPen} mi`;
  } else if (returnMode === 'forceIn') {
    deadhead = 0;
    endZoneText = 'Forced 0 mi';
  } else if (dropGeo) {
    let nearestHub = HUBS.town;
    let minHubDist = 99;
    for (const h of Object.values(HUBS)) {
      const d = straightMiles(dropGeo.lat, dropGeo.lon, h.lat, h.lon);
      if (d < minHubDist) {
        minHubDist = d;
        nearestHub = h;
      }
    }
    if (minHubDist <= 0.75) {
      deadhead = 0;
      endZoneText = `${dropGeo.label} (In ${nearestHub.name})`;
    } else {
      const retRes = await getCyclingMiles(dropGeo, nearestHub);
      deadhead = retRes.miles;
      endZoneText = `${dropGeo.label} (+${deadhead} mi to ${nearestHub.name})`;
    }
  } else {
    deadhead = offerMiles >= trigger ? retPen : 0;
  }

  const speed = settings.avgSpeed || 12.0;
  const buffer = Number.isFinite(settings.bufferMins) ? settings.bufferMins : 4;
  const minHourly = settings.minHourly || 12.71;
  const maxApproach = settings.maxApproach || 1.5;

  // Always count full approach ride time, trimming only partial kitchen overlap
  const approachMins = (approachMiles / speed) * 60;
  const effectiveWait = approachMiles > 0.2 ? Math.max(2, waitMins - approachMins * 0.5) : waitMins;
  const deliveryRetMins = ((offerMiles + deadhead) / speed) * 60;
  const totalMins = Math.max(1, Math.round(approachMins + effectiveWait + deliveryRetMins + buffer));

  const trueRate = (parsed.pay / totalMins) * 60;
  const minPayNeeded = (minHourly * totalMins) / 60;
  const longAppNote = approachMiles > maxApproach ? ` · Long approach (${approachMiles} mi)` : '';

  let label: string;
  let tone: VerdictDisplay['tone'];
  let spoken: string;

  if (peak && vendor.type === 'supermarket') {
    label = 'NO-GO (PEAK)';
    tone = 'skip';
    spoken = `Skip! Peak time supermarket at ${vendor.name}.`;
  } else if (trueRate >= minHourly * 1.12) {
    label = 'TAKE IT';
    tone = 'take';
    spoken = `Take it. ${trueRate.toFixed(2)} an hour. ${approachMiles} to shop, ${offerMiles} job, ${totalMins} minutes total.`;
  } else if (trueRate >= minHourly) {
    label = 'BORDERLINE';
    tone = 'borderline';
    spoken = `Borderline. ${trueRate.toFixed(2)} an hour. ${totalMins} minutes total.`;
  } else {
    label = 'SKIP';
    tone = 'skip';
    spoken = `Skip. Only ${trueRate.toFixed(2)} an hour for ${totalMins} minutes. Need ${minPayNeeded.toFixed(2)}.`;
  }

  const routeSourceTag = appRes.exact || jobExact ? 'Road' : 'Est';

  const offer: OfferSnapshot = {
    vendorName: vendor.name,
    pay: parsed.pay,
    mapDest: vendor.mapDest,
    approachMiles,
    offerMiles,
    deadhead,
    estMins: totalMins,
    estHourly: trueRate,
    isPeak: peak,
    dropLabel: dropGeo ? dropGeo.label : parsed.dropQuery || '',
  };

  return {
    verdict: {
      tone,
      label,
      rate: `£${trueRate.toFixed(2)}/hr`,
      reason: `${vendor.name} (~${Math.round(effectiveWait)}m counter wait)${longAppNote} · ${Math.round(approachMins)}m to shop · Min £${minPayNeeded.toFixed(2)}`,
      payText: `£${parsed.pay.toFixed(2)} (${startSource})`,
      milesText: `${routeSourceTag} · ${approachMiles} + ${offerMiles} + ${deadhead} mi`,
      timeText: `${totalMins} mins`,
      endZoneText,
      showAccept: true,
      acceptUrl: bikeMapUrl(vendor.mapDest),
    },
    offer,
    spoken,
  };
}

export function getNearestHubKey(pos: LatLon): Exclude<HubKey, 'none'> {
  let best: Exclude<HubKey, 'none'> = 'town';
  let minDist = 99;
  for (const [key, hub] of Object.entries(HUBS) as [Exclude<HubKey, 'none'>, { name: string; lat: number; lon: number }][]) {
    const d = straightMiles(pos.lat, pos.lon, hub.lat, hub.lon);
    if (d < minDist) {
      minDist = d;
      best = key;
    }
  }
  return best;
}
