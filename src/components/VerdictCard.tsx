import { AlertTriangle, Check, CheckCircle2, ChevronDown, ChevronUp, PlusCircle, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { VerdictDisplay } from '../types';

interface VerdictCardProps {
  verdict: VerdictDisplay;
  offerPay: number | null;
  logged: boolean;
  onLog: () => void;
}

const TONE_STYLES: Record<VerdictDisplay['tone'], string> = {
  idle: 'border-[#2c3038] bg-[#1a1c20]',
  routing: 'border-[#38bdf8] bg-[#111c24]',
  take: 'border-[#22c55e] bg-[#0f1f16]',
  borderline: 'border-[#f59e0b] bg-[#211a0d]',
  skip: 'border-[#ef4444] bg-[#241214]',
};

const LABEL_COLOR: Record<VerdictDisplay['tone'], string> = {
  idle: 'text-zinc-100',
  routing: 'text-[#38bdf8]',
  take: 'text-[#22c55e]',
  borderline: 'text-[#f59e0b]',
  skip: 'text-[#ef4444]',
};

const ROW_VALUE_COLOR: Record<'good' | 'warn' | 'bad' | 'total', string> = {
  good: 'text-[#22c55e] font-bold',
  warn: 'text-[#f59e0b] font-bold',
  bad: 'text-[#ef4444] font-bold',
  total: 'text-zinc-100 font-bold',
};

export function VerdictCard({ verdict, offerPay, logged, onLog }: VerdictCardProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  // Auto-collapse when returning to idle or starting a new route check
  useEffect(() => {
    if (!verdict.breakdown?.length) {
      setShowBreakdown(false);
    }
  }, [verdict.breakdown]);

  const paySuffix = offerPay !== null ? ` (+£${offerPay.toFixed(2)})` : '';

  return (
    <section
      className={`rounded-2xl border-2 p-4 transition-colors duration-200 ${TONE_STYLES[verdict.tone]}`}
      aria-live="polite"
    >
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {verdict.tone === 'take' && (
            <CheckCircle2 className="w-6 h-6 text-[#22c55e] shrink-0" />
          )}
          {verdict.tone === 'borderline' && (
            <AlertTriangle className="w-6 h-6 text-[#f59e0b] shrink-0" />
          )}
          {verdict.tone === 'skip' && (
            <XCircle className="w-6 h-6 text-[#ef4444] shrink-0" />
          )}
          <h1
            className={`text-xl sm:text-2xl font-extrabold tracking-tight truncate ${LABEL_COLOR[verdict.tone]}`}
          >
            {verdict.label}
          </h1>
        </div>

        <span className="font-mono text-[26px] sm:text-3xl font-bold text-zinc-50 tabular-nums shrink-0 leading-none">
          {verdict.rate}
        </span>
      </div>

      <p className="text-[13px] text-zinc-200 leading-relaxed mt-2 mb-3">
        {verdict.reason}
      </p>

      {verdict.warning && (
        <div className="mb-3 rounded-xl bg-[#211a0d] border border-[#f59e0b]/70 px-3 py-2 flex items-center gap-2 text-xs font-bold text-amber-200">
          <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0" />
          <span>{verdict.warning}</span>
        </div>
      )}

      <div className="rounded-xl bg-[#14161a]/90 border border-[#2c3038] grid grid-cols-2 overflow-hidden">
        <div className="px-3 py-2.5 border-r border-b border-[#2c3038]/80 min-w-0">
          <div className="text-[11px] text-zinc-400">Pay &amp; start</div>
          <div className="text-[13px] font-bold text-zinc-100 tabular-nums mt-0.5 truncate">
            {verdict.payText}
          </div>
        </div>

        <div className="px-3 py-2.5 border-b border-[#2c3038]/80 min-w-0">
          <div className="text-[11px] text-zinc-400">To shop + job + ret</div>
          <div className="text-[13px] font-bold text-zinc-100 tabular-nums mt-0.5 truncate">
            {verdict.milesText}
          </div>
        </div>

        <div className="px-3 py-2.5 border-r border-[#2c3038]/80 min-w-0">
          <div className="text-[11px] text-zinc-400">Total time</div>
          <div className="text-[13px] font-bold text-zinc-100 tabular-nums mt-0.5">
            {verdict.timeText}
          </div>
        </div>

        <div className="px-3 py-2.5 min-w-0">
          <div className="text-[11px] text-zinc-400">End position</div>
          <div className="text-[13px] font-bold text-zinc-100 mt-0.5 truncate">
            {verdict.endZoneText}
          </div>
        </div>
      </div>

      {verdict.breakdown && verdict.breakdown.length > 0 && (
        <div className="mt-2.5 rounded-xl bg-[#14161a]/90 border border-[#2c3038] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowBreakdown((prev) => !prev)}
            aria-expanded={showBreakdown}
            className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-zinc-300 cursor-pointer hover:text-zinc-50 hover:bg-[#1f2228] transition-colors"
          >
            <span>Trip calculation breakdown</span>
            {showBreakdown ? (
              <ChevronUp className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </button>

          {showBreakdown && (
            <div className="px-3 pb-3 pt-1.5 border-t border-[#2c3038]/80 flex flex-col gap-1.5">
              {verdict.breakdown.map((row) => (
                <div
                  key={row.label}
                  className={`flex items-baseline justify-between gap-3 text-xs ${
                    row.highlight === 'total'
                      ? 'pt-1.5 mt-0.5 border-t border-[#2c3038]'
                      : ''
                  }`}
                >
                  <span className="text-zinc-400 min-w-0 truncate">{row.label}</span>
                  <span
                    className={`font-mono tabular-nums whitespace-nowrap shrink-0 ${
                      row.highlight ? ROW_VALUE_COLOR[row.highlight] : 'text-zinc-200 font-medium'
                    }`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {verdict.canLog && (
        <button
          type="button"
          onClick={onLog}
          disabled={logged}
          className={`mt-3 w-full min-h-[50px] px-4 py-3 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition-colors ${
            logged
              ? 'bg-[#0f1f16] border border-[#22c55e]/70 text-emerald-200 cursor-default'
              : verdict.tone === 'take'
                ? 'bg-[#22c55e] text-[#041d0e] cursor-pointer active:scale-[0.98]'
                : verdict.tone === 'borderline'
                  ? 'bg-[#f59e0b] text-[#241402] cursor-pointer active:scale-[0.98]'
                  : 'bg-[#1f1618] border border-[#ef4444]/40 text-red-200 font-bold cursor-pointer active:scale-[0.98]'
          }`}
        >
          {logged ? (
            <>
              <Check className="w-4 h-4 text-[#22c55e] shrink-0" />
              <span className="tabular-nums">Logged{paySuffix}</span>
            </>
          ) : (
            <>
              <PlusCircle className="w-4 h-4 shrink-0" />
              <span className="tabular-nums">
                {verdict.tone === 'skip' ? `Log anyway${paySuffix}` : `Log job${paySuffix}`}
              </span>
            </>
          )}
        </button>
      )}
    </section>
  );
}
