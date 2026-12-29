import { AlertTriangle, CheckCircle2, Navigation, XCircle } from 'lucide-react';
import type { VerdictDisplay } from '../types';

interface VerdictCardProps {
  verdict: VerdictDisplay;
  onAccept: () => void;
}

const TONE_STYLES: Record<VerdictDisplay['tone'], string> = {
  idle: 'border-[#23304a] bg-[#121928]',
  routing: 'border-[#38bdf8] bg-[#0e192d]',
  take: 'border-[#22c55e] bg-[#0d2217]',
  borderline: 'border-[#f59e0b] bg-[#241b0b]',
  skip: 'border-[#ef4444] bg-[#261114]',
};

const LABEL_COLOR: Record<VerdictDisplay['tone'], string> = {
  idle: 'text-slate-50',
  routing: 'text-[#38bdf8]',
  take: 'text-[#22c55e]',
  borderline: 'text-[#f59e0b]',
  skip: 'text-[#ef4444]',
};

export function VerdictCard({ verdict, onAccept }: VerdictCardProps) {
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
            className={`text-2xl font-extrabold tracking-tight truncate ${LABEL_COLOR[verdict.tone]}`}
          >
            {verdict.label}
          </h1>
        </div>

        <span className="font-mono text-2xl font-bold text-slate-50 tabular-nums shrink-0">
          {verdict.rate}
        </span>
      </div>

      <p className="text-[13px] text-slate-200 leading-relaxed mt-2 mb-3.5">
        {verdict.reason}
      </p>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-[#090d16]/80 border border-[#23304a] px-3 py-2.5">
          <div className="text-[11px] text-slate-400">Pay & start</div>
          <div className="text-[13px] font-bold text-slate-50 tabular-nums mt-0.5 truncate">
            {verdict.payText}
          </div>
        </div>

        <div className="rounded-xl bg-[#090d16]/80 border border-[#23304a] px-3 py-2.5">
          <div className="text-[11px] text-slate-400">To shop + job + ret</div>
          <div className="text-[13px] font-bold text-slate-50 tabular-nums mt-0.5 truncate">
            {verdict.milesText}
          </div>
        </div>

        <div className="rounded-xl bg-[#090d16]/80 border border-[#23304a] px-3 py-2.5">
          <div className="text-[11px] text-slate-400">Total time</div>
          <div className="text-[13px] font-bold text-slate-50 tabular-nums mt-0.5">
            {verdict.timeText}
          </div>
        </div>

        <div className="rounded-xl bg-[#090d16]/80 border border-[#23304a] px-3 py-2.5">
          <div className="text-[11px] text-slate-400">End position</div>
          <div className="text-[13px] font-bold text-slate-50 mt-0.5 truncate">
            {verdict.endZoneText}
          </div>
        </div>
      </div>

      {verdict.showAccept && (
        <a
          href={verdict.acceptUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onAccept}
          className={`mt-3 w-full min-h-[48px] px-4 py-3 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all ${
            verdict.tone === 'take'
              ? 'bg-[#22c55e] text-[#04210f]'
              : verdict.tone === 'borderline'
                ? 'bg-[#f59e0b] text-[#241402]'
                : 'bg-[#261620] border border-[#ef4444]/40 text-red-200 font-bold'
          }`}
        >
          <Navigation className="w-4 h-4 shrink-0" />
          <span>{verdict.tone === 'skip' ? 'Accept anyway' : 'Accept & map to shop'}</span>
        </a>
      )}
    </section>
  );
}
