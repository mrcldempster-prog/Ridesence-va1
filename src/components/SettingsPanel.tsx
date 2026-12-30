import { Play, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { HUB_BUTTONS } from '../data/lowestoft';
import type { HubKey, ReturnMode, RideSettings } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsPanelProps {
  selectedHub: HubKey;
  onSelectHub: (hub: HubKey) => void;
  gpsStatus: 'off' | 'locating' | 'on' | 'denied';
  hubOverridden: boolean;
  onClearHubOverride: () => void;
  nearestHubName: string;
  returnMode: ReturnMode;
  onSelectReturnMode: (mode: ReturnMode) => void;
  settings: RideSettings;
  onUpdateSetting: <K extends keyof RideSettings>(key: K, value: RideSettings[K]) => void;
  manualText: string;
  onManualTextChange: (value: string) => void;
  onRunManualTest: () => void;
  diagText: string | null;
  diagLoading: boolean;
  onRunDiagnostics: () => void;
  showAdvanced: boolean;
}

const SETTING_FIELDS: {
  key: keyof RideSettings;
  label: string;
  step: string;
  min: number;
  fullWidth?: boolean;
}[] = [
  { key: 'offPeakHourly', label: 'Off-peak floor (£/hr)', step: '0.10', min: 1 },
  { key: 'peakHourly', label: 'Peak floor (£/hr)', step: '0.10', min: 1 },
  { key: 'maxApproach', label: 'Max to shop (mi ≥)', step: '0.1', min: 0 },
  { key: 'avgSpeed', label: 'E-bike speed (mph)', step: '0.5', min: 1 },
  { key: 'returnTrigger', label: 'Fallback trigger (mi ≥)', step: '0.1', min: 0.1 },
  { key: 'defaultDeadhead', label: 'Fallback return (mi)', step: '0.1', min: 0 },
  { key: 'bufferMins', label: 'Lock + drop buffer (mins)', step: '1', min: 0 },
  { key: 'roadFactor', label: 'App miles → road (×)', step: '0.05', min: 1 },
  { key: 'maxOfferMiles', label: 'Max job miles (app)', step: '0.1', min: 0 },
  { key: 'minStackPay', label: 'Min stack pay (£)', step: '0.5', min: 0 },
];

export function SettingsPanel({
  selectedHub,
  onSelectHub,
  gpsStatus,
  hubOverridden,
  onClearHubOverride,
  nearestHubName,
  returnMode,
  onSelectReturnMode,
  settings,
  onUpdateSetting,
  manualText,
  onManualTextChange,
  onRunManualTest,
  diagText,
  diagLoading,
  onRunDiagnostics,
  showAdvanced,
}: SettingsPanelProps) {
  const [showManualHubs, setShowManualHubs] = useState(false);
  const [drafts, setDrafts] = useState<Record<keyof RideSettings, string>>(() => ({
    offPeakHourly: String(settings.offPeakHourly),
    peakHourly: String(settings.peakHourly),
    maxApproach: String(settings.maxApproach),
    returnTrigger: String(settings.returnTrigger),
    defaultDeadhead: String(settings.defaultDeadhead),
    avgSpeed: String(settings.avgSpeed),
    bufferMins: String(settings.bufferMins),
    roadFactor: String(settings.roadFactor),
    maxOfferMiles: String(settings.maxOfferMiles),
    minStackPay: String(settings.minStackPay),
  }));

  useEffect(() => {
    setDrafts({
      offPeakHourly: String(settings.offPeakHourly),
      peakHourly: String(settings.peakHourly),
      maxApproach: String(settings.maxApproach),
      returnTrigger: String(settings.returnTrigger),
      defaultDeadhead: String(settings.defaultDeadhead),
      avgSpeed: String(settings.avgSpeed),
      bufferMins: String(settings.bufferMins),
      roadFactor: String(settings.roadFactor),
      maxOfferMiles: String(settings.maxOfferMiles),
      minStackPay: String(settings.minStackPay),
    });
  }, [
    settings.offPeakHourly,
    settings.peakHourly,
    settings.maxApproach,
    settings.returnTrigger,
    settings.defaultDeadhead,
    settings.avgSpeed,
    settings.bufferMins,
    settings.roadFactor,
    settings.maxOfferMiles,
    settings.minStackPay,
  ]);

  const gpsLocked = gpsStatus === 'on';

  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-2xl border border-[#2c3038] bg-[#1a1c20] p-4 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-medium text-zinc-300 min-w-0 truncate">
            {gpsLocked && hubOverridden ? (
              <>
                <span className="text-[#f59e0b] font-bold">Manual override</span>
                {' · '}
                <span>{nearestHubName}</span>
              </>
            ) : gpsLocked ? (
              <>
                <span className="text-[#38bdf8] font-bold">Live GPS</span>
                {' · '}
                <span>{nearestHubName}</span>
              </>
            ) : gpsStatus === 'locating' ? (
              'Locating GPS… pick area as backup'
            ) : (
              'Current area (manual)'
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {gpsLocked && hubOverridden && (
              <button
                type="button"
                onClick={() => {
                  onClearHubOverride();
                  setShowManualHubs(false);
                }}
                className="text-xs font-bold text-[#38bdf8] hover:text-sky-200 underline underline-offset-2 whitespace-nowrap cursor-pointer"
              >
                Back to live GPS
              </button>
            )}
            {gpsLocked && (
              <button
                type="button"
                onClick={() => setShowManualHubs((prev) => !prev)}
                className="text-xs font-bold text-zinc-300 hover:text-zinc-50 underline underline-offset-2 whitespace-nowrap cursor-pointer"
              >
                {showManualHubs ? 'Hide' : 'Override'}
              </button>
            )}
          </div>
        </div>

        {(!gpsLocked || showManualHubs) && (
          <div className="grid grid-cols-3 gap-1.5">
            {HUB_BUTTONS.map((btn) => {
              const active = selectedHub === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => onSelectHub(btn.key)}
                  className={`min-h-[44px] px-2 py-2 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    btn.key === 'none' ? 'col-span-3 ' : ''
                  }${
                    active
                      ? 'border-[#22c55e] bg-[#22c55e]/15 text-emerald-200'
                      : 'border-[#2c3038] bg-[#14161a] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section
        className={`rounded-2xl border border-[#2c3038] bg-[#1a1c20] p-4 flex-col gap-3 ${
          showAdvanced ? 'flex' : 'hidden lg:flex'
        }`}
      >
        <div>
          <div className="text-[11px] font-medium text-zinc-400 mb-1.5">
            Return ride override (auto by default)
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { key: 'auto' as const, label: 'Auto' },
              { key: 'forceOut' as const, label: 'Force +1 mi' },
              { key: 'forceIn' as const, label: 'Force 0 mi' },
            ].map((item) => {
              const active = returnMode === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectReturnMode(item.key)}
                  className={`min-h-[42px] px-2 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'border-[#38bdf8] bg-[#38bdf8]/15 text-zinc-50'
                      : 'border-[#2c3038] bg-[#14161a] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {SETTING_FIELDS.map((field) => (
            <label
              key={field.key}
              className={`block ${field.fullWidth ? 'col-span-2' : ''}`}
            >
              <span className="block text-[11px] font-medium text-zinc-400 mb-1">
                {field.label}
              </span>
              <input
                type="number"
                inputMode="decimal"
                min={field.min}
                step={field.step}
                value={drafts[field.key]}
                onChange={(e) => {
                  const raw = e.target.value;
                  setDrafts((prev) => ({ ...prev, [field.key]: raw }));
                  const val = parseFloat(raw);
                  if (Number.isFinite(val) && val >= field.min) {
                    onUpdateSetting(field.key, val);
                  }
                }}
                onBlur={() => {
                  const val = parseFloat(drafts[field.key]);
                  if (!Number.isFinite(val) || val < field.min) {
                    setDrafts((prev) => ({
                      ...prev,
                      [field.key]: String(settings[field.key]),
                    }));
                  }
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#14161a] border border-[#2c3038] px-3 py-2 font-mono text-sm font-bold text-zinc-100 tabular-nums focus:outline-none focus:border-[#38bdf8]"
              />
            </label>
          ))}
        </div>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onRunManualTest();
          }}
        >
          <input
            type="text"
            value={manualText}
            onChange={(e) => onManualTextChange(e.target.value)}
            placeholder="e.g. 5.30 McDonald's Kirkley to Cambridge Road"
            aria-label="Test offer phrase"
            className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#14161a] border border-[#2c3038] px-3 py-2 text-sm font-medium text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#38bdf8]"
          />
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-[#38bdf8] text-[#041d2e] text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform"
          >
            <Play className="w-3.5 h-3.5 shrink-0" />
            <span>Check</span>
          </button>
        </form>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#2c3038]/80 flex-wrap">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onRunDiagnostics}
            disabled={diagLoading}
            className="min-h-[40px] px-3 rounded-xl bg-[#24272e] border border-[#2c3038] text-zinc-100 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:bg-[#2c3038] disabled:opacity-60 transition-colors ml-auto"
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>{diagLoading ? 'Testing...' : 'Test APIs'}</span>
          </button>
        </div>

        {diagText && (
          <pre className="rounded-xl bg-[#14161a] border border-[#2c3038] p-3 font-mono text-xs text-zinc-300 whitespace-pre-line leading-relaxed">
            {diagText}
          </pre>
        )}
      </section>
    </div>
  );
}
