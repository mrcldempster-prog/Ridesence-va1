import {
  LocateFixed,
  Lock,
  MapPin,
  Mic,
  MicOff,
  Navigation,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActiveJobPanel } from './components/ActiveJobPanel';
import { DatasetPanel } from './components/DatasetPanel';
import { OfflineBanner, PWAUpdateBanner } from './components/PWAInstallButton';
import { SettingsPanel } from './components/SettingsPanel';
import { VerdictCard } from './components/VerdictCard';
import { HUBS, LOCAL_STREETS } from './data/lowestoft';
import type {
  ActiveJob,
  DatasetEntry,
  HubKey,
  LatLon,
  OfferSnapshot,
  PeakOverride,
  ReturnMode,
  RideSettings,
  ShiftStats,
  SpeechTarget,
  VerdictDisplay,
} from './types';
import {
  evaluateOffer,
  formatLocalDate,
  getNearestHubKey,
  getRepositionAdvice,
  isPeakTime,
  isScheduledPeakWindow,
  parseOfferTranscript,
  speakText,
  type RepositionAdvice,
} from './utils/parser';
import { runApiDiagnostics } from './utils/routing';
import {
  loadActiveJob,
  loadDataset,
  loadGpsWanted,
  loadHub,
  loadSettings,
  loadShift,
  mergeDatasets,
  saveActiveJob,
  saveDataset,
  saveGpsWanted,
  saveHub,
  saveSetting,
  saveShift,
} from './utils/storage';

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
}

type SpeechCtor = new () => SpeechRecognitionLike;

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

function getSpeechConstructor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export default function App() {
  const [settings, setSettings] = useState<RideSettings>(() => loadSettings());
  const [dataset, setDataset] = useState<DatasetEntry[]>(() => loadDataset());
  const [shiftStats, setShiftStats] = useState<ShiftStats>(() => loadShift());
  const [activeJob, setActiveJob] = useState<ActiveJob | null>(() => loadActiveJob());
  const [selectedHub, setSelectedHub] = useState<HubKey>(() => loadHub());
  const [gpsWanted, setGpsWanted] = useState<boolean>(() => loadGpsWanted());
  const [gpsStatus, setGpsStatus] = useState<'off' | 'locating' | 'on' | 'denied'>(() =>
    loadGpsWanted() ? 'locating' : 'off'
  );
  const [userGPS, setUserGPS] = useState<LatLon | null>(null);
  const [hubOverridden, setHubOverridden] = useState<boolean>(false);
  const [peakOverride, setPeakOverride] = useState<PeakOverride>('auto');
  const [returnMode, setReturnMode] = useState<ReturnMode>('auto');
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [lastOffer, setLastOffer] = useState<OfferSnapshot | null>(null);
  const [transcript, setTranscript] = useState<string>('');
  const [listening, setListening] = useState<boolean>(false);
  const [activeSpeechTarget, setActiveSpeechTarget] = useState<SpeechTarget>('offer');
  const [manualText, setManualText] = useState<string>(
    "5.30 McDonald's Kirkley Rise to Cambridge Road"
  );
  const [diagText, setDiagText] = useState<string | null>(null);
  const [diagLoading, setDiagLoading] = useState<boolean>(false);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState<boolean>(false);
  const [wakeLockOn, setWakeLockOn] = useState<boolean>(false);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [repositionAdvice, setRepositionAdvice] = useState<RepositionAdvice | null>(null);

  const [verdict, setVerdict] = useState<VerdictDisplay>(() => {
    const initial = loadSettings();
    return {
      tone: 'idle',
      label: 'READY',
      rate: `£${(isPeakTime('auto') ? initial.peakHourly : initial.offPeakHourly).toFixed(2)}+`,
      reason:
        'GPS stays remembered & your ride to the shop always counts cleanly in total time.',
      payText: '—',
      milesText: '—',
      timeText: '—',
      endZoneText: '—',
      showAccept: false,
      acceptUrl: '#',
    };
  });

  const gpsWatchRef = useRef<number | null>(null);
  const verdictRef = useRef<HTMLDivElement | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const wakeWantedRef = useRef<boolean>(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechTargetRef = useRef<SpeechTarget>('offer');
  const userGpsRef = useRef<LatLon | null>(userGPS);
  const selectedHubRef = useRef<HubKey>(selectedHub);
  const gpsWantedRef = useRef<boolean>(gpsWanted);
  const hubOverriddenRef = useRef<boolean>(hubOverridden);
  const lastGpsAccuracyRef = useRef<number>(Infinity);
  const returnModeRef = useRef<ReturnMode>(returnMode);
  const peakOverrideRef = useRef<PeakOverride>(peakOverride);
  const settingsRef = useRef<RideSettings>(settings);
  const activeJobRef = useRef<ActiveJob | null>(activeJob);
  const datasetRef = useRef<DatasetEntry[]>(dataset);

  userGpsRef.current = userGPS;
  selectedHubRef.current = selectedHub;
  gpsWantedRef.current = gpsWanted;
  hubOverriddenRef.current = hubOverridden;
  returnModeRef.current = returnMode;
  peakOverrideRef.current = peakOverride;
  settingsRef.current = settings;
  activeJobRef.current = activeJob;
  datasetRef.current = dataset;

  const currentNow = new Date(nowTs);
  const peakLocked = isScheduledPeakWindow(currentNow);
  const isPeak = isPeakTime(peakOverride, currentNow);

  // Tick every 1s during an active job, every 15s when idle to save phone battery
  useEffect(() => {
    const ms = activeJob ? 1000 : 15000;
    const id = window.setInterval(() => setNowTs(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [activeJob]);

  // Clear any manual override whenever entering a scheduled peak window (12:00–14:00, 17:00–19:30)
  useEffect(() => {
    if (peakLocked && peakOverride !== 'auto') {
      setPeakOverride('auto');
    }
  }, [peakLocked, peakOverride]);

  useEffect(() => {
    if (!confirmReset) return;
    const id = window.setTimeout(() => setConfirmReset(false), 3000);
    return () => window.clearTimeout(id);
  }, [confirmReset]);

  // Re-acquire screen wake lock when returning from Google Maps
  const acquireWakeLock = useCallback(async (): Promise<boolean> => {
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) {
      setTranscript('Keep-screen-awake is not supported on this browser.');
      setWakeLockOn(false);
      wakeWantedRef.current = false;
      return false;
    }
    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockOn(true);
      return true;
    } catch {
      setWakeLockOn(false);
      setTranscript('Could not keep screen awake on this phone right now.');
      return false;
    }
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && wakeWantedRef.current) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      void wakeLockRef.current?.release().catch(() => {});
    };
  }, [acquireWakeLock]);

  const handleToggleWakeLock = async () => {
    if (wakeLockOn) {
      wakeWantedRef.current = false;
      await wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
      setWakeLockOn(false);
      setTranscript('Screen sleep restored.');
    } else {
      wakeWantedRef.current = true;
      const ok = await acquireWakeLock();
      if (ok) {
        setTranscript('Screen will stay awake while riding.');
      }
    }
  };

  const stopGpsWatch = useCallback(() => {
    if (gpsWatchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchRef.current);
      gpsWatchRef.current = null;
    }
  }, []);

  const startGpsWatch = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('denied');
      return;
    }
    stopGpsWatch();
    setGpsStatus('locating');
    gpsWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const acc = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 999;
        // Skip wildly coarse cell-tower jumps if we already have a sharp GPS fix
        if (userGpsRef.current && acc > 300 && lastGpsAccuracyRef.current <= 150) {
          return;
        }
        lastGpsAccuracyRef.current = acc;
        const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setUserGPS(coords);
        setGpsStatus('on');
        if (!hubOverriddenRef.current) {
          const nearest = getNearestHubKey(coords);
          setSelectedHub(nearest);
          saveHub(nearest);
        }
      },
      (err) => {
        // Only permission denied (code 1) truly disables GPS; keep last good fix on indoor timeouts
        if (err && err.code === 1) {
          setGpsStatus('denied');
        } else if (!userGpsRef.current) {
          setGpsStatus('locating');
        }
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 15000 }
    );
  }, [stopGpsWatch]);

  useEffect(() => {
    if (gpsWanted) {
      startGpsWatch();
    }
    return () => stopGpsWatch();
  }, [gpsWanted, startGpsWatch, stopGpsWatch]);

  const getOneShotGPS = useCallback((): Promise<LatLon | null> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const acc = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 999;
          if (userGpsRef.current && acc > 300 && lastGpsAccuracyRef.current <= 150) {
            resolve(userGpsRef.current);
            return;
          }
          lastGpsAccuracyRef.current = acc;
          const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          setUserGPS(coords);
          setGpsStatus('on');
          resolve(coords);
        },
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 1600, maximumAge: 30000 }
      );
    });
  }, []);

  const handleToggleGps = () => {
    if (gpsWanted) {
      stopGpsWatch();
      setUserGPS(null);
      lastGpsAccuracyRef.current = Infinity;
      setHubOverridden(false);
      setGpsWanted(false);
      setGpsStatus('off');
      saveGpsWanted(false);
    } else {
      setHubOverridden(false);
      setGpsWanted(true);
      saveGpsWanted(true);
    }
  };

  const handleCyclePeak = () => {
    if (peakLocked) {
      setTranscript('Peak hours locked automatically (12:00–14:00 & 17:00–19:30).');
      return;
    }
    setPeakOverride((prev) => (prev === 'auto' ? 'peak' : prev === 'peak' ? 'off' : 'auto'));
  };

  const handleSelectHub = (hub: HubKey) => {
    setSelectedHub(hub);
    saveHub(hub);
    if (gpsWanted) {
      setHubOverridden(true);
      setTranscript(hub === 'none' ? 'Approach set to 0 mi (manual override).' : `Start area locked to ${HUBS[hub].name}.`);
    }
  };

  const handleClearHubOverride = () => {
    setHubOverridden(false);
    if (userGpsRef.current) {
      const nearest = getNearestHubKey(userGpsRef.current);
      setSelectedHub(nearest);
      saveHub(nearest);
      setTranscript(`Back to live GPS (${HUBS[nearest].name}).`);
    } else {
      setTranscript('Back to live GPS.');
    }
  };

  const handleUpdateSetting = <K extends keyof RideSettings>(key: K, value: RideSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    saveSetting(key, value);
  };

  const handleVoiceInput = useCallback(
    async (rawText: string) => {
      if (speechTargetRef.current === 'customer') {
        const currentJob = activeJobRef.current;
        if (currentJob) {
          const updated: ActiveJob = { ...currentJob, custAddr: rawText };
          setActiveJob(updated);
          saveActiveJob(updated);
        }
        setTranscript(`Customer address: "${rawText}"`);
        speakText(`Map ready for ${rawText}.`);
        return;
      }

      setTranscript(`Heard: "${rawText}"`);
      setRepositionAdvice(null);
      const parsed = parseOfferTranscript(rawText);
      const currentSettings = settingsRef.current;

      if (!parsed.pay || (!parsed.spokenMiles && !parsed.dropQuery)) {
        setVerdict({
          tone: 'idle',
          label: 'RETRY',
          rate: `£${(isPeakTime(peakOverrideRef.current) ? currentSettings.peakHourly : currentSettings.offPeakHourly).toFixed(2)}+`,
          reason: "Say: Pay + Shop + 'to Street' (or miles).",
          payText: '—',
          milesText: '—',
          timeText: '—',
          endZoneText: '—',
          showAccept: false,
          acceptUrl: '#',
        });
        setLastOffer(null);
        speakText('Need pay and either street or miles.');
        return;
      }

      setVerdict((prev) => ({
        ...prev,
        tone: 'routing',
        label: 'ROUTING...',
        showAccept: false,
      }));

      let pos = hubOverriddenRef.current ? null : userGpsRef.current;
      if (gpsWantedRef.current && !hubOverriddenRef.current && !pos) {
        pos = await getOneShotGPS();
      }

      const hubKey = selectedHubRef.current;
      const fromPos = pos || (hubKey !== 'none' ? HUBS[hubKey] : null);
      const startSource = pos
        ? 'Live GPS'
        : hubKey !== 'none'
          ? HUBS[hubKey].name
          : '0 mi Off';

      const result = await evaluateOffer({
        parsed,
        peak: isPeakTime(peakOverrideRef.current),
        fromPos,
        startSource,
        returnMode: returnModeRef.current,
        settings: currentSettings,
        dataset: datasetRef.current,
      });

      setVerdict(result.verdict);
      setLastOffer(result.offer);
      speakText(result.spoken);
    },
    [getOneShotGPS]
  );

  // Initialize SpeechRecognition once
  useEffect(() => {
    const SpeechCtor = getSpeechConstructor();
    if (!SpeechCtor) return;

    const rec = new SpeechCtor();
    rec.lang = 'en-GB';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setListening(true);
      setActiveSpeechTarget(speechTargetRef.current);
    };
    rec.onend = () => {
      setListening(false);
    };
    rec.onerror = (e) => {
      setListening(false);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setTranscript(
          'Microphone blocked. Allow mic permission in Chrome or use the quick shop box below.'
        );
      } else {
        setTranscript(`Mic error: ${e.error}`);
      }
    };
    rec.onresult = (e) => {
      const heard = e.results[0]?.[0]?.transcript || '';
      if (heard) {
        void handleVoiceInput(heard);
      }
    };

    recognitionRef.current = rec;
    return () => {
      try {
        rec.abort();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [handleVoiceInput]);

  const startMic = (target: SpeechTarget) => {
    speechTargetRef.current = target;
    setActiveSpeechTarget(target);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const rec = recognitionRef.current;
    if (!rec) {
      setTranscript('Voice requires Android Chrome or a browser supporting Web Speech over HTTPS.');
      return;
    }
    try {
      if (listening) rec.stop();
      else rec.start();
    } catch {
      setListening(false);
      try {
        rec.abort();
      } catch {
        // Ignore
      }
    }
  };

  const handleRunManualTest = () => {
    speechTargetRef.current = 'offer';
    setActiveSpeechTarget('offer');
    verdictRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    void handleVoiceInput(manualText);
  };

  const handleAcceptOffer = () => {
    if (!lastOffer) return;
    const now = Date.now();
    const job: ActiveJob = {
      ...lastOffer,
      startedAt: now,
      pickedUpAt: null,
      custAddr: lastOffer.dropLabel || '',
    };
    setActiveJob(job);
    saveActiveJob(job);
    setRepositionAdvice(null);
    if (!shiftStats.start) {
      const updatedShift: ShiftStats = { ...shiftStats, start: now };
      setShiftStats(updatedShift);
      saveShift(updatedShift);
    }
    setNowTs(now);
  };

  const handleGotFood = () => {
    if (!activeJob) return;
    const updated: ActiveJob = { ...activeJob, pickedUpAt: Date.now() };
    setActiveJob(updated);
    saveActiveJob(updated);
    speakText('Food collected.');
  };

  const handleCustAddrChange = (value: string) => {
    if (!activeJob) return;
    const updated: ActiveJob = { ...activeJob, custAddr: value };
    setActiveJob(updated);
    saveActiveJob(updated);
  };

  const handleDelivered = () => {
    if (!activeJob) return;
    const now = new Date();
    const nowMs = now.getTime();
    const startTs = shiftStats.start || nowMs;
    const updatedShift: ShiftStats = {
      earned: shiftStats.earned + activeJob.pay,
      jobs: shiftStats.jobs + 1,
      start: startTs,
    };
    setShiftStats(updatedShift);
    saveShift(updatedShift);

    const actualTotalMins = Math.max(1, Math.round((nowMs - activeJob.startedAt) / 60000));
    const actualShopMins = activeJob.pickedUpAt
      ? Math.max(1, Math.round((activeJob.pickedUpAt - activeJob.startedAt) / 60000))
      : null;
    const actualHourly = +((activeJob.pay / actualTotalMins) * 60).toFixed(2);

    const entry: DatasetEntry = {
      id: nowMs,
      iso: now.toISOString(),
      date: formatLocalDate(now),
      year: now.getFullYear(),
      month: now.toLocaleString('en-GB', { month: 'short' }),
      day: now.toLocaleString('en-GB', { weekday: 'short' }),
      hour: now.getHours(),
      peak: activeJob.isPeak ? 'Peak' : 'Off-Peak',
      vendor: activeJob.vendorName,
      pay: +activeJob.pay.toFixed(2),
      approachMi: activeJob.approachMiles,
      offerMi: activeJob.offerMiles,
      returnMi: activeJob.deadhead,
      totalMi: +(activeJob.approachMiles + activeJob.offerMiles + activeJob.deadhead).toFixed(2),
      estMins: activeJob.estMins,
      actualShopMins,
      actualTotalMins,
      estHourly: +activeJob.estHourly.toFixed(2),
      actualHourly,
      customerArea: (activeJob.custAddr || '').trim(),
    };

    const nextDataset = [entry, ...dataset];
    setDataset(nextDataset);
    saveDataset(nextDataset);

    // Check finishing position (live GPS preferred, else match local street name) for hub guidance
    let finishPos: LatLon | null = !hubOverriddenRef.current ? userGpsRef.current : null;
    if (!finishPos) {
      const areaKey = `${activeJob.custAddr || ''} ${activeJob.dropLabel || ''}`
        .toLowerCase()
        .replace(/['’]/g, '')
        .trim();
      for (const [k, pt] of Object.entries(LOCAL_STREETS)) {
        if (areaKey.includes(k)) {
          finishPos = pt;
          break;
        }
      }
    }

    const advice = finishPos ? getRepositionAdvice(finishPos) : null;
    setRepositionAdvice(advice);
    if (advice) {
      const moveSpeech =
        advice.action === 'stay'
          ? `Stay near ${advice.hubName}.`
          : `Head back to ${advice.hubName}, about ${advice.miles.toFixed(1)} miles.`;
      speakText(`Delivered and logged. Real rate ${actualHourly.toFixed(2)} an hour. ${moveSpeech}`);
    } else {
      speakText(`Delivered and logged. Real rate ${actualHourly.toFixed(2)} an hour.`);
    }

    setActiveJob(null);
    saveActiveJob(null);
    setNowTs(nowMs);
  };

  const handleCancelJob = () => {
    setActiveJob(null);
    saveActiveJob(null);
    if (shiftStats.jobs === 0 && shiftStats.start !== null) {
      const empty: ShiftStats = { earned: 0, jobs: 0, start: null };
      setShiftStats(empty);
      saveShift(empty);
    }
  };

  const handleResetShift = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    const empty: ShiftStats = { earned: 0, jobs: 0, start: null };
    setShiftStats(empty);
    saveShift(empty);
  };

  const handleUndoLastRide = () => {
    if (!dataset.length) return;
    const [removed, ...rest] = dataset;
    setDataset(rest);
    saveDataset(rest);

    // Reverse shift totals if the removed ride belongs to the active shift
    if (shiftStats.start && removed.id >= shiftStats.start) {
      const nextShift: ShiftStats = {
        earned: Math.max(0, +(shiftStats.earned - removed.pay).toFixed(2)),
        jobs: Math.max(0, shiftStats.jobs - 1),
        start: shiftStats.jobs <= 1 ? null : shiftStats.start,
      };
      setShiftStats(nextShift);
      saveShift(nextShift);
    }
  };

  const handleDeleteRide = (id: number) => {
    const target = dataset.find((r) => r.id === id);
    const rest = dataset.filter((r) => r.id !== id);
    setDataset(rest);
    saveDataset(rest);

    if (target && shiftStats.start && target.id >= shiftStats.start) {
      const nextShift: ShiftStats = {
        earned: Math.max(0, +(shiftStats.earned - target.pay).toFixed(2)),
        jobs: Math.max(0, shiftStats.jobs - 1),
        start: shiftStats.jobs <= 1 ? null : shiftStats.start,
      };
      setShiftStats(nextShift);
      saveShift(nextShift);
    }
  };

  const handleImportEntries = (entries: DatasetEntry[]): number => {
    const { merged, added } = mergeDatasets(dataset, entries);
    setDataset(merged);
    saveDataset(merged);
    return added;
  };

  const handleRunDiagnostics = async () => {
    setDiagLoading(true);
    setDiagText('Testing phone APIs...');
    try {
      const report = await runApiDiagnostics({
        hasSpeech: getSpeechConstructor() !== null,
        userGPS,
        gpsWanted,
        selectedHub,
      });
      setDiagText(report);
    } finally {
      setDiagLoading(false);
    }
  };

  const shiftElapsedMins = shiftStats.start
    ? Math.max(0, Math.floor((nowTs - shiftStats.start) / 60000))
    : 0;
  const shiftElapsedText = shiftStats.start
    ? shiftElapsedMins >= 60
      ? `${Math.floor(shiftElapsedMins / 60)}h ${shiftElapsedMins % 60}m`
      : `${shiftElapsedMins}m`
    : null;
  const shiftHrs = shiftStats.start ? Math.max((nowTs - shiftStats.start) / 3600000, 0.15) : 0;
  const shiftRate = shiftHrs > 0 && shiftStats.earned > 0 ? shiftStats.earned / shiftHrs : 0;

  const nearestHubName = selectedHub === 'none' ? '0 mi Off' : HUBS[selectedHub].name;
  const liveStartText = hubOverridden
    ? `Override: ${nearestHubName}`
    : gpsStatus === 'on'
      ? `Live GPS (${nearestHubName})`
      : gpsStatus === 'locating'
        ? `Locating… (${nearestHubName})`
        : nearestHubName;

  const activeBase = isPeak ? settings.peakHourly : settings.offPeakHourly;
  const activeFlexFloor = settings.offPeakHourly * 0.95;

  const displayVerdict: VerdictDisplay =
    verdict.tone === 'idle' && verdict.payText === '—'
      ? {
          ...verdict,
          rate: `£${activeBase.toFixed(2)}+`,
          reason: isPeak
            ? peakLocked
              ? `Peak locked (12:00–14:00 & 17:00–19:30) · strict £${settings.peakHourly.toFixed(2)}/hr floor.`
              : `Peak active (manual) · strict £${settings.peakHourly.toFixed(2)}/hr floor.`
            : `Off-peak auto: £${settings.offPeakHourly.toFixed(2)}/hr floor (5% flex down to £${activeFlexFloor.toFixed(2)}).`,
          payText: liveStartText,
        }
      : verdict;

  const gpsLabel =
    gpsStatus === 'on'
      ? 'GPS: ON'
      : gpsStatus === 'locating'
        ? 'Locating...'
        : gpsStatus === 'denied'
          ? 'GPS denied'
          : 'GPS: OFF';

  const peakLabel = peakLocked
    ? 'Peak lock'
    : `${isPeak ? 'Peak now' : 'Off-peak'}${peakOverride === 'auto' ? '' : ' (M)'}`;

  return (
    <div className="min-h-screen bg-[#111214] text-zinc-100">
      <div className="mx-auto w-full max-w-md lg:max-w-5xl px-3 sm:px-4 py-3 pb-10 flex flex-col gap-3">
        <header className="flex items-center justify-between gap-2 py-1 min-w-0">
          <div className="flex items-center gap-1 font-extrabold text-[15px] sm:text-lg tracking-tight whitespace-nowrap shrink-0">
            <Zap className="w-4 h-4 text-[#22c55e] shrink-0" />
            <span>RideSense</span>
            <span className="font-mono text-[11px] sm:text-xs font-bold text-[#22c55e] tracking-normal ml-0.5">
              v2.13
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleGps}
              className={`min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold flex items-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                gpsStatus === 'on'
                  ? 'border-[#38bdf8] bg-[#38bdf8]/15 text-sky-200'
                  : gpsStatus === 'denied'
                    ? 'border-[#ef4444]/60 bg-[#241214] text-red-200'
                    : 'border-[#2c3038] bg-[#1a1c20] text-zinc-300'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5 shrink-0" />
              <span>{gpsLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleCyclePeak}
              className={`min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                isPeak
                  ? 'border-[#f59e0b] bg-[#f59e0b]/15 text-amber-200'
                  : 'border-[#2c3038] bg-[#1a1c20] text-zinc-300'
              }`}
            >
              {peakLocked && <Lock className="w-3 h-3 shrink-0" />}
              <span>{peakLabel}</span>
            </button>
          </div>
        </header>

        <PWAUpdateBanner />
        <OfflineBanner />

        <div className="rounded-xl bg-[#1a1c20] border border-[#2c3038] px-3 py-2 flex items-center justify-between gap-2">
          <div className="text-[12.5px] sm:text-[13px] font-bold text-zinc-200 tabular-nums truncate">
            <strong className="text-[#22c55e]">£{shiftStats.earned.toFixed(2)}</strong>
            {' · '}
            {shiftStats.jobs} {shiftStats.jobs === 1 ? 'job' : 'jobs'}
            {shiftElapsedText ? ` · ${shiftElapsedText}` : ''}
            {' · '}
            £{shiftRate.toFixed(2)}/hr
          </div>

          <button
            type="button"
            onClick={handleResetShift}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
              confirmReset
                ? 'bg-[#ef4444] border-[#ef4444] text-white'
                : 'bg-[#24272e] border-[#2c3038] text-zinc-200 hover:bg-[#2c3038]'
            }`}
          >
            <RotateCcw className="w-3 h-3 shrink-0" />
            <span>{confirmReset ? 'Confirm' : 'Reset'}</span>
          </button>
        </div>

        <main className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          <div className="lg:col-span-7 flex flex-col gap-3">
            {activeJob && (
              <ActiveJobPanel
                job={activeJob}
                nowTs={nowTs}
                onGotFood={handleGotFood}
                onSpeakCustomer={() => startMic('customer')}
                onCustAddrChange={handleCustAddrChange}
                onDelivered={handleDelivered}
                onCancel={handleCancelJob}
              />
            )}

            {repositionAdvice && (
              <section
                className={`rounded-2xl border-2 px-4 py-3 flex items-center justify-between gap-3 ${
                  repositionAdvice.action === 'stay'
                    ? 'border-[#22c55e] bg-[#0f1f16]'
                    : 'border-[#f59e0b] bg-[#211a0d]'
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`text-sm font-extrabold flex items-center gap-1.5 ${
                      repositionAdvice.action === 'stay' ? 'text-[#22c55e]' : 'text-[#f59e0b]'
                    }`}
                  >
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {repositionAdvice.action === 'stay'
                        ? `Stay near ${repositionAdvice.hubName}`
                        : `Head to ${repositionAdvice.hubName}`}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-300 mt-0.5 tabular-nums">
                    {repositionAdvice.action === 'stay'
                      ? `In hub zone (${repositionAdvice.miles.toFixed(2)} mi away)`
                      : `~${repositionAdvice.miles.toFixed(2)} mi back to nearest busy zone`}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {repositionAdvice.action === 'move' && (
                    <a
                      href={repositionAdvice.mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 rounded-xl bg-[#f59e0b] text-[#241402] text-xs font-extrabold flex items-center gap-1 whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5 shrink-0" />
                      <span>Map</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setRepositionAdvice(null)}
                    aria-label="Dismiss hub tip"
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-[#14161a] border border-[#2c3038] text-zinc-300 flex items-center justify-center cursor-pointer hover:text-zinc-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </section>
            )}

            <div ref={verdictRef} className="scroll-mt-3">
              <VerdictCard verdict={displayVerdict} onAccept={handleAcceptOffer} />
            </div>

            <div className="flex flex-col gap-2">
              <div
                className={`text-center text-xs font-semibold rounded-xl px-3 py-1.5 transition-colors ${
                  listening
                    ? 'bg-[#241214] border border-[#ef4444] text-red-200'
                    : 'text-zinc-400'
                }`}
              >
                {listening
                  ? activeSpeechTarget === 'customer'
                    ? 'Listening: say customer street or postcode'
                    : 'Listening: pay · shop · "to street"'
                  : 'Speak: Pay (£) · Shop · "to street"'}
              </div>

              <button
                type="button"
                onClick={() => startMic('offer')}
                className={`w-full min-h-[88px] rounded-2xl px-4 py-4 font-extrabold text-lg flex flex-col items-center justify-center gap-1 cursor-pointer active:scale-[0.99] transition-all ${
                  listening
                    ? 'bg-[#ef4444] text-white'
                    : 'bg-[#22c55e] text-[#041d0e]'
                }`}
              >
                <span className="flex items-center gap-2">
                  {listening ? (
                    <MicOff className="w-5 h-5 shrink-0" />
                  ) : (
                    <Mic className="w-5 h-5 shrink-0" />
                  )}
                  <span>{listening ? 'Listening...' : 'Tap & speak offer'}</span>
                </span>
                <span className="text-xs font-semibold opacity-85">
                  e.g. &ldquo;5.30 McDonald&rsquo;s Kirkley to Cambridge Road&rdquo;
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleWakeLock}
                className={`flex-1 min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  wakeLockOn
                    ? 'border-[#f59e0b] bg-[#f59e0b]/15 text-amber-200'
                    : 'border-[#2c3038] bg-[#1a1c20] text-zinc-300'
                }`}
              >
                <Sun className="w-3.5 h-3.5 shrink-0" />
                <span>{wakeLockOn ? 'Screen awake' : 'Keep awake'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAdvancedSettings((prev) => !prev)}
                className={`lg:hidden flex-1 min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  showAdvancedSettings
                    ? 'border-[#38bdf8] bg-[#38bdf8]/15 text-zinc-50'
                    : 'border-[#2c3038] bg-[#1a1c20] text-zinc-300'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>{showAdvancedSettings ? 'Hide settings' : 'Settings'}</span>
              </button>
            </div>

            {transcript && (
              <p className="text-xs text-zinc-400 text-center min-h-[18px]">
                {transcript}
              </p>
            )}
          </div>

          <div className="lg:col-span-5 flex flex-col gap-3">
            <SettingsPanel
              selectedHub={selectedHub}
              onSelectHub={handleSelectHub}
              gpsStatus={gpsStatus}
              hubOverridden={hubOverridden}
              onClearHubOverride={handleClearHubOverride}
              nearestHubName={nearestHubName}
              returnMode={returnMode}
              onSelectReturnMode={setReturnMode}
              settings={settings}
              onUpdateSetting={handleUpdateSetting}
              manualText={manualText}
              onManualTextChange={setManualText}
              onRunManualTest={handleRunManualTest}
              diagText={diagText}
              diagLoading={diagLoading}
              onRunDiagnostics={handleRunDiagnostics}
              showAdvanced={showAdvancedSettings}
            />

            <DatasetPanel
              dataset={dataset}
              onUndoLast={handleUndoLastRide}
              onDeleteEntry={handleDeleteRide}
              onImportEntries={handleImportEntries}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
