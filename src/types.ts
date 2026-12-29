export interface LatLon {
  lat: number;
  lon: number;
}

export type HubKey = 'none' | 'town' | 'kirkley' | 'northquay' | 'tower' | 'leisure' | 'oulton';

export interface Hub extends LatLon {
  name: string;
}

export interface StreetPoint extends LatLon {
  label: string;
}

export type VendorType = 'always_slow' | 'supermarket' | 'fastfood' | 'quick' | 'normal';

export interface Vendor {
  keys: string[];
  name: string;
  lat: number | null;
  lon: number | null;
  offWait: number;
  peakWait: number;
  type: VendorType;
  mapDest: string;
}

export type ReturnMode = 'auto' | 'forceOut' | 'forceIn';
export type PeakOverride = 'auto' | 'peak' | 'off';
export type SpeechTarget = 'offer' | 'customer';
export type VerdictTone = 'idle' | 'routing' | 'take' | 'borderline' | 'skip';

export interface RideSettings {
  offPeakHourly: number;
  peakHourly: number;
  maxApproach: number;
  returnTrigger: number;
  defaultDeadhead: number;
  avgSpeed: number;
  bufferMins: number;
}

export interface ShiftStats {
  earned: number;
  jobs: number;
  start: number | null;
}

export interface OfferSnapshot {
  vendorName: string;
  pay: number;
  mapDest: string;
  approachMiles: number;
  offerMiles: number;
  deadhead: number;
  estMins: number;
  estHourly: number;
  isPeak: boolean;
  dropLabel: string;
}

export interface ActiveJob extends OfferSnapshot {
  startedAt: number;
  pickedUpAt: number | null;
  custAddr: string;
}

export interface DatasetEntry {
  id: number;
  iso: string;
  date: string;
  year: number;
  month: string;
  day: string;
  hour: number;
  peak: 'Peak' | 'Off-Peak';
  vendor: string;
  pay: number;
  approachMi: number;
  offerMi: number;
  returnMi: number;
  totalMi: number;
  estMins: number;
  actualShopMins: number | null;
  actualTotalMins: number;
  estHourly: number;
  actualHourly: number;
  customerArea: string;
}

export interface VerdictBreakdownRow {
  label: string;
  value: string;
  highlight?: 'good' | 'warn' | 'bad' | 'total';
}

export interface VerdictDisplay {
  tone: VerdictTone;
  label: string;
  rate: string;
  reason: string;
  payText: string;
  milesText: string;
  timeText: string;
  endZoneText: string;
  showAccept: boolean;
  acceptUrl: string;
  breakdown?: VerdictBreakdownRow[];
  warning?: string;
}

export interface RouteResult {
  miles: number;
  exact: boolean;
  source: string;
}
