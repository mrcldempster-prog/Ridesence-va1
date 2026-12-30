import { Minus, Plus } from 'lucide-react';
import {
  DEFAULT_VENDOR,
  ROUGH_PICKUP_AREAS,
  VENDORS,
  type RoughAreaKey,
} from '../data/lowestoft';
import type { Vendor } from '../types';

export interface QuickShopOption {
  label: string;
  vendorName: string;
  vendor: Vendor;
  usesRoughArea?: boolean;
  defaultAreaKey?: RoughAreaKey;
}

const byName = (name: string): Vendor =>
  VENDORS.find((v) => v.name === name) ?? DEFAULT_VENDOR;

export const QUICK_SHOP_OPTIONS: QuickShopOption[] = [
  { label: 'McD Kirkley', vendorName: "McDonald's Kirkley Rise", vendor: byName("McDonald's Kirkley Rise") },
  { label: 'McD Leisure', vendorName: "McDonald's Leisure Way", vendor: byName("McDonald's Leisure Way") },
  { label: 'McD Arbor', vendorName: "McDonald's Arbor Lane", vendor: byName("McDonald's Arbor Lane") },
  { label: 'Burger King', vendorName: 'Burger King North Quay', vendor: byName('Burger King North Quay') },
  { label: 'KFC', vendorName: 'KFC Marine Parade', vendor: byName('KFC Marine Parade') },
  { label: 'Subway', vendorName: 'Subway North Quay', vendor: byName('Subway North Quay'), usesRoughArea: true, defaultAreaKey: 'northquay' },
  { label: 'Greggs', vendorName: 'Greggs London Rd', vendor: byName('Greggs London Rd'), usesRoughArea: true, defaultAreaKey: 'town' },
  { label: 'Taco Bell', vendorName: 'Taco Bell London Rd', vendor: byName('Taco Bell London Rd') },
  { label: 'Co-op', vendorName: 'Co-op Lowestoft', vendor: byName('Co-op Lowestoft'), usesRoughArea: true, defaultAreaKey: 'town' },
  { label: 'ASDA', vendorName: 'ASDA Horn Hill', vendor: byName('ASDA Horn Hill') },
  { label: 'Morrisons NQ', vendorName: 'Morrisons North Quay', vendor: byName('Morrisons North Quay') },
  { label: 'Morrisons TR', vendorName: 'Morrisons Tower Rd', vendor: byName('Morrisons Tower Rd') },
  { label: 'Tesco', vendorName: 'Tesco Leisure Way', vendor: byName('Tesco Leisure Way') },
  { label: "Sainsbury's", vendorName: "Sainsbury's Tower Rd", vendor: byName("Sainsbury's Tower Rd") },
  { label: 'Other', vendorName: DEFAULT_VENDOR.name, vendor: DEFAULT_VENDOR, usesRoughArea: true, defaultAreaKey: 'near' },
];

const PAY_PRESETS = [3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 7.0, 8.5];
const MILE_PRESETS = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0];

interface QuickCheckPadProps {
  pay: number;
  miles: number;
  roadFactor: number;
  isStack: boolean;
  selectedShopName: string;
  roughAreaKey: RoughAreaKey;
  onPayChange: (nextPay: number) => void;
  onMilesChange: (nextMiles: number) => void;
  onToggleStack: () => void;
  onShopChange: (option: QuickShopOption) => void;
  onRoughAreaChange: (areaKey: RoughAreaKey) => void;
}

export function QuickCheckPad({
  pay,
  miles,
  roadFactor,
  isStack,
  selectedShopName,
  roughAreaKey,
  onPayChange,
  onMilesChange,
  onToggleStack,
  onShopChange,
  onRoughAreaChange,
}: QuickCheckPadProps) {
  const activeShop = QUICK_SHOP_OPTIONS.find((o) => o.vendorName === selectedShopName);
  const showRoughAreas = Boolean(activeShop?.usesRoughArea);
  const stepPay = (delta: number) => {
    const next = Math.max(0.5, Math.min(50, +(pay + delta).toFixed(2)));
    onPayChange(next);
  };

  const stepMiles = (delta: number) => {
    const next = Math.max(0.1, Math.min(15, +(miles + delta).toFixed(1)));
    onMilesChange(next);
  };

  return (
    <section className="rounded-xl border border-[#2c3038] bg-[#1a1c20] p-2.5 flex flex-col gap-2.5">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-bold text-zinc-300 whitespace-nowrap">1. Pay (£)</span>
            <button
              type="button"
              onClick={onToggleStack}
              aria-pressed={isStack}
              className={`min-h-[26px] px-2 rounded-md border text-[10.5px] font-bold whitespace-nowrap cursor-pointer active:scale-[0.97] transition-colors ${
                isStack
                  ? 'border-[#f59e0b] bg-[#f59e0b]/20 text-amber-200'
                  : 'border-[#2c3038] bg-[#14161a] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {isStack ? 'Stack ON' : 'Stack'}
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepPay(-0.1)}
              aria-label="Subtract 10 pence"
              className="min-w-[36px] min-h-[32px] rounded-lg bg-[#24272e] border border-[#2c3038] text-zinc-100 flex items-center justify-center cursor-pointer active:scale-[0.97] transition-transform"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              inputMode="decimal"
              step="0.10"
              min="0.50"
              max="50"
              value={Number.isFinite(pay) ? pay.toFixed(2) : ''}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 0.5 && v <= 50) {
                  onPayChange(+v.toFixed(2));
                }
              }}
              aria-label="Offer pay in pounds"
              className="w-[70px] min-h-[32px] rounded-lg bg-[#14161a] border border-[#2c3038] px-1.5 text-center font-mono text-xs font-bold text-[#22c55e] tabular-nums focus:outline-none focus:border-[#22c55e]"
            />
            <button
              type="button"
              onClick={() => stepPay(0.1)}
              aria-label="Add 10 pence"
              className="min-w-[36px] min-h-[32px] rounded-lg bg-[#24272e] border border-[#2c3038] text-zinc-100 flex items-center justify-center cursor-pointer active:scale-[0.97] transition-transform"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {PAY_PRESETS.map((preset) => {
            const active = Math.abs(pay - preset) < 0.005;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onPayChange(preset)}
                className={`min-h-[34px] rounded-lg border font-mono text-xs font-bold tabular-nums cursor-pointer active:scale-[0.97] transition-colors ${
                  active
                    ? 'border-[#22c55e] bg-[#22c55e]/20 text-emerald-200'
                    : 'border-[#2c3038] bg-[#14161a] text-zinc-200 hover:bg-[#202329]'
                }`}
              >
                £{preset.toFixed(2)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5 pt-2 border-t border-[#2c3038]/80">
        <span className="text-[11px] font-bold text-zinc-300">2. Shop</span>
        <div className="grid grid-cols-3 gap-1">
          {QUICK_SHOP_OPTIONS.map((opt) => {
            const active = selectedShopName === opt.vendorName;
            return (
              <button
                key={opt.vendorName}
                type="button"
                onClick={() => onShopChange(opt)}
                className={`min-h-[34px] px-1 rounded-lg border text-[11px] font-bold whitespace-nowrap truncate cursor-pointer active:scale-[0.97] transition-colors ${
                  active
                    ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-sky-100'
                    : 'border-[#2c3038] bg-[#14161a] text-zinc-300 hover:text-zinc-100 hover:bg-[#202329]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {showRoughAreas && (
          <div className="flex flex-col gap-1 pt-1">
            <span className="text-[10.5px] font-medium text-sky-300">
              Pickup area ({activeShop?.label})
            </span>
            <div className="grid grid-cols-3 gap-1">
              {ROUGH_PICKUP_AREAS.map((area) => {
                const active = roughAreaKey === area.key;
                return (
                  <button
                    key={area.key}
                    type="button"
                    onClick={() => onRoughAreaChange(area.key)}
                    className={`min-h-[30px] px-1 rounded-lg border text-[10.5px] font-bold whitespace-nowrap truncate cursor-pointer active:scale-[0.97] transition-colors ${
                      active
                        ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-sky-100'
                        : 'border-[#2c3038] bg-[#14161a] text-zinc-300 hover:bg-[#202329]'
                    }`}
                  >
                    {area.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5 pt-2 border-t border-[#2c3038]/80">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-baseline gap-1.5">
            <span className="text-[11px] font-bold text-zinc-300 whitespace-nowrap">3. Miles</span>
            {roadFactor > 1.001 && Number.isFinite(miles) && (
              <span className="text-[10px] font-mono text-amber-300/90 tabular-nums truncate">
                → {(miles * roadFactor).toFixed(1)} mi (+{Math.round((roadFactor - 1) * 100)}%)
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => stepMiles(-0.1)}
              aria-label="Subtract 0.1 mile"
              className="min-w-[36px] min-h-[32px] rounded-lg bg-[#24272e] border border-[#2c3038] text-zinc-100 flex items-center justify-center cursor-pointer active:scale-[0.97] transition-transform"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0.1"
              max="15"
              value={Number.isFinite(miles) ? miles.toFixed(1) : ''}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 0.1 && v <= 15) {
                  onMilesChange(+v.toFixed(1));
                }
              }}
              aria-label="Offer distance in miles"
              className="w-[70px] min-h-[32px] rounded-lg bg-[#14161a] border border-[#2c3038] px-1.5 text-center font-mono text-xs font-bold text-[#f59e0b] tabular-nums focus:outline-none focus:border-[#f59e0b]"
            />
            <button
              type="button"
              onClick={() => stepMiles(0.1)}
              aria-label="Add 0.1 mile"
              className="min-w-[36px] min-h-[32px] rounded-lg bg-[#24272e] border border-[#2c3038] text-zinc-100 flex items-center justify-center cursor-pointer active:scale-[0.97] transition-transform"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {MILE_PRESETS.map((preset) => {
            const active = Math.abs(miles - preset) < 0.05;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onMilesChange(preset)}
                className={`min-h-[34px] rounded-lg border font-mono text-xs font-bold tabular-nums cursor-pointer active:scale-[0.97] transition-colors ${
                  active
                    ? 'border-[#f59e0b] bg-[#f59e0b]/20 text-amber-200'
                    : 'border-[#2c3038] bg-[#14161a] text-zinc-200 hover:bg-[#202329]'
                }`}
              >
                {preset.toFixed(1)}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
