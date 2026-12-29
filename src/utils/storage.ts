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
  return localStorage.getItem('rs_gps') === '1';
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
    minHourly: readNum('minHourly'),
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
