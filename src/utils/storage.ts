import { DEFAULT_SETTINGS } from '../data/lowestoft';
import type { ActiveJob, DatasetEntry, HubKey, RideSettings, ShiftStats } from '../types';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadDataset(): DatasetEntry[] {
  const data = readJson<DatasetEntry[]>('rs_dataset', []);
  return Array.isArray(data) ? data : [];
}

export function saveDataset(dataset: DatasetEntry[]): void {
  try {
    localStorage.setItem('rs_dataset', JSON.stringify(dataset));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadShift(): ShiftStats {
  return readJson<ShiftStats>('rs_shift', { earned: 0, jobs: 0, start: null });
}

export function saveShift(shift: ShiftStats): void {
  try {
    localStorage.setItem('rs_shift', JSON.stringify(shift));
  } catch {
    // Ignore
  }
}

export function loadActiveJob(): ActiveJob | null {
  return readJson<ActiveJob | null>('rs_active', null);
}

export function saveActiveJob(job: ActiveJob | null): void {
  try {
    if (job) localStorage.setItem('rs_active', JSON.stringify(job));
    else localStorage.removeItem('rs_active');
  } catch {
    // Ignore
  }
}

export function loadHub(): HubKey {
  const val = localStorage.getItem('rs_hub');
  if (val === 'none' || val === 'town' || val === 'kirkley' || val === 'northquay' || val === 'tower' || val === 'leisure' || val === 'oulton') {
    return val;
  }
  return 'town';
}

export function saveHub(hub: HubKey): void {
  try {
    localStorage.setItem('rs_hub', hub);
  } catch {
    // Ignore
  }
}

export function loadGpsWanted(): boolean {
  return localStorage.getItem('rs_gps') !== '0';
}

export function saveGpsWanted(wanted: boolean): void {
  try {
    localStorage.setItem('rs_gps', wanted ? '1' : '0');
  } catch {
    // Ignore
  }
}

export function loadSettings(): RideSettings {
  const readNum = (key: keyof RideSettings): number => {
    const raw = localStorage.getItem(`rs_${key}`);
    const parsed = raw !== null ? parseFloat(raw) : NaN;
    return Number.isFinite(parsed) ? parsed : DEFAULT_SETTINGS[key];
  };

  return {
    offPeakHourly: readNum('offPeakHourly'),
    peakHourly: readNum('peakHourly'),
    maxApproach: readNum('maxApproach'),
    returnTrigger: readNum('returnTrigger'),
    defaultDeadhead: readNum('defaultDeadhead'),
    avgSpeed: readNum('avgSpeed'),
    bufferMins: readNum('bufferMins'),
  };
}

export function saveSetting<K extends keyof RideSettings>(key: K, value: RideSettings[K]): void {
  try {
    localStorage.setItem(`rs_${key}`, String(value));
  } catch {
    // Ignore
  }
}

export function exportDatasetCsv(dataset: DatasetEntry[]): void {
  const cols: (keyof DatasetEntry)[] = [
    'date',
    'year',
    'month',
    'day',
    'hour',
    'peak',
    'vendor',
    'pay',
    'approachMi',
    'offerMi',
    'returnMi',
    'totalMi',
    'estMins',
    'actualShopMins',
    'actualTotalMins',
    'estHourly',
    'actualHourly',
    'customerArea',
  ];

  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [
    cols.join(','),
    ...dataset.map((row) => cols.map((col) => esc(row[col])).join(',')),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `ridesense-lowestoft-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}

export function parseDatasetCsv(csvText: string): DatasetEntry[] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const header = parseCsvLine(lines[0]).map((h) => h.trim());
  const idx = (name: string) => header.indexOf(name);

  const entries: DatasetEntry[] = [];

  for (let i = 1; i < lines.length; i++) {
    const row = parseCsvLine(lines[i]);
    const get = (name: string) => {
      const k = idx(name);
      return k >= 0 ? (row[k] ?? '').trim() : '';
    };
    const num = (name: string, fallback = 0) => {
      const n = parseFloat(get(name));
      return Number.isFinite(n) ? n : fallback;
    };

    const date = get('date');
    const vendor = get('vendor');
    const pay = num('pay', NaN);
    if (!date || !vendor || !Number.isFinite(pay)) continue;

    const hour = Math.max(0, Math.min(23, Math.round(num('hour', 0))));
    const actualTotalMins = Math.max(1, Math.round(num('actualTotalMins', 1)));
    const shopRaw = get('actualShopMins');
    const actualShopMins = shopRaw !== '' && Number.isFinite(parseFloat(shopRaw))
      ? Math.max(1, Math.round(parseFloat(shopRaw)))
      : null;
    const peakRaw = get('peak');
    const iso = `${date}T${String(hour).padStart(2, '0')}:00:00.000Z`;
    const parsedTs = Date.parse(iso);
    const id = (Number.isFinite(parsedTs) ? parsedTs : 0) + i;

    entries.push({
      id,
      iso,
      date,
      year: Math.round(num('year', parseInt(date.slice(0, 4), 10) || 2026)),
      month: get('month') || 'Jan',
      day: get('day') || 'Mon',
      hour,
      peak: peakRaw === 'Peak' ? 'Peak' : 'Off-Peak',
      vendor,
      pay: +pay.toFixed(2),
      approachMi: num('approachMi'),
      offerMi: num('offerMi'),
      returnMi: num('returnMi'),
      totalMi: num('totalMi'),
      estMins: Math.round(num('estMins', actualTotalMins)),
      actualShopMins,
      actualTotalMins,
      estHourly: +num('estHourly', 0).toFixed(2),
      actualHourly: +num('actualHourly', (pay / actualTotalMins) * 60).toFixed(2),
      customerArea: get('customerArea'),
    });
  }

  return entries;
}

export function mergeDatasets(
  existing: DatasetEntry[],
  incoming: DatasetEntry[]
): { merged: DatasetEntry[]; added: number } {
  const sig = (r: DatasetEntry) =>
    `${r.date}|${r.hour}|${r.vendor.toLowerCase()}|${r.pay.toFixed(2)}|${r.actualTotalMins}|${r.customerArea.toLowerCase()}`;

  const seen = new Set(existing.map(sig));
  const fresh: DatasetEntry[] = [];
  for (const row of incoming) {
    const key = sig(row);
    if (!seen.has(key)) {
      seen.add(key);
      fresh.push(row);
    }
  }
  const merged = [...existing, ...fresh].sort((a, b) => b.iso.localeCompare(a.iso));
  return { merged, added: fresh.length };
}

