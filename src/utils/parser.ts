import { DEFAULT_VENDOR, HUBS, VENDORS } from '../data/lowestoft';
import type { DatasetEntry, HubKey, LatLon, OfferSnapshot, PeakOverride, ReturnMode, RideSettings, Vendor, VerdictDisplay } from '../types';
import { geocodeLowestoft, getCyclingMiles, straightMiles } from './routing';

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isScheduledPeakWindow(date: Date = new Date()): boolean {
  const mins = date.getHours() * 60 + date.getMinutes();
  // 12:00–13:59 and 17:00–19:29 local time (locks off cleanly at 14:00 and 19:30)
  return (mins >= 720 && mins < 840) || (mins >= 1020 && mins < 1170);
}

export function isPeakTime(peakOverride: PeakOverride, date: Date = new Date()): boolean {
  // 12:00pm–2:00pm and 5:00pm–7:30pm always lock into peak hours automatically
  if (isScheduledPeakWindow(date)) return true;
  if (peakOverride === 'peak') return true;
  if (peakOverride === 'off') return false;
  return false;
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

/**
 * Fixes Android Chrome en-GB speech quirks where e.g. "£5.30" is transcribed as
 * "50030", "500 30", "530", or "£12.50" as "1250" / "120050".
 */
function normalizeSpokenPay(value: number): number {
  if (!Number.isFinite(value) || value < 100) return value;
  const intStr = String(Math.round(value));
  // e.g. 50030 -> 5.30, 120050 -> 12.50
  const hundredZeroMatch = intStr.match(/^([1-9]\d?)00(\d{2})$/);
  if (hundredZeroMatch) {
    return parseFloat(`${hundredZeroMatch[1]}.${hundredZeroMatch[2]}`);
  }
  // e.g. 530 -> 5.30, 500 -> 5.00, 1250 -> 12.50
  if (intStr.length === 3 || intStr.length === 4) {
    return +(value / 100).toFixed(2);
  }
  return value;
}

export function parseOfferTranscript(rawText: string): ParsedOfferInput {
  let text = wordsToNumbers(rawText);
  // Speech engines sometimes turn "£5.30" / "five pound thirty" into "5 hundred 30" or "500 30" or "5 00 30"
  text = text
    .replace(/\b(\d{1,2})\s+hundred\s+(?:and\s+)?(\d{1,2})\b/g, (_, p: string, c: string) => `${p}.${c.padStart(2, '0')}`)
    .replace(/\b([1-9]\d?)\s*00\s+(\d{2})\b/g, '$1.$2')
    .replace(/\b([1-9]\d?)00(\d{2})\b/g, '$1.$2');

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
      pay = normalizeSpokenPay(parseFloat(explicitPay[1]));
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
    // Android Chrome en-GB often hears "four ten" / "four fifty" as "for 10" / "for 50"
    const forHomophone = payText.match(
      /\bfor\s+(0[1-9]|[1-9]\d)(?!\s*(?:miles?|mi\b|mins?|minutes?|pounds?|quid|p\b|pence))\b/i
    );
    if (forHomophone) {
      pay = parseFloat(`4.${forHomophone[1]}`);
      workText = workText.replace(forHomophone[0], ' ').replace(/\s+/g, ' ').trim();
    } else {
      const pm =
        payText.match(/(\d{1,2})\s+(\d{2})\b/) ||
        payText.match(/(\d+\.\d{1,2})/) ||
        payText.match(/\b(\d{3,4})\b(?!\s*(?:miles?|mi\b|mins?|minutes?))/) ||
        payText.match(/\b(\d{1,2})\b/);

      if (pm) {
        if (pm[2] !== undefined) {
          const pence = pm[2].length === 1 ? `0${pm[2]}` : pm[2];
          pay = parseFloat(`${pm[1]}.${pence}`);
        } else {
          pay = normalizeSpokenPay(parseFloat(pm[1]));
        }
      }
    }
  }

  // Handle trailing pay spoken after the street without a £ sign (e.g. "McDonald's to Yarmouth Road 5.80", "530", or "for 10")
  if (pay === null && dropQuery) {
    const trailingFor = dropQuery.match(/^(.*?)\s+for\s+(0[1-9]|[1-9]\d)$/i);
    if (trailingFor && trailingFor[1].trim().length >= 2) {
      pay = parseFloat(`4.${trailingFor[2]}`);
      dropQuery = trailingFor[1].trim();
    } else {
      const trailingPay =
        dropQuery.match(/^(.*?)\s+(\d{1,2})\s+(\d{2})$/) ||
        dropQuery.match(/^(.*?)\s+(\d{1,2}\.\d{1,2})$/) ||
        dropQuery.match(/^(.*?)\s+(\d{3,4})$/);
      if (trailingPay && trailingPay[1].trim().length >= 2) {
        if (trailingPay[3] !== undefined) {
          pay = parseFloat(`${trailingPay[2]}.${trailingPay[3]}`);
        } else {
          pay = normalizeSpokenPay(parseFloat(trailingPay[2]));
        }
        dropQuery = trailingPay[1].trim();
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

export function resolveVendor(workText: string, fromPos: LatLon | null): Vendor {
  const isMcd = /\b(mcdonalds|mcdonald|maccies|maccy|mac\s*donalds?)\b/.test(workText);
  if (isMcd) {
    const byName = (name: string) => VENDORS.find((v) => v.name === name);
    // Match explicit branch keywords in any order, tolerating filler words & speech typos
    if (/leisure/.test(workText)) {
      const v = byName("McDonald's Leisure Way");
      if (v) return v;
    }
    if (/arbor|pakefield|bloodmoor/.test(workText)) {
      const v = byName("McDonald's Arbor Lane");
      if (v) return v;
    }
    if (/kirkley|kirkly|kirk\s*lee|\brise\b|horn\s*hill|asda/.test(workText)) {
      const v = byName("McDonald's Kirkley Rise");
      if (v) return v;
    }
    // London Road North permanently closed in 2021 — replaced by Kirkley Rise
    if (/town|london/.test(workText)) {
      const v = byName("McDonald's Kirkley Rise");
      if (v) return v;
    }

    if (fromPos) {
      const branches = VENDORS.filter(
        (v) => v.name.startsWith("McDonald's ") && v.lat !== null && v.lon !== null
      );
      if (branches.length) {
        return branches.reduce((best, cur) =>
          straightMiles(fromPos.lat, fromPos.lon, cur.lat!, cur.lon!) <
          straightMiles(fromPos.lat, fromPos.lon, best.lat!, best.lon!)
            ? cur
            : best
        );
      }
    }
  }

  const genericMorrisons =
    !workText.includes('tower') &&
    !workText.includes('north quay') &&
    /\bmorrisons\b/.test(workText);

  if (genericMorrisons && fromPos) {
    const branches = VENDORS.filter(
      (v) => v.name.startsWith('Morrisons ') && v.lat !== null && v.lon !== null
    );
    if (branches.length) {
      return branches.reduce((best, cur) =>
        straightMiles(fromPos.lat, fromPos.lon, cur.lat!, cur.lon!) <
        straightMiles(fromPos.lat, fromPos.lon, best.lat!, best.lon!)
          ? cur
          : best
      );
    }
  }

  for (const v of VENDORS) {
    if (v.keys.some((k) => workText.includes(k))) {
      return v;
    }
  }
  return DEFAULT_VENDOR;
}

export function getCalibratedWaitMins(
  vendor: Vendor,
  peak: boolean,
  dataset: DatasetEntry[] = [],
  avgSpeed = 12.0
): { waitMins: number; learned: boolean; samples: number } {
  const defaultWait = peak ? vendor.peakWait : vendor.offWait;
  const targetPeakLabel = peak ? 'Peak' : 'Off-Peak';
  const speed = avgSpeed > 0 ? avgSpeed : 12.0;
  const matching = dataset
    .filter(
      (r) =>
        r.vendor.toLowerCase() === vendor.name.toLowerCase() &&
        r.peak === targetPeakLabel &&
        typeof r.actualShopMins === 'number' &&
        r.actualShopMins > 0 &&
        r.actualShopMins <= 60
    )
    .slice(0, 12);

  if (matching.length < 3) {
    return { waitMins: defaultWait, learned: false, samples: matching.length };
  }

  // Subtract each ride's cycling approach time so we learn true counter wait without double-counting approach
  const avgCounterWait =
    matching.reduce((sum, r) => {
      const estAppMins = ((r.approachMi || 0) / speed) * 60;
      const counterWait = Math.max(1, (r.actualShopMins ?? 0) - estAppMins);
      return sum + counterWait;
    }, 0) / matching.length;
  // Blend rider's real history (70%) with baseline estimate (30%) for stability
  const blended = Math.max(2, Math.round(avgCounterWait * 0.7 + defaultWait * 0.3));
  return { waitMins: blended, learned: true, samples: matching.length };
}

function computeOfferResult(params: {
  vendor: Vendor;
  pay: number;
  approachMiles: number;
  appSource: string;
  appExact: boolean;
  offerMiles: number;
  offerMilesNote?: string;
  quotedMiles?: number;
  isStack?: boolean;
  jobExact: boolean;
  deadhead: number;
  endZoneText: string;
  dropLabel: string;
  peak: boolean;
  startSource: string;
  settings: RideSettings;
  dataset: DatasetEntry[];
}): { verdict: VerdictDisplay; offer: OfferSnapshot; spoken: string } {
  const {
    vendor,
    pay,
    approachMiles,
    appSource,
    appExact,
    offerMiles,
    offerMilesNote,
    quotedMiles,
    isStack = false,
    jobExact,
    deadhead,
    endZoneText,
    dropLabel,
    peak,
    startSource,
    settings,
    dataset,
  } = params;

  const { waitMins, learned: waitLearned, samples: waitSamples } = getCalibratedWaitMins(
    vendor,
    peak,
    dataset,
    settings.avgSpeed || 12.0
  );

  const speed = settings.avgSpeed || 12.0;
  const buffer = Number.isFinite(settings.bufferMins) ? settings.bufferMins : 4;
  const baseHourly = peak ? (settings.peakHourly || 13.5) : (settings.offPeakHourly || 12.0);
  const maxApproach = Number.isFinite(settings.maxApproach) ? settings.maxApproach : 1.5;
  const maxOfferMiles = Number.isFinite(settings.maxOfferMiles) ? settings.maxOfferMiles : 2.0;
  const minStackPay = Number.isFinite(settings.minStackPay) ? settings.minStackPay : 7.0;
  const checkMiles = quotedMiles ?? offerMiles;
  const stackExtraMins = isStack ? 6 : 0;

  // Always count full approach ride time, trimming only partial kitchen overlap
  const approachMins = (approachMiles / speed) * 60;
  const effectiveWait = approachMiles > 0.2 ? Math.max(2, waitMins - approachMins * 0.5) : waitMins;
  const deliveryRetMins = ((offerMiles + deadhead) / speed) * 60;
  const totalMins = Math.max(
    1,
    Math.round(approachMins + effectiveWait + deliveryRetMins + buffer + stackExtraMins)
  );

  const trueRate = (pay / totalMins) * 60;
  const quietFloor = Math.max(9.5, +(baseHourly - 2.0).toFixed(2));
  const minPayNeeded = (baseHourly * totalMins) / 60;

  let label: string;
  let tone: VerdictDisplay['tone'];
  let spoken: string;
  let flexNote = '';

  const hitPeakSuper = peak && vendor.type === 'supermarket';
  const hitShortStack = isStack && minStackPay > 0 && pay < minStackPay;
  const hitOverMiles = maxOfferMiles > 0 && checkMiles > maxOfferMiles + 0.001;
  const hitFarShop = maxApproach > 0 && approachMiles >= maxApproach - 0.001;

  if (hitPeakSuper) {
    label = 'NO-GO (PEAK)';
    tone = 'skip';
    spoken = `Skip! Peak time supermarket at ${vendor.name}.`;
  } else if (hitShortStack) {
    label = `SKIP (STACK < £${minStackPay.toFixed(0)})`;
    tone = 'skip';
    flexNote = ` · Stack needs £${minStackPay.toFixed(2)}+`;
    spoken = `Skip stack under ${minStackPay.toFixed(0)} pounds.`;
  } else if (hitOverMiles) {
    label = `SKIP (> ${maxOfferMiles.toFixed(1)} mi)`;
    tone = 'skip';
    flexNote = ` · Over ${maxOfferMiles.toFixed(1)} mi cap`;
    spoken = `Skip! ${checkMiles.toFixed(1)} miles is over your ${maxOfferMiles.toFixed(1)} mile limit.`;
  } else if (hitFarShop) {
    label = 'SKIP (FAR SHOP)';
    tone = 'skip';
    flexNote = ` · ${approachMiles.toFixed(1)} mi to shop (≥ ${maxApproach.toFixed(1)})`;
    spoken = `Skip! ${approachMiles.toFixed(1)} miles to shop is too far.`;
  } else if (trueRate >= baseHourly) {
    label = 'TAKE IT';
    tone = 'take';
    spoken = `Take it. ${trueRate.toFixed(2)} an hour. ${approachMiles} to shop, ${offerMiles} job, ${totalMins} minutes total.`;
  } else if (trueRate >= quietFloor) {
    label = 'IF QUIET';
    tone = 'borderline';
    flexNote = ` · Quiet filler (min £${quietFloor.toFixed(2)}/hr)`;
    spoken = `Take if quiet. ${trueRate.toFixed(2)} an hour, ${totalMins} minutes total.`;
  } else {
    label = 'SKIP';
    tone = 'skip';
    spoken = `Skip. Only ${trueRate.toFixed(2)} an hour for ${totalMins} minutes. Need ${minPayNeeded.toFixed(2)}.`;
  }

  const routeSourceTag = appExact || jobExact ? 'Road' : 'Est';

  const offer: OfferSnapshot = {
    vendorName: vendor.name,
    pay,
    approachMiles,
    offerMiles,
    deadhead,
    estMins: totalMins,
    estHourly: trueRate,
    isPeak: peak,
    dropLabel,
  };

  const waitNote = waitLearned ? `learned from ${waitSamples}` : 'est';
  const offerMins = (offerMiles / speed) * 60;
  const returnMins = (deadhead / speed) * 60;
  const overlapTrimmed = approachMiles > 0.2 && effectiveWait < waitMins;
  const fmtMins = (m: number) => `${m.toFixed(1).replace(/\.0$/, '')}m`;
  const floorLabel = `Target (If quiet £${quietFloor.toFixed(2)}+)`;
  const hardSkip = hitPeakSuper || hitShortStack || hitOverMiles || hitFarShop;
  const floorHighlight: 'good' | 'warn' | 'bad' = hardSkip
    ? 'bad'
    : trueRate >= baseHourly
      ? 'good'
      : trueRate >= quietFloor
        ? 'warn'
        : 'bad';

  // Warn on known slow shops (e.g. Burger King) or any shop whose collected waits stay >= 12m on arrival
  const isKnownSlow = vendor.type === 'always_slow';
  const isLearnedSlow = waitLearned && waitMins >= 12;
  let warning: string | undefined;
  if ((isKnownSlow || isLearnedSlow) && effectiveWait >= 12) {
    warning = isKnownSlow
      ? `Slow wait: ${vendor.name} usually 15m+ (~${Math.round(effectiveWait)}m left on arrival)`
      : `Slow wait flagged from ${waitSamples} rides (~${Math.round(effectiveWait)}m left on arrival)`;
    if (tone !== 'skip') {
      spoken = `${spoken} Heads up, long wait of about ${Math.round(effectiveWait)} minutes.`;
    }
  }

  return {
    verdict: {
      tone,
      label,
      rate: `£${trueRate.toFixed(2)}/hr`,
      reason: `${vendor.name} (~${Math.round(effectiveWait)}m wait, ${waitNote})${flexNote} · ${Math.round(approachMins)}m to shop · Min £${minPayNeeded.toFixed(2)}`,
      payText: `£${pay.toFixed(2)} (${startSource})`,
      milesText: `${routeSourceTag} · ${approachMiles} + ${offerMiles} + ${deadhead} mi`,
      timeText: `${totalMins} mins`,
      endZoneText,
      canLog: true,
      warning,
      breakdown: [
        { label: 'Offer pay', value: `£${pay.toFixed(2)}` },
        { label: `To shop (${approachMiles} mi · ${appSource} @ ${speed} mph)`, value: fmtMins(approachMins) },
        {
          label: `Counter wait (${waitNote}${overlapTrimmed ? `, from ${waitMins}m` : ''})`,
          value: fmtMins(effectiveWait),
        },
        {
          label: `Drop ride (${offerMilesNote || `${offerMiles} mi`} @ ${speed} mph)`,
          value: fmtMins(offerMins),
        },
        { label: `Return hub (${deadhead} mi)`, value: fmtMins(returnMins) },
        {
          label: isStack ? 'Lock + 2nd drop stack buffer' : 'Lock + drop buffer',
          value: fmtMins(buffer + stackExtraMins),
        },
        { label: 'Total time (rounded)', value: `${totalMins}m`, highlight: 'total' },
        {
          label: `£${pay.toFixed(2)} ÷ ${totalMins}m × 60`,
          value: `£${trueRate.toFixed(2)}/hr`,
          highlight: floorHighlight,
        },
        {
          label: floorLabel,
          value: `£${baseHourly.toFixed(2)}/hr · min £${minPayNeeded.toFixed(2)}`,
        },
      ],
    },
    offer,
    spoken,
  };
}

export function evaluateQuickOffer(params: {
  pay: number;
  vendor: Vendor;
  offerMiles: number;
  approachMiles: number;
  appSource: string;
  appExact: boolean;
  peak: boolean;
  startSource: string;
  returnMode: ReturnMode;
  settings: RideSettings;
  dataset?: DatasetEntry[];
  isStack?: boolean;
}): { verdict: VerdictDisplay; offer: OfferSnapshot; spoken: string } {
  const {
    pay,
    vendor,
    offerMiles,
    approachMiles,
    appSource,
    appExact,
    peak,
    startSource,
    returnMode,
    settings,
    dataset = [],
    isStack = false,
  } = params;

  const factor = Number.isFinite(settings.roadFactor) && settings.roadFactor >= 1
    ? settings.roadFactor
    : 1;
  const roadMiles = +(offerMiles * factor).toFixed(2);
  const pctPad = Math.round((factor - 1) * 100);
  const offerMilesNote =
    factor > 1.001
      ? `${offerMiles.toFixed(1)} → ${roadMiles} mi (+${pctPad}%)`
      : `${roadMiles} mi`;

  const trigger = Number.isFinite(settings.returnTrigger) ? settings.returnTrigger : 2.5;
  const retPen = Number.isFinite(settings.defaultDeadhead) ? settings.defaultDeadhead : 1.0;

  let deadhead = 0;
  let endZoneText = `Rule (${roadMiles >= trigger ? `+${retPen} mi` : '0 mi'})`;
  if (returnMode === 'forceOut') {
    deadhead = retPen;
    endZoneText = `Forced +${retPen} mi`;
  } else if (returnMode === 'forceIn') {
    deadhead = 0;
    endZoneText = 'Forced 0 mi';
  } else {
    deadhead = roadMiles >= trigger ? retPen : 0;
  }

  return computeOfferResult({
    vendor,
    pay,
    approachMiles,
    appSource,
    appExact,
    offerMiles: roadMiles,
    offerMilesNote,
    quotedMiles: offerMiles,
    isStack,
    jobExact: false,
    deadhead,
    endZoneText,
    dropLabel: '',
    peak,
    startSource,
    settings,
    dataset,
  });
}

export async function evaluateOffer(params: {
  parsed: ParsedOfferInput;
  peak: boolean;
  fromPos: LatLon | null;
  startSource: string;
  returnMode: ReturnMode;
  settings: RideSettings;
  dataset?: DatasetEntry[];
}): Promise<{ verdict: VerdictDisplay; offer: OfferSnapshot | null; spoken: string }> {
  const { parsed, peak, fromPos, startSource, returnMode, settings, dataset = [] } = params;

  if (!parsed.pay || (!parsed.spokenMiles && !parsed.dropQuery)) {
    return {
      verdict: {
        tone: 'idle',
        label: 'RETRY',
        rate: `£${(peak ? settings.peakHourly : settings.offPeakHourly).toFixed(2)}+`,
        reason: "Say: Pay + Shop + 'to Street' (or miles).",
        payText: '—',
        milesText: '—',
        timeText: '—',
        endZoneText: '—',
        canLog: false,
      },
      offer: null,
      spoken: 'Need pay and either street or miles.',
    };
  }

  const vendor = resolveVendor(parsed.workText, fromPos);

  const [appRes, dropGeo] = await Promise.all([
    vendor.lat !== null && vendor.lon !== null && fromPos
      ? getCyclingMiles(fromPos, { lat: vendor.lat, lon: vendor.lon })
      : Promise.resolve({ miles: 0, exact: false, source: 'Off' }),
    parsed.dropQuery ? geocodeLowestoft(parsed.dropQuery) : Promise.resolve(null),
  ]);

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
        rate: `£${(peak ? settings.peakHourly : settings.offPeakHourly).toFixed(2)}+`,
        reason: `Couldn't locate "${parsed.dropQuery}". Try adding miles (e.g. 1.7 miles).`,
        payText: `£${parsed.pay.toFixed(2)} (${startSource})`,
        milesText: '—',
        timeText: '—',
        endZoneText: '—',
        canLog: false,
      },
      offer: null,
      spoken: 'Street not found. Say miles as well.',
    };
  }

  const trigger = Number.isFinite(settings.returnTrigger) ? settings.returnTrigger : 2.5;
  const retPen = Number.isFinite(settings.defaultDeadhead) ? settings.defaultDeadhead : 1.0;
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

  return computeOfferResult({
    vendor,
    pay: parsed.pay,
    approachMiles: appRes.miles,
    appSource: appRes.source,
    appExact: appRes.exact,
    offerMiles,
    jobExact,
    deadhead,
    endZoneText,
    dropLabel: dropGeo ? dropGeo.label : parsed.dropQuery || '',
    peak,
    startSource,
    settings,
    dataset,
  });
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
