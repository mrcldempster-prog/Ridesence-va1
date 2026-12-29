import { Play, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { HUB_BUTTONS } from '../data/lowestoft';
import type { HubKey, ReturnMode, RideSettings } from '../types';

interface SettingsPanelProps {
  selectedHub: HubKey;
  onSelectHub: (hub: HubKey) => void;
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
}

const SETTING_FIELDS: {
  key: keyof RideSettings;
  label: string;
  step: string;
}[] = [
  { key: 'minHourly', label: 'Min hourly floor (£/hr)', step: '0.01' },
  { key: 'maxApproach', label: 'Long approach warn (mi)', step: '0.1' },
  { key: 'returnTrigger', label: 'Fallback trigger (mi ≥)', step: '0.1' },
  { key: 'defaultDeadhead', label: 'Fallback return (mi)', step: '0.1' },
  { key: 'avgSpeed', label: 'E-bike speed (mph)', step: '0.5' },
  { key: 'bufferMins', label: 'Lock + drop buffer (mins)', step: '1' },
];

export function SettingsPanel({
  selectedHub,
  onSelectHub,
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
}: SettingsPanelProps) {
  const [drafts, setDrafts] = useState<Record<keyof RideSettings, string>>(() => ({
    minHourly: String(settings.minHourly),
    maxApproach: String(settings.maxApproach),
    returnTrigger: String(settings.returnTrigger),
    defaultDeadhead: String(settings.defaultDeadhead),
    avgSpeed: String(settings.avgSpeed),
    bufferMins: String(settings.bufferMins),
  }));

  useEffect(() => {
    setDrafts({
      minHourly: String(settings.minHourly),
      maxApproach: String(settings.maxApproach),
      returnTrigger: String(settings.returnTrigger),
      defaultDeadhead: String(settings.defaultDeadhead),
      avgSpeed: String(settings.avgSpeed),
      bufferMins: String(settings.bufferMins),
    });
  }, [
    settings.minHourly,
    settings.maxApproach,
    settings.returnTrigger,
    settings.defaultDeadhead,
    settings.avgSpeed,
    settings.bufferMins,
  ]);

  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-2xl border border-[#23304a] bg-[#121928] p-4 flex flex-col gap-2.5">
        <div className="text-xs font-medium text-slate-400">
          Current area (GPS overrides when locked)
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {HUB_BUTTONS.map((btn) => {
            const active = selectedHub === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => onSelectHub(btn.key)}
                className={`min-h-[42px] px-2 py-2 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'border-[#22c55e] bg-[#22c55e]/15 text-emerald-200'
                    : 'border-[#23304a] bg-[#090d16] text-slate-400 hover:text-slate-200'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-3 gap-1.5">
        {[
          { key: 'auto' as const, label: 'Auto return' },
          { key: 'forceOut' as const, label: 'Force +1 mi' },
          { key: 'forceIn' as const, label: 'Force 0 mi' },
        ].map((item) => {
          const active = returnMode === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectReturnMode(item.key)}
              className={`min-h-[44px] px-2 py-2 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'border-[#38bdf8] bg-[#38bdf8]/15 text-slate-50'
                  : 'border-[#23304a] bg-[#090d16] text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <section className="rounded-2xl border border-[#23304a] bg-[#121928] p-4 flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2.5">
          {SETTING_FIELDS.map((field) => (
            <label key={field.key} className="block">
              <span className="block text-[11px] font-medium text-slate-400 mb-1">
                {field.label}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step={field.step}
                value={drafts[field.key]}
                onChange={(e) => {
                  const raw = e.target.value;
                  setDrafts((prev) => ({ ...prev, [field.key]: raw }));
                  const val = parseFloat(raw);
                  if (Number.isFinite(val)) {
                    onUpdateSetting(field.key, val);
                  }
                }}
                onBlur={() => {
                  const val = parseFloat(drafts[field.key]);
                  if (!Number.isFinite(val)) {
                    setDrafts((prev) => ({
                      ...prev,
                      [field.key]: String(settings[field.key]),
                    }));
                  }
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#090d16] border border-[#23304a] px-3 py-2 font-mono text-sm font-bold text-slate-50 tabular-nums focus:outline-none focus:border-[#38bdf8]"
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
            placeholder="Type test phrase..."
            aria-label="Test offer phrase"
            className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#090d16] border border-[#23304a] px-3 py-2 text-sm font-medium text-slate-50 placeholder:text-slate-500 focus:outline-none focus:border-[#38bdf8]"
          />
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-[#1c273d] border border-[#23304a] text-slate-50 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:bg-[#24324d] transition-colors"
          >
            <Play className="w-3.5 h-3.5 shrink-0" />
            <span>Run</span>
          </button>
        </form>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#23304a]/70">
          <span className="text-xs text-slate-400">
            Check map & street API connectivity
          </span>
          <button
            type="button"
            onClick={onRunDiagnostics}
            disabled={diagLoading}
            className="min-h-[40px] px-3 rounded-xl bg-[#1c273d] border border-[#23304a] text-slate-100 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:bg-[#24324d] disabled:opacity-60 transition-colors"
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>{diagLoading ? 'Testing...' : 'Test APIs'}</span>
          </button>
        </div>

        {diagText && (
          <pre className="rounded-xl bg-[#090d16] border border-[#23304a] p-3 font-mono text-xs text-slate-300 whitespace-pre-line leading-relaxed">
            {diagText}
          </pre>
        )}
      </section>
    </div>
  );
}
