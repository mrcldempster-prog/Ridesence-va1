import { ChevronDown, ChevronUp, Download, Trash2, Undo2, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { DatasetEntry } from '../types';
import { exportDatasetCsv, parseDatasetCsv } from '../utils/storage';

interface DatasetPanelProps {
  dataset: DatasetEntry[];
  onUndoLast: () => void;
  onDeleteEntry: (id: number) => void;
  onImportEntries: (entries: DatasetEntry[]) => number;
}

export function DatasetPanel({
  dataset,
  onUndoLast,
  onDeleteEntry,
  onImportEntries,
}: DatasetPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3000);
  };

  const stats = useMemo(() => {
    if (!dataset.length) return null;

    const byDay: Record<string, { p: number; m: number }> = {};
    const byHour: Record<string, { p: number; m: number }> = {};
    let sumPay = 0;
    let sumMins = 0;

    for (const r of dataset) {
      sumPay += r.pay;
      sumMins += r.actualTotalMins;
      byDay[r.day] = byDay[r.day] || { p: 0, m: 0 };
      byDay[r.day].p += r.pay;
      byDay[r.day].m += r.actualTotalMins;
      const hk = `${String(r.hour).padStart(2, '0')}:00`;
      byHour[hk] = byHour[hk] || { p: 0, m: 0 };
      byHour[hk].p += r.pay;
      byHour[hk].m += r.actualTotalMins;
    }

    const bestDay = Object.entries(byDay)
      .map(([k, v]) => [k, (v.p / Math.max(v.m, 1)) * 60] as const)
      .sort((a, b) => b[1] - a[1])[0];

    const bestHour = Object.entries(byHour)
      .map(([k, v]) => [k, (v.p / Math.max(v.m, 1)) * 60] as const)
      .sort((a, b) => b[1] - a[1])[0];

    return {
      bestDay: `${bestDay[0]} (£${bestDay[1].toFixed(2)}/hr)`,
      bestHour: `${bestHour[0]} (£${bestHour[1].toFixed(2)}/hr)`,
      avgRate: `£${((sumPay / Math.max(sumMins, 1)) * 60).toFixed(2)}/hr`,
      totalPay: `£${sumPay.toFixed(2)}`,
    };
  }, [dataset]);

  const handleExport = () => {
    if (!dataset.length) {
      showNotice('No delivered jobs saved yet.');
      return;
    }
    exportDatasetCsv(dataset);
    showNotice('CSV exported.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseDatasetCsv(text);
      if (!parsed.length) {
        showNotice('No valid rides found in that CSV.');
        return;
      }
      const added = onImportEntries(parsed);
      showNotice(
        added > 0
          ? `Imported ${added} new ${added === 1 ? 'ride' : 'rides'}.`
          : 'All rides in that CSV were already saved.'
      );
    } catch {
      showNotice('Could not read that CSV file.');
    }
  };

  return (
    <section className="rounded-2xl border border-[#2c3038] bg-[#1a1c20] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#202329] transition-colors"
      >
        <div className="min-w-0 flex items-baseline gap-2">
          <h2 className="text-sm font-bold text-zinc-100 truncate">
            Dataset
          </h2>
          <span className="text-xs text-zinc-400 tabular-nums whitespace-nowrap">
            {dataset.length} {dataset.length === 1 ? 'job' : 'jobs'}
          </span>
        </div>

        <span className="flex items-center gap-1 text-xs font-bold text-zinc-300 shrink-0">
          <span>{expanded ? 'Hide' : 'Show'}</span>
          {expanded ? (
            <ChevronUp className="w-4 h-4 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 shrink-0" />
          )}
        </span>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-2 flex flex-col gap-3 border-t border-[#2c3038]/80">
          <div className="flex items-center justify-end gap-1.5 flex-wrap">
            {dataset.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onUndoLast();
                  showNotice('Removed last logged ride.');
                }}
                className="min-h-[40px] px-2.5 rounded-xl bg-[#24272e] border border-[#2c3038] text-zinc-200 text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer hover:bg-[#2c3038] transition-colors"
                title="Undo last ride"
              >
                <Undo2 className="w-3.5 h-3.5 shrink-0" />
                <span>Undo</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-2.5 rounded-xl bg-[#24272e] border border-[#2c3038] text-zinc-100 text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer hover:bg-[#2c3038] transition-colors"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>Import</span>
            </button>

            <button
              type="button"
              onClick={handleExport}
              className="min-h-[40px] px-2.5 rounded-xl bg-[#22c55e] text-[#041d0e] text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer hover:bg-[#16a34a] transition-colors"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Export</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>

          {notice && (
            <div className="text-xs font-medium text-emerald-300">{notice}</div>
          )}

          <div className="rounded-xl bg-[#14161a] border border-[#2c3038] grid grid-cols-2 overflow-hidden">
            <div className="px-3 py-2.5 border-r border-b border-[#2c3038]/80 min-w-0">
              <div className="text-[11px] text-zinc-400">Best day</div>
              <div className="text-[13px] font-bold text-zinc-100 tabular-nums mt-0.5 truncate">
                {stats ? stats.bestDay : '—'}
              </div>
            </div>

            <div className="px-3 py-2.5 border-b border-[#2c3038]/80 min-w-0">
              <div className="text-[11px] text-zinc-400">Best hour</div>
              <div className="text-[13px] font-bold text-zinc-100 tabular-nums mt-0.5 truncate">
                {stats ? stats.bestHour : '—'}
              </div>
            </div>

            <div className="px-3 py-2.5 border-r border-[#2c3038]/80 min-w-0">
              <div className="text-[11px] text-zinc-400">Avg real £/hr</div>
              <div className="text-[13px] font-bold text-zinc-100 tabular-nums mt-0.5">
                {stats ? stats.avgRate : '—'}
              </div>
            </div>

            <div className="px-3 py-2.5 min-w-0">
              <div className="text-[11px] text-zinc-400">Total logged</div>
              <div className="text-[13px] font-bold text-zinc-100 tabular-nums mt-0.5">
                {stats ? stats.totalPay : '£0.00'}
              </div>
            </div>
          </div>

          <div className="flex flex-col divide-y divide-[#2c3038]/70 max-h-60 overflow-y-auto pr-0.5">
            {dataset.length === 0 ? (
              <p className="text-xs text-zinc-400 leading-relaxed pt-1">
                Accepted and delivered jobs save here permanently with date, day,
                month, and real £/hr.
              </p>
            ) : (
              dataset.slice(0, 30).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 py-2 text-xs"
                >
                  <span className="text-zinc-300 min-w-0 truncate">
                    <strong className="text-zinc-100 font-semibold">
                      {r.day} {r.date.slice(5)} {String(r.hour).padStart(2, '0')}:00
                    </strong>{' '}
                    · {r.vendor}
                    {r.customerArea ? ` → ${r.customerArea}` : ''}
                  </span>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="font-mono text-zinc-300 tabular-nums">
                      £{r.pay.toFixed(2)} ({r.actualTotalMins}m ·{' '}
                      <strong className="text-[#22c55e]">£{r.actualHourly}/hr</strong>)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteEntry(r.id);
                        showNotice('Ride deleted.');
                      }}
                      aria-label="Delete ride"
                      className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-zinc-500 hover:text-red-300 hover:bg-[#241214] cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
}
