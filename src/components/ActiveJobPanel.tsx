import { Bike, Check, Flag, MapPin, Mic, Navigation, ShoppingBag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { bikeMapUrl } from '../data/lowestoft';
import type { ActiveJob } from '../types';

interface ActiveJobPanelProps {
  job: ActiveJob;
  nowTs: number;
  onGotFood: () => void;
  onSpeakCustomer: () => void;
  onCustAddrChange: (value: string) => void;
  onDelivered: () => void;
  onCancel: () => void;
}

export function ActiveJobPanel({
  job,
  nowTs,
  onGotFood,
  onSpeakCustomer,
  onCustAddrChange,
  onDelivered,
  onCancel,
}: ActiveJobPanelProps) {
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    if (!confirmCancel) return;
    const id = window.setTimeout(() => setConfirmCancel(false), 3000);
    return () => window.clearTimeout(id);
  }, [confirmCancel]);

  const elapsedSecs = Math.max(0, Math.floor((nowTs - job.startedAt) / 1000));
  const elapsedMins = Math.floor(elapsedSecs / 60);
  const elapsedRemSecs = String(elapsedSecs % 60).padStart(2, '0');
  const pickedMins = job.pickedUpAt
    ? Math.max(1, Math.round((job.pickedUpAt - job.startedAt) / 60000))
    : null;

  const custVal = job.custAddr.trim();
  const hasCustAddr = custVal.length > 0;
  const custQuery = hasCustAddr
    ? custVal.toLowerCase().includes('lowestoft')
      ? custVal
      : `${custVal}, Lowestoft, UK`
    : '';

  return (
    <section className="rounded-2xl border-2 border-[#38bdf8] bg-[#0e192d] p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Bike className="w-5 h-5 text-[#38bdf8] shrink-0" />
          <h2 className="font-bold text-[15px] text-slate-50 truncate">
            {job.vendorName} · £{job.pay.toFixed(2)}
          </h2>
        </div>
        <span className="font-mono text-sm font-bold text-[#f59e0b] tabular-nums shrink-0">
          {elapsedMins}:{elapsedRemSecs}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <a
          href={bikeMapUrl(job.mapDest)}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[46px] px-3 py-2.5 rounded-xl bg-[#38bdf8] text-[#041d2e] font-bold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-transform"
        >
          <Navigation className="w-4 h-4 shrink-0" />
          <span>Map to shop</span>
        </a>

        <button
          type="button"
          onClick={onGotFood}
          className="min-h-[46px] px-3 py-2.5 rounded-xl bg-[#a855f7] text-[#1a0530] font-bold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform"
        >
          {pickedMins !== null ? (
            <>
              <Check className="w-4 h-4 shrink-0" />
              <span>Got food ({pickedMins}m)</span>
            </>
          ) : (
            <>
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>Got food</span>
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onSpeakCustomer}
          className="min-h-[46px] px-3 py-2.5 rounded-xl bg-[#f59e0b] text-[#241402] font-bold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform"
        >
          <Mic className="w-4 h-4 shrink-0" />
          <span>Customer addr</span>
        </button>

        {hasCustAddr ? (
          <a
            href={bikeMapUrl(custQuery)}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[46px] px-3 py-2.5 rounded-xl bg-[#38bdf8] text-[#041d2e] font-bold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-transform"
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span>Map customer</span>
          </a>
        ) : (
          <button
            type="button"
            disabled
            className="min-h-[46px] px-3 py-2.5 rounded-xl bg-[#121928] border border-[#23304a] text-slate-500 font-bold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-not-allowed"
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span>Map customer</span>
          </button>
        )}
      </div>

      <input
        type="text"
        value={job.custAddr}
        onChange={(e) => onCustAddrChange(e.target.value)}
        placeholder="Customer street or postcode (auto-filled)"
        aria-label="Customer street or postcode"
        className="w-full min-h-[44px] rounded-xl bg-[#090d16] border border-[#23304a] px-3 py-2 text-sm font-medium text-slate-50 placeholder:text-slate-500 focus:outline-none focus:border-[#38bdf8]"
      />

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onDelivered}
          className="min-h-[46px] px-3 py-2.5 rounded-xl bg-[#22c55e] text-[#04210f] font-bold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform"
        >
          <Flag className="w-4 h-4 shrink-0" />
          <span className="tabular-nums">Delivered (+£{job.pay.toFixed(2)})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (confirmCancel) {
              setConfirmCancel(false);
              onCancel();
            } else {
              setConfirmCancel(true);
            }
          }}
          className={`min-h-[46px] px-3 py-2.5 rounded-xl border font-bold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-[0.98] transition-colors ${
            confirmCancel
              ? 'bg-[#ef4444] border-[#ef4444] text-white'
              : 'bg-[#261620] border-[#ef4444]/40 text-red-300'
          }`}
        >
          <X className="w-4 h-4 shrink-0" />
          <span>{confirmCancel ? 'Tap to confirm' : 'Cancel'}</span>
        </button>
      </div>
    </section>
  );
}
