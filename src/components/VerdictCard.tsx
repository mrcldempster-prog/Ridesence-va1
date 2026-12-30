import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PlusCircle,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { VerdictDisplay } from '../types';

interface VerdictCardProps {
  verdict: VerdictDisplay;
  offerPay: number | null;
  logged: boolean;
  onLog: () => void;
  onSpeak?: () => void;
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

export function VerdictCard({ verdict, offerPay, logged, onLog, onSpeak }: VerdictCardProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  // Auto-collapse when returning to idle or starting a new route check
  useEffect(() => {
    if (!verdict.breakdown?.length) {
      setShowBreakdown(false);
    }
  }, [verdict.breakdown]);

  const paySuffix = offerPay !== null ? ` (+£${offerPay.toFixed(2)})` : '';
  const hasBreakdown = Boolean(verdict.breakdown && verdict.breakdown.length > 0);

  return (
    <section
      className={`rounded-xl border-2 p-2.5 transition-colors duration-200 ${TONE_STYLES[verdict.tone]}`}
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {verdict.tone === 'take' && (
            <CheckCircle2 className="w-5 h-5 text-[#22c55e] shrink-0" />
          )}
          {verdict.tone === 'borderline' && (
            <AlertTriangle className="w-5 h-5 text-[#f59e0b] shrink-0" />
          )}
          {verdict.tone === 'skip' && (
            <XCircle className="w-5 h-5 text-[#ef4444] shrink-0" />
          )}
          <h1
            className={`text-lg sm:text-xl font-extrabold tracking-tight truncate ${LABEL_COLOR[verdict.tone]}`}
          >
            {verdict.label}
          </h1>
        </div>

        <span className="font-mono text-2xl font-bold text-zinc-50 tabular-nums shrink-0 leading-none">
          {verdict.rate}
        </span>
      </div>

      <p className="text-[11px] text-zinc-300 leading-snug mt-1 truncate">
        {verdict.reason}
      </p>

      {verdict.warning && (
        <div className="mt-1.5 rounded-lg bg-[#211a0d] border border-[#f59e0b]/70 px-2 py-1 flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
          <AlertTriangle className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
          <span className="truncate">{verdict.warning}</span>
        </div>
      )}

      <div className="mt-2 rounded-lg bg-[#14161a]/90 border border-[#2c3038] grid grid-cols-4 divide-x divide-[#2c3038]/80 overflow-hidden">
        <div className="px-1.5 py-1.5 min-w-0 text-center">
          <div className="text-[10px] text-zinc-400 leading-none">Pay</div>
          <div className="text-[11px] font-mono font-bold text-zinc-100 tabular-nums mt-0.5 truncate">
            {verdict.payText.replace(/\s*\(.*?\)/, '')}
          </div>
        </div>

        <div className="px-1.5 py-1.5 min-w-0 text-center">
          <div className="text-[10px] text-zinc-400 leading-none">Miles</div>
          <div className="text-[11px] font-mono font-bold text-zinc-100 tabular-nums mt-0.5 truncate">
            {verdict.milesText.replace(/^(Road|Est)\s*·\s*/i, '').replace(/\s*mi$/, '')}
          </div>
        </div>

        <div className="px-1.5 py-1.5 min-w-0 text-center">
          <div className="text-[10px] text-zinc-400 leading-none">Time</div>
          <div className="text-[11px] font-mono font-bold text-zinc-100 tabular-nums mt-0.5 truncate">
            {verdict.timeText.replace(/\s*mins?/, 'm')}
          </div>
        </div>

        <div className="px-1.5 py-1.5 min-w-0 text-center">
          <div className="text-[10px] text-zinc-400 leading-none">Return</div>
          <div className="text-[11px] font-bold text-zinc-100 mt-0.5 truncate">
            {verdict.endZoneText.replace(/^(Rule|Forced)\s*/i, '').replace(/[()]/g, '')}
          </div>
        </div>
      </div>

      {(verdict.canLog || hasBreakdown) && (
        <div className="mt-2 flex items-center gap-1.5">
          {verdict.canLog && (
            <button
              type="button"
              onClick={onLog}
              disabled={logged}
              className={`flex-1 min-h-[38px] px-3 rounded-lg font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors ${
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
                  <Check className="w-3.5 h-3.5 text-[#22c55e] shrink-0" />
                  <span className="tabular-nums">Logged{paySuffix}</span>
                </>
              ) : (
                <>
                  <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="tabular-nums">
                    {verdict.tone === 'skip' ? `Log anyway${paySuffix}` : `Log job${paySuffix}`}
                  </span>
                </>
              )}
            </button>
          )}

          {hasBreakdown && (
            <button
              type="button"
              onClick={() => setShowBreakdown((prev) => !prev)}
              aria-expanded={showBreakdown}
              aria-label="Toggle calculation breakdown"
              className="min-h-[38px] px-2.5 rounded-lg bg-[#24272e] border border-[#2c3038] text-zinc-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer hover:bg-[#2c3038] shrink-0"
            >
              <span>Maths</span>
              {showBreakdown ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
          )}

          {onSpeak && verdict.canLog && (
            <button
              type="button"
              onClick={onSpeak}
              aria-label="Read verdict aloud"
              className="min-w-[38px] min-h-[38px] rounded-lg bg-[#24272e] border border-[#2c3038] text-zinc-200 flex items-center justify-center cursor-pointer hover:bg-[#2c3038] active:scale-[0.97] transition-all shrink-0"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {showBreakdown && hasBreakdown && (
        <div className="mt-2 rounded-lg bg-[#14161a]/90 border border-[#2c3038] px-2.5 py-2 flex flex-col gap-1">
          {verdict.breakdown!.map((row) => (
            <div
              key={row.label}
              className={`flex items-baseline justify-between gap-2 text-[11px] ${
                row.highlight === 'total' ? 'pt-1 mt-0.5 border-t border-[#2c3038]' : ''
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
    </section>
  );
}
