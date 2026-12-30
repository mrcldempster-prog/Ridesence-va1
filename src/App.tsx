import {
  LocateFixed,
  Lock,
  Mic,
  MicOff,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DatasetPanel } from './components/DatasetPanel';
import { OfflineBanner, PWAUpdateBanner } from './components/PWAInstallButton';
import { QUICK_SHOP_OPTIONS, QuickCheckPad, type QuickShopOption } from './components/QuickCheckPad';
import { SettingsPanel } from './components/SettingsPanel';
import { VerdictCard } from './components/VerdictCard';
import { HUBS, ROUGH_PICKUP_AREAS, type RoughAreaKey } from './data/lowestoft';
import type {
  DatasetEntry,
  HubKey,
  LatLon,
  OfferSnapshot,
  PeakOverride,
  ReturnMode,
  RideSettings,
  ShiftStats,
  VerdictDisplay,
} from './types';
import {
  evaluateOffer,
  evaluateQuickOffer,
  formatLocalDate,
  getNearestHubKey,
  isPeakTime,
  isScheduledPeakWindow,
  parseOfferTranscript,
  speakText,
} from './utils/parser';
import { getCyclingMiles, runApiDiagnostics, straightMiles } from './utils/routing';
import {
  loadDataset,
  loadGpsWanted,
  loadHub,
  loadSettings,
  loadShift,
  mergeDatasets,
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
  const [quickPay, setQuickPay] = useState<number>(5.0);
  const [quickMiles, setQuickMiles] = useState<number>(1.5);
  const [quickIsStack, setQuickIsStack] = useState<boolean>(false);
  const [quickShop, setQuickShop] = useState<QuickShopOption>(() => QUICK_SHOP_OPTIONS[0]);
  const [quickRoughArea, setQuickRoughArea] = useState<RoughAreaKey>('town');
  const [quickApproach, setQuickApproach] = useState<{ miles: number; exact: boolean; source: string }>({
    miles: 0,
    exact: false,
    source: 'Est',
  });
  const [inputMode, setInputMode] = useState<'quick' | 'voice'>('quick');
  const [voiceOffer, setVoiceOffer] = useState<OfferSnapshot | null>(null);
  const [voiceSpoken, setVoiceSpoken] = useState<string>('');
  const [loggedKey, setLoggedKey] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string>('');
  const [listening, setListening] = useState<boolean>(false);
  const [manualText, setManualText] = useState<string>(
    "5.30 McDonald's Kirkley to Cambridge Road"
  );
  const [diagText, setDiagText] = useState<string | null>(null);
  const [diagLoading, setDiagLoading] = useState<boolean>(false);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState<boolean>(false);
  const [wakeLockOn, setWakeLockOn] = useState<boolean>(false);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  const [voiceVerdict, setVoiceVerdict] = useState<VerdictDisplay>(() => {
    const initial = loadSettings();
    return {
      tone: 'idle',
      label: 'READY',
      rate: `£${(isPeakTime('auto') ? initial.peakHourly : initial.offPeakHourly).toFixed(2)}+`,
      reason: 'Tap Pay, Shop, and Miles below for an instant verdict.',
      payText: '—',
      milesText: '—',
      timeText: '—',
      endZoneText: '—',
      canLog: false,
    };
  });

  const gpsWatchRef = useRef<number | null>(null);
  const verdictRef = useRef<HTMLDivElement | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const wakeWantedRef = useRef<boolean>(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const userGpsRef = useRef<LatLon | null>(userGPS);
  const selectedHubRef = useRef<HubKey>(selectedHub);
  const gpsWantedRef = useRef<boolean>(gpsWanted);
  const hubOverriddenRef = useRef<boolean>(hubOverridden);
  const lastGpsAccuracyRef = useRef<number>(Infinity);
  const returnModeRef = useRef<ReturnMode>(returnMode);
  const peakOverrideRef = useRef<PeakOverride>(peakOverride);
  const settingsRef = useRef<RideSettings>(settings);
  const datasetRef = useRef<DatasetEntry[]>(dataset);

  userGpsRef.current = userGPS;
  selectedHubRef.current = selectedHub;
  gpsWantedRef.current = gpsWanted;
  hubOverriddenRef.current = hubOverridden;
  returnModeRef.current = returnMode;
  peakOverrideRef.current = peakOverride;
  settingsRef.current = settings;
  datasetRef.current = dataset;

  const currentNow = new Date(nowTs);
  const peakLocked = isScheduledPeakWindow(currentNow);
  const isPeak = isPeakTime(peakOverride, currentNow);

  const activeFromPos = hubOverridden
    ? selectedHub !== 'none'
      ? HUBS[selectedHub]
      : null
    : userGPS || (selectedHub !== 'none' ? HUBS[selectedHub] : null);

  const activeStartSource =
    !hubOverridden && userGPS
      ? 'Live GPS'
      : selectedHub !== 'none'
        ? HUBS[selectedHub].name
        : '0 mi Off';

  const activeRoughArea =
    ROUGH_PICKUP_AREAS.find((a) => a.key === quickRoughArea) ?? ROUGH_PICKUP_AREAS[0];

  const effectiveQuickVendor = useMemo(() => {
    if (!quickShop.usesRoughArea) return quickShop.vendor;
    return {
      ...quickShop.vendor,
      lat: activeRoughArea.lat,
      lon: activeRoughArea.lon,
    };
  }, [quickShop, activeRoughArea]);

  // Fetch approach distance once per shop / rough area / position change (0ms estimate first, road miles when ready)
  useEffect(() => {
    if (!activeFromPos || effectiveQuickVendor.lat === null || effectiveQuickVendor.lon === null) {
      setQuickApproach({
        miles: 0,
        exact: false,
        source: quickShop.usesRoughArea && activeRoughArea.key === 'near' ? 'Near' : 'Off',
      });
      return;
    }

    const straight = straightMiles(
      activeFromPos.lat,
      activeFromPos.lon,
      effectiveQuickVendor.lat,
      effectiveQuickVendor.lon
    );
    if (straight < 0.12) {
      setQuickApproach({ miles: 0, exact: true, source: 'Near' });
      return;
    }

    setQuickApproach({
      miles: +(straight * 1.35).toFixed(2),
      exact: false,
      source: 'Est',
    });

    let cancelled = false;
    getCyclingMiles(activeFromPos, {
      lat: effectiveQuickVendor.lat,
      lon: effectiveQuickVendor.lon,
    }).then((res) => {
      if (!cancelled) {
        setQuickApproach({ miles: res.miles, exact: res.exact, source: res.source });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    effectiveQuickVendor.lat,
    effectiveQuickVendor.lon,
    quickShop.usesRoughArea,
    activeRoughArea.key,
    activeFromPos?.lat,
    activeFromPos?.lon,
  ]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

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
      setTranscript(
        hub === 'none'
          ? 'Approach set to 0 mi (manual override).'
          : `Start area locked to ${HUBS[hub].name}.`
      );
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
      setInputMode('voice');
      setTranscript(`Heard: "${rawText}"`);
      setLoggedKey(null);
      const parsed = parseOfferTranscript(rawText);
      const currentSettings = settingsRef.current;

      if (!parsed.pay || (!parsed.spokenMiles && !parsed.dropQuery)) {
        setVoiceVerdict({
          tone: 'idle',
          label: 'RETRY',
          rate: `£${(isPeakTime(peakOverrideRef.current) ? currentSettings.peakHourly : currentSettings.offPeakHourly).toFixed(2)}+`,
          reason: "Say: Pay + Shop + 'to Street' (or miles).",
          payText: '—',
          milesText: '—',
          timeText: '—',
          endZoneText: '—',
          canLog: false,
        });
        setVoiceOffer(null);
        setVoiceSpoken('Need pay and either street or miles.');
        speakText('Need pay and either street or miles.');
        return;
      }

      setVoiceVerdict((prev) => ({
        ...prev,
        tone: 'routing',
        label: 'CHECKING...',
        canLog: false,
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

      setVoiceVerdict(result.verdict);
      setVoiceOffer(result.offer);
      setVoiceSpoken(result.spoken);
      speakText(result.spoken);
    },
    [getOneShotGPS]
  );

  useEffect(() => {
    const SpeechCtor = getSpeechConstructor();
    if (!SpeechCtor) return;

    const rec = new SpeechCtor();
    rec.lang = 'en-GB';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = (e) => {
      setListening(false);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setTranscript('Microphone blocked. Allow mic permission in Chrome or type it in Settings.');
      } else if (e.error === 'no-speech') {
        setTranscript('No speech heard — wait 1s after tapping for earbuds to connect.');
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

  const startMic = () => {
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
    verdictRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    void handleVoiceInput(manualText);
  };

  const quickResult = useMemo(
    () =>
      evaluateQuickOffer({
        pay: quickPay,
        vendor: effectiveQuickVendor,
        offerMiles: quickMiles,
        approachMiles: quickApproach.miles,
        appSource:
          quickShop.usesRoughArea && activeRoughArea.key !== 'near'
            ? `${activeRoughArea.label} · ${quickApproach.source}`
            : quickApproach.source,
        appExact: quickApproach.exact,
        peak: isPeak,
        startSource: activeStartSource,
        returnMode,
        settings,
        dataset,
        isStack: quickIsStack,
      }),
    [
      quickPay,
      effectiveQuickVendor,
      quickShop.usesRoughArea,
      activeRoughArea,
      quickMiles,
      quickApproach,
      isPeak,
      activeStartSource,
      returnMode,
      settings,
      dataset,
      quickIsStack,
    ]
  );

  const activeOffer = inputMode === 'quick' ? quickResult.offer : voiceOffer;
  const activeSpoken = inputMode === 'quick' ? quickResult.spoken : voiceSpoken;
  const activeOfferKey = activeOffer
    ? `${inputMode}|${activeOffer.pay.toFixed(2)}|${activeOffer.vendorName}|${quickShop.usesRoughArea ? quickRoughArea : 'pin'}|${activeOffer.offerMiles}|${activeOffer.isPeak}|${quickIsStack ? 'stack' : 'single'}`
    : null;
  const isCurrentOfferLogged = activeOfferKey !== null && loggedKey === activeOfferKey;

  const handleLogOffer = () => {
    if (!activeOffer || isCurrentOfferLogged || !activeOfferKey) return;
    const now = new Date();
    const nowMs = now.getTime();
    const startTs = shiftStats.start || nowMs;
    const updatedShift: ShiftStats = {
      earned: +(shiftStats.earned + activeOffer.pay).toFixed(2),
      jobs: shiftStats.jobs + 1,
      start: startTs,
    };
    setShiftStats(updatedShift);
    saveShift(updatedShift);

    const entry: DatasetEntry = {
      id: nowMs,
      iso: now.toISOString(),
      date: formatLocalDate(now),
      year: now.getFullYear(),
      month: now.toLocaleString('en-GB', { month: 'short' }),
      day: now.toLocaleString('en-GB', { weekday: 'short' }),
      hour: now.getHours(),
      peak: activeOffer.isPeak ? 'Peak' : 'Off-Peak',
      vendor: activeOffer.vendorName,
      pay: +activeOffer.pay.toFixed(2),
      approachMi: activeOffer.approachMiles,
      offerMi: activeOffer.offerMiles,
      returnMi: activeOffer.deadhead,
      totalMi: +(activeOffer.approachMiles + activeOffer.offerMiles + activeOffer.deadhead).toFixed(2),
      estMins: activeOffer.estMins,
      actualShopMins: null,
      actualTotalMins: activeOffer.estMins,
      estHourly: +activeOffer.estHourly.toFixed(2),
      actualHourly: +activeOffer.estHourly.toFixed(2),
      customerArea: (activeOffer.dropLabel || '').trim(),
    };

    const nextDataset = [entry, ...dataset];
    setDataset(nextDataset);
    saveDataset(nextDataset);
    setLoggedKey(activeOfferKey);
    setNowTs(nowMs);
    speakText(`Logged ${activeOffer.pay.toFixed(2)}.`);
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
  const displayVerdict: VerdictDisplay = inputMode === 'quick' ? quickResult.verdict : voiceVerdict;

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
      <div className="mx-auto w-full max-w-md lg:max-w-5xl px-2.5 sm:px-4 py-2 pb-6 flex flex-col gap-2">
        <header className="flex items-center justify-between gap-1.5 min-w-0">
          <div className="flex items-center gap-1 font-extrabold text-[15px] sm:text-lg tracking-tight whitespace-nowrap shrink-0">
            <Zap className="w-4 h-4 text-[#22c55e] shrink-0" />
            <span>RideSense</span>
            <span className="font-mono text-[11px] sm:text-xs font-bold text-[#22c55e] tracking-normal ml-0.5">
              v3.9
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleGps}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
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
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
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

        <div className="rounded-lg bg-[#1a1c20] border border-[#2c3038] px-2.5 py-1.5 flex items-center justify-between gap-2">
          <div className="text-[11.5px] font-bold text-zinc-200 tabular-nums truncate">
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
            className={`min-h-[28px] px-2 py-1 rounded-md border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
              confirmReset
                ? 'bg-[#ef4444] border-[#ef4444] text-white'
                : 'bg-[#24272e] border-[#2c3038] text-zinc-200 hover:bg-[#2c3038]'
            }`}
          >
            <RotateCcw className="w-3 h-3 shrink-0" />
            <span>{confirmReset ? 'Confirm' : 'Reset'}</span>
          </button>
        </div>

        <main className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
          <div className="lg:col-span-7 flex flex-col gap-2">
            <QuickCheckPad
              pay={quickPay}
              miles={quickMiles}
              roadFactor={settings.roadFactor}
              isStack={quickIsStack}
              selectedShopName={quickShop.vendorName}
              roughAreaKey={quickRoughArea}
              onPayChange={(next) => {
                setQuickPay(next);
                setInputMode('quick');
              }}
              onMilesChange={(next) => {
                setQuickMiles(next);
                setInputMode('quick');
              }}
              onToggleStack={() => {
                setQuickIsStack((prev) => !prev);
                setInputMode('quick');
              }}
              onShopChange={(opt) => {
                setQuickShop(opt);
                if (opt.usesRoughArea && opt.defaultAreaKey) {
                  setQuickRoughArea(opt.defaultAreaKey);
                }
                setInputMode('quick');
              }}
              onRoughAreaChange={(areaKey) => {
                setQuickRoughArea(areaKey);
                setInputMode('quick');
              }}
            />

            <div ref={verdictRef} className="scroll-mt-3">
              <VerdictCard
                verdict={displayVerdict}
                offerPay={activeOffer ? activeOffer.pay : null}
                logged={isCurrentOfferLogged}
                onLog={handleLogOffer}
                onSpeak={activeSpoken ? () => speakText(activeSpoken) : undefined}
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={startMic}
                className={`flex-1 min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  listening
                    ? 'border-[#ef4444] bg-[#ef4444] text-white'
                    : 'border-[#2c3038] bg-[#1a1c20] text-zinc-300 hover:text-zinc-100'
                }`}
              >
                {listening ? (
                  <MicOff className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Mic className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{listening ? 'Listening...' : 'Voice'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleWakeLock}
                className={`flex-1 min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  wakeLockOn
                    ? 'border-[#f59e0b] bg-[#f59e0b]/15 text-amber-200'
                    : 'border-[#2c3038] bg-[#1a1c20] text-zinc-300'
                }`}
              >
                <Sun className="w-3.5 h-3.5 shrink-0" />
                <span>{wakeLockOn ? 'Awake' : 'Keep awake'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAdvancedSettings((prev) => !prev)}
                className={`lg:hidden flex-1 min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  showAdvancedSettings
                    ? 'border-[#38bdf8] bg-[#38bdf8]/15 text-zinc-50'
                    : 'border-[#2c3038] bg-[#1a1c20] text-zinc-300'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>{showAdvancedSettings ? 'Hide' : 'Settings'}</span>
              </button>
            </div>

            {transcript && (
              <p className="text-[11px] text-zinc-400 text-center">
                {transcript}
              </p>
            )}
          </div>

          <div className="lg:col-span-5 flex flex-col gap-2">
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
