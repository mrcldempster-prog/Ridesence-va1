import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { DatasetEntry } from '../types';
import { exportDatasetCsv } from '../utils/storage';

interface DatasetPanelProps {
  dataset: DatasetEntry[];
}

export function DatasetPanel({ dataset }: DatasetPanelProps) {
  const [notice, setNotice] = useState<string | null>(null);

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
      setNotice('No delivered jobs saved yet.');
      window.setTimeout(() => setNotice(null), 2500);
      return;
    }
    exportDatasetCsv(dataset);
    setNotice('CSV exported.');
    window.setTimeout(() => setNotice(null), 2500);
  };

  return (
    <section className="rounded-2xl border border-[#23304a] bg-[#121928] p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-slate-50 truncate">
            Lowestoft Dataset
          </h2>
          <p className="text-xs text-slate-400 tabular-nums">
            {dataset.length} {dataset.length === 1 ? 'job' : 'jobs'} saved locally
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#166534] border border-[#22c55e] text-slate-50 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:bg-[#15803d] transition-colors"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Export CSV</span>
        </button>
      </div>

      {notice && (
        <div className="text-xs font-medium text-emerald-300">{notice}</div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-[#090d16]/80 border border-[#23304a] px-3 py-2.5">
          <div className="text-[11px] text-slate-400">Best day</div>
          <div className="text-[13px] font-bold text-slate-50 tabular-nums mt-0.5 truncate">
            {stats ? stats.bestDay : '—'}
          </div>
        </div>

        <div className="rounded-xl bg-[#090d16]/80 border border-[#23304a] px-3 py-2.5">
          <div className="text-[11px] text-slate-400">Best hour</div>
          <div className="text-[13px] font-bold text-slate-50 tabular-nums mt-0.5 truncate">
            {stats ? stats.bestHour : '—'}
          </div>
        </div>

        <div className="rounded-xl bg-[#090d16]/80 border border-[#23304a] px-3 py-2.5">
          <div className="text-[11px] text-slate-400">Avg real £/hr</div>
          <div className="text-[13px] font-bold text-slate-50 tabular-nums mt-0.5">
            {stats ? stats.avgRate : '—'}
          </div>
        </div>

        <div className="rounded-xl bg-[#090d16]/80 border border-[#23304a] px-3 py-2.5">
          <div className="text-[11px] text-slate-400">Total logged</div>
          <div className="text-[13px] font-bold text-slate-50 tabular-nums mt-0.5">
            {stats ? stats.totalPay : '£0.00'}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-0.5">
        {dataset.length === 0 ? (
          <p className="text-xs text-slate-400 leading-relaxed">
            Accepted and delivered jobs save here permanently with date, day,
            month, and real £/hr.
          </p>
        ) : (
          dataset.slice(0, 30).map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-xl bg-[#090d16] border border-[#23304a] px-3 py-2 text-xs"
            >
              <span className="text-slate-300 min-w-0 truncate">
                <strong className="text-slate-100 font-semibold">
                  {r.day} {r.date.slice(5)} {String(r.hour).padStart(2, '0')}:00
                </strong>{' '}
                · {r.vendor}
                {r.customerArea ? ` → ${r.customerArea}` : ''}
              </span>
              <span className="font-mono text-slate-300 tabular-nums shrink-0">
                £{r.pay.toFixed(2)} ({r.actualTotalMins}m ·{' '}
                <strong className="text-[#22c55e]">£{r.actualHourly}/hr</strong>)
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
