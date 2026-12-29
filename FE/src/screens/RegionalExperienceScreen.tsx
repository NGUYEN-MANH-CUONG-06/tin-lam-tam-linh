import React, {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Anchor,
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  Copy,
  Flame,
  Heart,
  Landmark,
  Music,
  Pause,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  VolumeX,
  Waves,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Textarea } from "@/src/components/ui/textarea";
import { UnverifiedImage } from "../components/UnverifiedImage";
import { SceneErrorBoundary } from "../components/SceneErrorBoundary";
import { SchoolSupportNotice } from "../components/SchoolSupportNotice";
import { CHAU_VAN_RECORDINGS } from "../data/chauVanAudio";
import {
  loadCultureArticles,
  type RemoteContentItem,
} from "../data/contentService";
import type { ReleasedLanternWish } from "../data/wishReleaseSession";
import {
  CENTRAL_SEA_FACTS,
  CHAU_VAN_ENSEMBLE_FACTS,
  CHAU_VAN_VERSES,
  REGIONAL_CONFIGS,
  REGIONAL_CROSS_LINKS,
  SEA_PRAYER_INTENTS,
  SOUTHERN_CULTURE_FACTS,
  SOUTHERN_FOLK_VERSES,
  SOUTHERN_HIGHLIGHTS,
  filterRegionalArticles,
  formatRegionalArticleMeta,
  formatSeaPrayerWishContent,
  formatSouthernLanternWishContent,
  type RegionalExperienceKind,
  type RegionalIconKey,
} from "../data/regionalExperienceData";
import "../styles/RegionalExperienceScreen.css";

export type { RegionalExperienceKind };

const SouthernRiverScene = lazy(() =>
  import("../components/SouthernRiverScene").then((module) => ({
    default: module.SouthernRiverScene,
  })),
);
const CentralSeaScene = lazy(() => import("../components/CentralSeaScene"));
const NorthernShrineScene = lazy(
  () => import("../components/NorthernShrineScene"),
);

export interface RegionalExperienceScreenProps {
  kind: RegionalExperienceKind;
  drafts: Map<string, { text: string; prayer: string }>;
  currentUserEmail?: string;
  isLoggedIn?: boolean;
  onBack: () => void;
  onBackToCulture?: () => void;
  onGoToWish?: () => void;
  onGoToMembership?: () => void;
  onNavigateRegion?: (kind: RegionalExperienceKind) => void;
  onSaveToCorner?: (
    content: string,
    category: string,
    requestId?: string,
  ) => Promise<boolean>;
  onGoToAccount?: () => void;
  onGoToLogin?: () => void;
  onSelectArticle?: (articleId: string) => void;
}

function renderRegionalIcon(icon: RegionalIconKey, className = "h-4 w-4") {
  switch (icon) {
    case "landmark":
      return <Landmark className={className} />;
    case "waves":
      return <Waves className={className} />;
    case "music":
      return <Music className={className} />;
    case "heart":
      return <Heart className={className} />;
    case "anchor":
      return <Anchor className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "flame":
      return <Flame className={className} />;
    case "compass":
    default:
      return <Compass className={className} />;
  }
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext ||
    null
  );
}

export const RegionalExperienceScreen: React.FC<RegionalExperienceScreenProps> = ({
  kind: initialKind,
  drafts,
  currentUserEmail,
  isLoggedIn = Boolean(currentUserEmail),
  onBack,
  onBackToCulture,
  onGoToWish,
  onGoToMembership,
  onNavigateRegion,
  onSaveToCorner,
  onGoToAccount,
  onGoToLogin,
  onSelectArticle,
}) => {
  const [activeKind, setActiveKind] =
    useState<RegionalExperienceKind>(initialKind);

  useEffect(() => {
    setActiveKind(initialKind);
  }, [initialKind]);

  const config = REGIONAL_CONFIGS[activeKind];
  const accountId = currentUserEmail?.trim().toLowerCase() || "guest";
  const noteStorageKey = `tltl-regional-note-${accountId}-${activeKind}`;
  const southernWishesKey = `tltl-southern-wishes-${accountId}`;

  // Reflection & Sea Prayer state
  const [note, setNote] = useState("");
  const [savedNote, setSavedNote] = useState("");
  const [noteSavedSuccess, setNoteSavedSuccess] = useState(false);
  const [noteSavedToAccount, setNoteSavedToAccount] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState("");
  const [noteCopied, setNoteCopied] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [noteRequestId, setNoteRequestId] = useState<string>(() =>
    crypto.randomUUID(),
  );

  // Chau Van state
  const [activeVerseIndex, setActiveVerseIndex] = useState(0);
  const [isPlayingChauVanAudio, setIsPlayingChauVanAudio] = useState(false);

  // Southern Culture state
  const [activeSouthernVerseIndex, setActiveSouthernVerseIndex] = useState(0);
  const [southernLanternWishes, setSouthernLanternWishes] = useState<
    ReleasedLanternWish[]
  >(() => {
    try {
      const raw = sessionStorage.getItem(`tltl-southern-wishes-${accountId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter(
            (item): item is ReleasedLanternWish =>
              Boolean(item) &&
              typeof item.text === "string" &&
              typeof item.royal === "boolean",
          )
        : [];
    } catch {
      return [];
    }
  });
  const [southernReleaseNotice, setSouthernReleaseNotice] = useState("");
  const [southernSavedToAccount, setSouthernSavedToAccount] = useState(false);

  // Sea Prayer state
  const [selectedSeaIntent, setSelectedSeaIntent] = useState(
    SEA_PRAYER_INTENTS[0].id,
  );
  const [seaPrayerWish, setSeaPrayerWish] = useState("");
  const [hasOfferedSeaPrayer, setHasOfferedSeaPrayer] = useState(false);
  const [seaSaving, setSeaSaving] = useState(false);
  const [seaSavedToAccount, setSeaSavedToAccount] = useState(false);
  const [seaReleaseCount, setSeaReleaseCount] = useState(0);
  const [seaRequestId, setSeaRequestId] = useState<string>(() =>
    crypto.randomUUID(),
  );
  const [seaError, setSeaError] = useState("");
  const [isPlayingSeaSound, setIsPlayingSeaSound] = useState(false);

  // Backend culture articles state
  const [relatedArticles, setRelatedArticles] = useState<RemoteContentItem[]>(
    [],
  );
  const [loadingArticles, setLoadingArticles] = useState(true);

  // Web Audio refs (strongly typed, zero `any`)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [readyKey, setReadyKey] = useState("");
  const prayer = hasOfferedSeaPrayer ? "" : seaPrayerWish;
  const dirty = note !== savedNote || Boolean(prayer.trim());

  const stopAudioSynthesizer = () => {
    if (soundIntervalRef.current !== null) {
      clearInterval(soundIntervalRef.current);
      soundIntervalRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      try {
        void audioCtxRef.current.close().catch(() => {});
      } catch {
        // Ignore close errors
      }
      audioCtxRef.current = null;
    }
    setIsPlayingChauVanAudio(false);
    setIsPlayingSeaSound(false);
  };

  useLayoutEffect(() => {
    const draft = drafts.get(noteStorageKey);
    setSeaPrayerWish(draft?.prayer ?? "");
    setHasOfferedSeaPrayer(false);
    setReadyKey(noteStorageKey);
    setNoteError("");
    setSeaError("");
    setConfirmingDiscard(false);
    setNoteSavedToAccount(false);
    setNoteRequestId(crypto.randomUUID());
    try {
      const stored = sessionStorage.getItem(noteStorageKey) || "";
      setNote(draft?.text ?? stored);
      setSavedNote(stored);
      setNoteSavedSuccess(false);
    } catch {
      setNoteError("Không đọc được ghi chú tạm trong tab này.");
      setNote(draft?.text ?? "");
      setSavedNote("");
    }
  }, [noteStorageKey, drafts]);

  useLayoutEffect(() => {
    if (readyKey !== noteStorageKey) return;
    if (dirty) drafts.set(noteStorageKey, { text: note, prayer });
    else drafts.delete(noteStorageKey);
  }, [readyKey, noteStorageKey, drafts, dirty, note, prayer]);

  useEffect(() => {
    stopAudioSynthesizer();
    return () => {
      stopAudioSynthesizer();
    };
  }, [activeKind]);

  useEffect(() => {
    let active = true;
    setLoadingArticles(true);
    void loadCultureArticles()
      .then((items) => {
        if (!active) return;
        setRelatedArticles(filterRegionalArticles(items, config.regionLabel, 3));
      })
      .catch(() => {
        if (!active) return;
        setRelatedArticles([]);
      })
      .finally(() => {
        if (active) setLoadingArticles(false);
      });
    return () => {
      active = false;
    };
  }, [config.regionLabel]);

  const playWarmWoodClapper = (
    ctx: AudioContext,
    time: number,
    baseFreq: number,
    volume: number,
  ) => {
    // Filtered short woody noise click
    const bufferLen = Math.floor(ctx.sampleRate * 0.045);
    const buffer = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferLen; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferLen * 0.24));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(baseFreq * 1.9, time);
    filter.Q.setValueAtTime(4.2, time);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(volume * 0.7, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(time);

    // Warm resonant wood body tone
    const osc = ctx.createOscillator();
    const toneGain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(baseFreq, time);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.62, time + 0.065);

    toneGain.gain.setValueAtTime(volume, time);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);

    osc.connect(toneGain);
    toneGain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.09);
  };

  const playWarmTempleBell = (ctx: AudioContext, time: number) => {
    const partials = [
      { freq: 264, gain: 0.13, decay: 2.8 },
      { freq: 528, gain: 0.065, decay: 2.1 },
    ];
    partials.forEach(({ freq, gain, decay }) => {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, time);
      gainNode.gain.setValueAtTime(0.0001, time);
      gainNode.gain.linearRampToValueAtTime(gain, time + 0.025);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, time + decay);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + decay + 0.04);
    });
  };

  const toggleChauVanAudio = () => {
    if (isPlayingChauVanAudio) {
      stopAudioSynthesizer();
      return;
    }
    stopAudioSynthesizer();

    try {
      const AudioCtx = getAudioContextConstructor();
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      void ctx.resume().catch(() => {});
      audioCtxRef.current = ctx;
      setIsPlayingChauVanAudio(true);

      let beat = 0;
      playWarmTempleBell(ctx, ctx.currentTime + 0.02);

      soundIntervalRef.current = setInterval(() => {
        if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
          return;
        }
        const now = audioCtxRef.current.currentTime;
        if (beat % 8 === 0) {
          playWarmTempleBell(audioCtxRef.current, now);
        }
        if (beat % 2 === 0) {
          playWarmWoodClapper(audioCtxRef.current, now, 520, 0.14);
        } else {
          playWarmWoodClapper(audioCtxRef.current, now, 390, 0.1);
        }
        beat = (beat + 1) % 16;
      }, 640);
    } catch {
      setIsPlayingChauVanAudio(false);
    }
  };

  const toggleAmbientWaterSound = () => {
    if (isPlayingSeaSound) {
      stopAudioSynthesizer();
      return;
    }
    stopAudioSynthesizer();

    try {
      const AudioCtx = getAudioContextConstructor();
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      void ctx.resume().catch(() => {});
      audioCtxRef.current = ctx;
      setIsPlayingSeaSound(true);

      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i += 1) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const isRiver = activeKind === "southern-culture";
      const lowFreq = isRiver ? 220 : 240;
      const highFreq = isRiver ? 410 : 660;
      const lowGain = isRiver ? 0.07 : 0.1;
      const highGain = isRiver ? 0.13 : 0.22;
      const intervalMs = isRiver ? 4800 : 3600;
      const rampSec = isRiver ? 4.4 : 3.2;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(isRiver ? 260 : 300, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(isRiver ? 0.09 : 0.14, ctx.currentTime);

      whiteNoise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      whiteNoise.start();

      let waveUp = true;
      soundIntervalRef.current = setInterval(() => {
        if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
          return;
        }
        const now = audioCtxRef.current.currentTime;
        if (waveUp) {
          filter.frequency.exponentialRampToValueAtTime(highFreq, now + rampSec);
          gain.gain.linearRampToValueAtTime(highGain, now + rampSec);
        } else {
          filter.frequency.exponentialRampToValueAtTime(
            lowFreq,
            now + rampSec + 0.4,
          );
          gain.gain.linearRampToValueAtTime(lowGain, now + rampSec + 0.4);
        }
        waveUp = !waveUp;
      }, intervalMs);
    } catch {
      setIsPlayingSeaSound(false);
    }
  };

  const handleToggleAudio =
    activeKind === "chau-van" ? toggleChauVanAudio : toggleAmbientWaterSound;
  const isAudioPlaying =
    activeKind === "chau-van" ? isPlayingChauVanAudio : isPlayingSeaSound;

  const handleSaveNote = async () => {
    const cleanNote = note.trim();
    if (!cleanNote || noteSaving) return;

    setNoteError("");
    setNoteSavedToAccount(false);

    if (isLoggedIn && onSaveToCorner) {
      setNoteSaving(true);
      try {
        const ok = await onSaveToCorner(
          cleanNote,
          config.wishCategory,
          noteRequestId,
        );
        if (!ok) {
          setNoteError(
            "Chưa lưu được vào Góc của tôi lúc này. Nội dung vẫn được giữ nguyên để bạn thử lại.",
          );
          return;
        }
        try {
          sessionStorage.setItem(noteStorageKey, cleanNote);
        } catch {
          // Ignore session storage warning when BE save succeeded
        }
        setSavedNote(cleanNote);
        setNote(cleanNote);
        setNoteSavedSuccess(true);
        setNoteSavedToAccount(true);
        setConfirmingDiscard(false);
        setNoteRequestId(crypto.randomUUID());
      } catch {
        setNoteError(
          "Không kết nối được máy chủ. Nội dung vẫn còn nguyên trong ô nhập.",
        );
      } finally {
        setNoteSaving(false);
      }
      return;
    }

    try {
      sessionStorage.setItem(noteStorageKey, cleanNote);
      setSavedNote(cleanNote);
      setNote(cleanNote);
      setNoteSavedSuccess(true);
      setConfirmingDiscard(false);
    } catch {
      setNoteError(
        "Chưa lưu tạm được trong tab này. Bạn hãy sao chép nội dung trước khi rời trang.",
      );
    }
  };

  const handleCopyNote = async () => {
    const text = note.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setNoteCopied(true);
      window.setTimeout(() => setNoteCopied(false), 2000);
    } catch {
      setNoteError("Trình duyệt chưa cho phép sao chép tự động.");
    }
  };

  const handleOfferSeaPrayer = async () => {
    const cleanPrayer = seaPrayerWish.trim();
    if (!cleanPrayer || seaSaving) return;
    setSeaError("");
    setSeaSavedToAccount(false);

    const intent =
      SEA_PRAYER_INTENTS.find((item) => item.id === selectedSeaIntent) ??
      SEA_PRAYER_INTENTS[0];
    const formatted = formatSeaPrayerWishContent(intent.title, cleanPrayer);

    const updatedNote = note.trim()
      ? `${note.trim()}\n\n${formatted}`
      : formatted;
    if (updatedNote.length > 1000) {
      setSeaError(
        "Tổng cảm nhận và lời cầu vượt quá 1.000 ký tự. Hãy rút ngắn rồi thử lại.",
      );
      return;
    }

    if (isLoggedIn && onSaveToCorner) {
      setSeaSaving(true);
      try {
        const ok = await onSaveToCorner(
          formatted,
          config.wishCategory,
          seaRequestId,
        );
        if (!ok) {
          setSeaError(
            "Chưa lưu được vào Góc của tôi lúc này. Lời chúc lành vẫn còn nguyên để bạn thử lại.",
          );
          return;
        }
        setSeaSavedToAccount(true);
        setSeaRequestId(crypto.randomUUID());
      } catch {
        setSeaError(
          "Không kết nối được máy chủ. Lời chúc lành vẫn còn nguyên trong ô nhập.",
        );
        return;
      } finally {
        setSeaSaving(false);
      }
    }

    try {
      sessionStorage.setItem(noteStorageKey, updatedNote);
    } catch {
      if (!isLoggedIn) {
        setSeaError(
          "Chưa lưu được lời cầu. Nội dung vẫn còn trong ô nhập, bạn hãy thử lại.",
        );
        return;
      }
    }

    setSavedNote(updatedNote);
    setNote(updatedNote);
    setNoteError("");
    setNoteSavedSuccess(true);
    setHasOfferedSeaPrayer(true);
    setSeaReleaseCount((n) => n + 1);
  };

  const handleSouthernWishReleased = async (wish: ReleasedLanternWish) => {
    const cleanText = wish.text.trim();
    if (!cleanText) return;

    setSouthernLanternWishes((prev) => {
      const next = [...prev, { text: cleanText, royal: wish.royal }];
      try {
        sessionStorage.setItem(southernWishesKey, JSON.stringify(next));
      } catch {
        // Ignore session storage errors
      }
      return next;
    });

    const formatted = formatSouthernLanternWishContent(cleanText, wish.royal);
    const updatedNote = note.trim()
      ? `${note.trim()}\n\n${formatted}`
      : formatted;
    if (updatedNote.length <= 1000) {
      setNote(updatedNote);
      setSavedNote(updatedNote);
      try {
        sessionStorage.setItem(noteStorageKey, updatedNote);
      } catch {
        // Ignore session storage errors
      }
    }

    setSouthernSavedToAccount(false);
    if (isLoggedIn && onSaveToCorner) {
      try {
        const ok = await onSaveToCorner(
          formatted,
          config.wishCategory,
          crypto.randomUUID(),
        );
        if (ok) {
          setSouthernSavedToAccount(true);
          setSouthernReleaseNotice("Đã thả hoa đăng và lưu vào Góc của tôi");
          return;
        }
      } catch {
        // Fall back to session notice below
      }
    }
    setSouthernReleaseNotice("Đã thả hoa đăng trong phiên hiện tại");
  };

  const activeVerse = CHAU_VAN_VERSES[activeVerseIndex] ?? CHAU_VAN_VERSES[0];
  const activeSouthernVerse =
    SOUTHERN_FOLK_VERSES[activeSouthernVerseIndex] ?? SOUTHERN_FOLK_VERSES[0];
  const otherRegions = useMemo(
    () => REGIONAL_CROSS_LINKS.filter((item) => item.kind !== activeKind),
    [activeKind],
  );

  const navigateSibling = (target: RegionalExperienceKind) => {
    stopAudioSynthesizer();
    if (onNavigateRegion) {
      onNavigateRegion(target);
    } else {
      setActiveKind(target);
    }
  };

  return (
    <div className="screen-shell regional-screen">
      <main className="page-container max-w-7xl">
        {/* Top Breadcrumb + Single Restrained Region Pill */}
        <div className="regional-topbar">
          <nav aria-label="Điều hướng" className="regional-breadcrumb">
            <button
              type="button"
              onClick={onBackToCulture ?? onBack}
              className="regional-breadcrumb-link"
            >
              Khám phá
            </button>
            <span aria-hidden="true">/</span>
            <span className="regional-breadcrumb-current">
              {config.breadcrumbLabel}
            </span>
          </nav>

          <span className="regional-region-pill">{config.badgeLabel}</span>
        </div>

        {/* ========================================================================= */}
        {/* HERO EDITORIAL SECTION (UNIFIED ACROSS ALL 3 REGIONS)                     */}
        {/* ========================================================================= */}
        <section className="regional-hero">
          <div className="regional-hero-copy">
            <h1 tabIndex={-1} className="regional-title">
              {config.title}
            </h1>
            <p className="regional-subtitle">{config.subtitle}</p>
            <blockquote className="regional-quote">{config.quote}</blockquote>
            <p className="regional-intro">{config.intro}</p>

            {/* Honest Audio Simulation Bar */}
            <div className="regional-audio-card">
              <div className="regional-audio-main">
                <div className="regional-audio-info">
                  <button
                    type="button"
                    onClick={handleToggleAudio}
                    aria-pressed={isAudioPlaying}
                    aria-label={
                      isAudioPlaying
                        ? config.audioTitlePlaying
                        : config.audioTitleIdle
                    }
                    className="regional-audio-btn"
                  >
                    {isAudioPlaying ? (
                      activeKind === "chau-van" ? (
                        <Pause className="h-5 w-5" />
                      ) : (
                        <VolumeX className="h-5 w-5" />
                      )
                    ) : activeKind === "chau-van" ? (
                      <Play className="ml-0.5 h-5 w-5" />
                    ) : (
                      <Waves className="h-5 w-5" />
                    )}
                  </button>
                  <div>
                    <h2 className="font-display text-sm font-bold text-ink">
                      {isAudioPlaying
                        ? config.audioTitlePlaying
                        : config.audioTitleIdle}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted">
                      {config.audioSubtitle}
                    </p>
                  </div>
                </div>

                <span
                  className={`regional-audio-status ${
                    isAudioPlaying ? "regional-audio-status--active" : ""
                  }`}
                >
                  {isAudioPlaying
                    ? config.audioStatusPlaying
                    : config.audioStatusIdle}
                </span>
              </div>

              <p className="regional-audio-note">
                {activeKind === "chau-van" && CHAU_VAN_RECORDINGS.length === 0
                  ? config.audioNote
                  : config.audioNote}
              </p>
            </div>
          </div>

          <figure className="regional-hero-media">
            <div className="regional-hero-img-wrap">
              <UnverifiedImage
                src={config.heroImage}
                alt={config.heroAlt}
                className="regional-hero-img"
                loading="eager"
              />
            </div>
            <figcaption className="regional-hero-caption">
              <p className="regional-hero-caption-title">{config.heroCaption}</p>
              <p className="regional-hero-caption-credit">
                {config.heroCredit}
              </p>
            </figcaption>
          </figure>
        </section>

        {/* ========================================================================= */}
        {/* 1. CHẦU VĂN BẮC BỘ: VĂN CA MINH HỌA + TƯ LIỆU + PHỦ ĐIỆN 3D              */}
        {/* ========================================================================= */}
        {activeKind === "chau-van" && (
          <section
            className="regional-section"
            aria-labelledby="chau-van-verses-heading"
          >
            <div className="regional-section-header regional-section-header--row">
              <div>
                <span className="regional-eyebrow">
                  Diễn xướng & Thi pháp dân gian
                </span>
                <h2
                  id="chau-van-verses-heading"
                  className="regional-section-title"
                >
                  Lắng đọng qua từng áng văn ca
                </h2>
              </div>

              <div
                className="regional-verse-tabs"
                role="tablist"
                aria-label="Chọn đoạn văn ca minh họa"
              >
                {CHAU_VAN_VERSES.map((verse, idx) => (
                  <button
                    key={verse.id}
                    type="button"
                    role="tab"
                    aria-selected={activeVerseIndex === idx}
                    onClick={() => setActiveVerseIndex(idx)}
                    className={`regional-verse-tab ${
                      activeVerseIndex === idx ? "regional-verse-tab--active" : ""
                    }`}
                  >
                    {verse.deity.replace(/^Văn\s+/, "")}
                  </button>
                ))}
              </div>
            </div>

            <div className="regional-verse-grid">
              {/* Left Column: Active Verse + Cultural Meaning */}
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="regional-icon-badge" aria-hidden="true">
                    <Music className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-bold text-ink">
                      {activeVerse.deity}
                    </h3>
                    <p className="text-xs text-muted">
                      {activeVerse.domain} · {activeVerse.tempo}
                    </p>
                  </div>
                </div>

                <div className="regional-verse-sheet">
                  {activeVerse.lyrics.map((line, index) => (
                    <p key={index} className="regional-verse-line">
                      {line}
                    </p>
                  ))}
                </div>

                <div className="flex flex-1 flex-col justify-between gap-2 rounded-2xl border border-line bg-surface-soft/70 p-4">
                  <p className="text-sm leading-relaxed text-ink">
                    <strong className="font-semibold">Ý nghĩa văn hóa: </strong>
                    {activeVerse.meaning}
                  </p>
                  <p className="text-xs text-muted">{activeVerse.sourceNote}</p>
                </div>
              </div>

              {/* Right Column: Matched-height Phủ Tây Hồ Landmark Card */}
              {CHAU_VAN_ENSEMBLE_FACTS.filter(
                (fact) => fact.id === "landmark",
              ).map((fact) => (
                <article key={fact.id} className="regional-landmark-card">
                  {fact.image && (
                    <div className="regional-landmark-media">
                      <UnverifiedImage
                        src={fact.image}
                        alt={fact.imageAlt || fact.title}
                      />
                    </div>
                  )}
                  <div className="regional-landmark-body">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                      {fact.eyebrow}
                    </span>
                    <h4 className="font-display text-base font-bold text-ink">
                      {fact.title}
                    </h4>
                    <p className="text-xs leading-relaxed text-muted">
                      {fact.description}
                    </p>
                    <p className="mt-auto pt-2 text-[11px] font-medium text-ink/75">
                      {fact.meta}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            {/* Bottom Equal-Height Facts Row: Instruments + UNESCO 2016 */}
            <div className="regional-facts-row">
              {CHAU_VAN_ENSEMBLE_FACTS.filter(
                (fact) => fact.id !== "landmark",
              ).map((fact) => (
                <article key={fact.id} className="regional-fact-card">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                    {fact.eyebrow}
                  </span>
                  <h4 className="font-display text-base font-bold text-ink">
                    {fact.title}
                  </h4>
                  <p className="text-xs leading-relaxed text-muted">
                    {fact.description}
                  </p>
                  <p className="mt-auto pt-1 text-[11px] font-medium text-ink/75">
                    {fact.meta}
                  </p>
                </article>
              ))}
            </div>

            {/* Interactive 3D Chầu Văn Musical Ensemble */}
            <div className="regional-stage-wrap">
              <div className="mb-4">
                <span className="regional-eyebrow">{config.stageEyebrow}</span>
                <h3 className="font-display text-xl font-bold text-ink">
                  {config.stageTitle}
                </h3>
                <p className="mt-1 text-sm text-muted">{config.stageSubtitle}</p>
              </div>

              <SceneErrorBoundary onClose={onBackToCulture ?? onBack}>
                <Suspense
                  fallback={
                    <div className="flex h-[380px] items-center justify-center rounded-2xl bg-[#1b110b] text-xs text-stone-300">
                      Đang bày biện chiếu nhạc cụ Chầu văn 3D…
                    </div>
                  }
                >
                  <NorthernShrineScene
                    activeVerseId={activeVerse.id}
                    soundEnabled={true}
                    onStartEnsembleAudio={stopAudioSynthesizer}
                  />
                </Suspense>
              </SceneErrorBoundary>
            </div>
          </section>
        )}

        {/* ========================================================================= */}
        {/* 2. TÍN NGƯỠNG BIỂN MIỀN TRUNG                                             */}
        {/* ========================================================================= */}
        {activeKind === "sea-prayer" && (
          <section
            className="regional-section"
            aria-labelledby="sea-prayer-heading"
          >
            <div className="regional-section-header">
              <span className="regional-eyebrow">
                Văn hóa & tín ngưỡng duyên hải
              </span>
              <h2 id="sea-prayer-heading" className="regional-section-title">
                Lễ hội Cầu Ngư & thả lời chúc lành ra biển
              </h2>
              <p className="max-w-2xl text-sm leading-relaxed text-muted">
                Tìm hiểu nét đẹp tri ân biển cả của ngư dân miền Trung, chọn tâm
                niệm bạn hướng về và thả một hoa đăng sen trôi ra khơi.
              </p>
            </div>

            {/* 3 Central Sea Cultural Knowledge Cards */}
            <div className="regional-facts-grid-3">
              {CENTRAL_SEA_FACTS.map((fact) => (
                <article key={fact.id} className="regional-fact-card">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                    {fact.eyebrow}
                  </span>
                  <h3 className="font-display text-base font-bold text-ink">
                    {fact.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-muted">
                    {fact.description}
                  </p>
                  <p className="mt-auto pt-1 text-[11px] font-medium text-ink/75">
                    {fact.meta}
                  </p>
                </article>
              ))}
            </div>

            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
              {SEA_PRAYER_INTENTS.map((intent) => {
                const isSelected = selectedSeaIntent === intent.id;
                return (
                  <button
                    key={intent.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedSeaIntent(intent.id)}
                    className={`regional-intent-card ${
                      isSelected ? "regional-intent-card--active" : ""
                    }`}
                  >
                    <div className="mb-2 flex items-center gap-2.5">
                      <span className="regional-icon-badge" aria-hidden="true">
                        {renderRegionalIcon(intent.icon)}
                      </span>
                      <h3 className="font-display text-sm font-bold text-ink">
                        {intent.title}
                      </h3>
                    </div>
                    <p className="text-xs leading-relaxed text-muted">
                      {intent.tagline}
                    </p>
                  </button>
                );
              })}
            </div>

            {!hasOfferedSeaPrayer ? (
              <div className="max-w-2xl space-y-3">
                <Textarea
                  value={seaPrayerWish}
                  onChange={(e) => {
                    setSeaPrayerWish(e.target.value);
                    setSeaError("");
                  }}
                  maxLength={500}
                  placeholder="Viết lời chúc lành cho người thân, cho chuyến đi hoặc cho chính mình…"
                  className="min-h-28 rounded-xl border-line text-sm"
                />
                <SchoolSupportNotice text={seaPrayerWish} />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-muted">
                    {seaError ? (
                      <strong role="alert" className="text-danger">
                        {seaError}
                      </strong>
                    ) : isLoggedIn && onSaveToCorner ? (
                      "Lời chúc sẽ thả hoa đăng trên biển 3D và lưu riêng tư vào Góc của tôi."
                    ) : (
                      "Lời chúc sẽ thả hoa đăng trên biển 3D và lưu tạm trong phiên hiện tại."
                    )}
                  </span>
                  <Button
                    type="button"
                    disabled={seaSaving || !seaPrayerWish.trim()}
                    onClick={() => void handleOfferSeaPrayer()}
                    className="min-h-10 cursor-pointer gap-2 rounded-xl px-5"
                  >
                    <Send className="h-4 w-4" />
                    <span>
                      {seaSaving ? "Đang thả hoa đăng…" : "Thả lời chúc lành"}
                    </span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="max-w-xl space-y-3 rounded-2xl border border-accent/30 bg-accent-soft/40 p-5">
                <p className="font-display text-base font-bold text-ink">
                  {seaSavedToAccount
                    ? "Đã thả hoa đăng và lưu vào Góc của tôi"
                    : "Đã thả hoa đăng trong phiên hiện tại"}
                </p>
                <p className="text-sm italic text-ink/90">“{seaPrayerWish}”</p>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setHasOfferedSeaPrayer(false);
                      setSeaPrayerWish("");
                      setSeaSavedToAccount(false);
                    }}
                  >
                    Viết thêm một lời chúc khác
                  </Button>
                  {seaSavedToAccount && onGoToAccount ? (
                    <button
                      type="button"
                      onClick={onGoToAccount}
                      className="cursor-pointer text-xs font-semibold text-accent underline underline-offset-2"
                    >
                      Xem trong Góc của tôi
                    </button>
                  ) : (
                    !isLoggedIn &&
                    onGoToLogin && (
                      <button
                        type="button"
                        onClick={onGoToLogin}
                        className="cursor-pointer text-xs font-semibold text-accent underline underline-offset-2"
                      >
                        Đăng nhập để lưu vào Góc của tôi
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            <div className="regional-stage-wrap">
              <div className="mb-4">
                <span className="regional-eyebrow">{config.stageEyebrow}</span>
                <h3 className="font-display text-xl font-bold text-ink">
                  {config.stageTitle}
                </h3>
                <p className="mt-1 text-sm text-muted">{config.stageSubtitle}</p>
              </div>
              <SceneErrorBoundary onClose={onBackToCulture ?? onBack}>
                <Suspense
                  fallback={
                    <div className="flex h-[360px] items-center justify-center rounded-2xl bg-[#0a2333] text-xs text-stone-300">
                      Đang khởi tạo không gian biển 3D…
                    </div>
                  }
                >
                  <CentralSeaScene
                    releaseSignal={seaReleaseCount}
                    externalAudioActive={isPlayingSeaSound}
                    onStartSceneSound={stopAudioSynthesizer}
                  />
                </Suspense>
              </SceneErrorBoundary>
            </div>
          </section>
        )}

        {/* ========================================================================= */}
        {/* 3. VĂN HÓA NAM BỘ                                                         */}
        {/* ========================================================================= */}
        {activeKind === "southern-culture" && (
          <section
            className="regional-section"
            aria-labelledby="southern-highlights-heading"
          >
            <div className="regional-section-header">
              <span className="regional-eyebrow">Dấu ấn văn hóa đặc sắc</span>
              <h2
                id="southern-highlights-heading"
                className="regional-section-title"
              >
                Di sản, sông nước & nét đẹp nghĩa tình phương Nam
              </h2>
              <p className="max-w-2xl text-sm leading-relaxed text-muted">
                Khám phá các điểm tựa di sản đã được ghi danh, những thanh âm
                dân gian Cửu Long và không gian thả hoa đăng đêm trên bến sông
                Hậu.
              </p>
            </div>

            {/* 3 Verified Photo Heritage Cards */}
            <div className="regional-heritage-grid-3">
              {SOUTHERN_HIGHLIGHTS.map((item) => (
                <article key={item.id} className="regional-landmark-card">
                  {item.image && (
                    <div className="regional-landmark-media">
                      <UnverifiedImage
                        src={item.image}
                        alt={item.imageAlt || item.title}
                      />
                    </div>
                  )}
                  <div className="regional-landmark-body">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                      {item.badge}
                    </span>
                    <h3 className="font-display text-base font-bold text-ink">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-muted">
                      {item.description}
                    </p>
                    <p className="mt-auto pt-2 text-[11px] font-medium text-ink/75">
                      {item.imageCredit || item.location}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            {/* 3 Cultural Knowledge Cards (UNESCO Đờn ca tài tử, Ok Om Bok, Hoa đăng) */}
            <div className="regional-facts-grid-3">
              {SOUTHERN_CULTURE_FACTS.map((fact) => (
                <article key={fact.id} className="regional-fact-card">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                    {fact.eyebrow}
                  </span>
                  <h3 className="font-display text-base font-bold text-ink">
                    {fact.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-muted">
                    {fact.description}
                  </p>
                  <p className="mt-auto pt-1 text-[11px] font-medium text-ink/75">
                    {fact.meta}
                  </p>
                </article>
              ))}
            </div>

            {/* Selectable Mekong Delta Ca Dao Strip */}
            <div className="regional-southern-verse-card">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <span className="regional-eyebrow">Ca dao sông nước</span>
                  <h3 className="font-display text-lg font-bold text-ink">
                    {activeSouthernVerse.title}
                  </h3>
                  <p className="text-xs text-muted">
                    {activeSouthernVerse.region}
                  </p>
                </div>

                <div
                  className="regional-verse-tabs"
                  role="tablist"
                  aria-label="Chọn câu ca dao Nam Bộ"
                >
                  {SOUTHERN_FOLK_VERSES.map((verse, idx) => (
                    <button
                      key={verse.id}
                      type="button"
                      role="tab"
                      aria-selected={activeSouthernVerseIndex === idx}
                      onClick={() => setActiveSouthernVerseIndex(idx)}
                      className={`regional-verse-tab ${
                        activeSouthernVerseIndex === idx
                          ? "regional-verse-tab--active"
                          : ""
                      }`}
                    >
                      {verse.title.split(" ").slice(0, 2).join(" ")}
                    </button>
                  ))}
                </div>
              </div>

              <div className="regional-verse-sheet">
                {activeSouthernVerse.lines.map((line, index) => (
                  <p key={index} className="regional-verse-line">
                    {line}
                  </p>
                ))}
              </div>

              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-ink/90">
                  <strong className="font-semibold text-ink">Ý nghĩa: </strong>
                  {activeSouthernVerse.meaning}
                </p>
                <p className="shrink-0 text-[11px] text-muted">
                  {activeSouthernVerse.sourceNote}
                </p>
              </div>
            </div>

            <div className="regional-stage-wrap">
              <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <span className="regional-eyebrow">{config.stageEyebrow}</span>
                  <h3 className="font-display text-xl font-bold text-ink">
                    {config.stageTitle}
                  </h3>
                  <p className="mt-1 text-sm text-muted">
                    {config.stageSubtitle}
                  </p>
                </div>
                {onGoToWish && (
                  <button
                    type="button"
                    onClick={onGoToWish}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start text-xs font-semibold text-accent underline underline-offset-4 sm:self-auto"
                  >
                    <span>Mở trang Hoa đăng riêng</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <SceneErrorBoundary onClose={onBackToCulture ?? onBack}>
                <Suspense
                  fallback={
                    <p className="py-12 text-center text-xs text-muted">
                      Đang tải cảnh sông nước 3D…
                    </p>
                  }
                >
                  <SouthernRiverScene
                    key={currentUserEmail || "guest"}
                    initialWishes={southernLanternWishes}
                    currentUserEmail={currentUserEmail}
                    onGoToMembership={onGoToMembership}
                    onGoToLogin={onGoToLogin}
                    onWishReleased={(wish) => void handleSouthernWishReleased(wish)}
                  />
                </Suspense>
              </SceneErrorBoundary>

              {southernReleaseNotice && (
                <div
                  role="status"
                  className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/35 px-4 py-2.5 text-xs text-ink"
                >
                  <span>{southernReleaseNotice}</span>
                  {southernSavedToAccount && onGoToAccount ? (
                    <button
                      type="button"
                      onClick={onGoToAccount}
                      className="cursor-pointer font-semibold text-accent underline underline-offset-2"
                    >
                      Xem trong Góc của tôi
                    </button>
                  ) : (
                    !isLoggedIn &&
                    onGoToLogin && (
                      <button
                        type="button"
                        onClick={onGoToLogin}
                        className="cursor-pointer font-semibold text-accent underline underline-offset-2"
                      >
                        Đăng nhập để lưu vào Góc của tôi
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ========================================================================= */}
        {/* BÀI VIẾT KHẢO CỨU TỪ BACKEND (GET /content/culture)                       */}
        {/* ========================================================================= */}
        <section
          className="regional-section"
          aria-labelledby="regional-articles-heading"
        >
          <div className="regional-section-header regional-section-header--row">
            <div>
              <span className="regional-eyebrow">Tư liệu đã thẩm duyệt</span>
              <h2
                id="regional-articles-heading"
                className="regional-section-title"
              >
                Bài viết văn hóa {config.regionLabel}
              </h2>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onBackToCulture ?? onBack}
              className="self-start md:self-auto"
            >
              Xem kho bài viết
            </Button>
          </div>

          {loadingArticles ? (
            <div className="regional-articles-grid" aria-busy="true">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-32 animate-pulse rounded-2xl border border-line bg-surface-soft"
                />
              ))}
            </div>
          ) : relatedArticles.length > 0 ? (
            <div className="regional-articles-grid">
              {relatedArticles.map((article) => (
                <button
                  key={article.id}
                  type="button"
                  onClick={() =>
                    onSelectArticle
                      ? onSelectArticle(article.id)
                      : (onBackToCulture ?? onBack)()
                  }
                  className="regional-article-card"
                >
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent">
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{formatRegionalArticleMeta(article)}</span>
                  </span>
                  <h3 className="font-display text-base font-bold text-ink">
                    {article.title}
                  </h3>
                  {typeof article.excerpt === "string" && article.excerpt && (
                    <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                      {article.excerpt}
                    </p>
                  )}
                  <span className="mt-auto inline-flex items-center gap-1 pt-2 text-xs font-semibold text-accent">
                    <span>Đọc bài viết</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              Chưa có bài viết khảo cứu riêng cho {config.regionLabel} được xuất
              bản. Bạn có thể xem toàn bộ thư viện tại mục Khám phá văn hóa.
            </p>
          )}
        </section>

        {/* ========================================================================= */}
        {/* SỔ CHIÊM NGHIỆM VĂN HÓA (NỐI BE POST /wishes + SCHOOL SUPPORT NOTICE)     */}
        {/* ========================================================================= */}
        <section
          className="regional-section"
          aria-labelledby="regional-journal-heading"
        >
          <div className="regional-journal-grid">
            <div className="space-y-4">
              <div>
                <span className="regional-eyebrow">Gợi ý tự soi chiếu</span>
                <h2
                  id="regional-journal-heading"
                  className="regional-section-title"
                >
                  Giữ lại một điều lắng đọng
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-muted">
                Đọc chậm lại, đặt những xao động thường nhật xuống và giữ lại
                một câu ca, một hình ảnh hoặc một lời biết ơn khiến bạn rung
                động nhất hôm nay.
              </p>

              <div className="regional-prompt-list">
                {config.reflectionPrompts.map((prompt) => (
                  <p
                    key={prompt.title}
                    className="text-xs leading-relaxed text-ink/90"
                  >
                    <strong className="font-semibold text-ink">
                      {prompt.title}:{" "}
                    </strong>
                    {prompt.body}
                  </p>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-line bg-surface-soft/55 p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-base font-bold text-ink">
                  Ghi lại cảm nhận & tâm nguyện
                </h3>
                <span className="text-xs tabular-nums text-muted">
                  {note.length}/1.000 ký tự
                </span>
              </div>

              {dirty && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-muted">
                  <span>
                    Bản nháp đang được giữ tạm trong phiên duyệt hiện tại.
                  </span>
                  {!confirmingDiscard ? (
                    <button
                      type="button"
                      onClick={() => setConfirmingDiscard(true)}
                      className="cursor-pointer font-semibold text-accent underline underline-offset-2"
                    >
                      Bỏ bản nháp
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setNote(savedNote);
                          if (!hasOfferedSeaPrayer) setSeaPrayerWish("");
                          setNoteError("");
                          setSeaError("");
                          setNoteSavedSuccess(false);
                          setConfirmingDiscard(false);
                        }}
                        className="cursor-pointer font-semibold text-danger underline underline-offset-2"
                      >
                        Xác nhận bỏ nháp
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingDiscard(false)}
                        className="cursor-pointer text-muted underline underline-offset-2"
                      >
                        Giữ lại
                      </button>
                    </span>
                  )}
                </div>
              )}

              <Textarea
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setNoteSavedSuccess(false);
                  setNoteSavedToAccount(false);
                  setNoteError("");
                  setSeaError("");
                }}
                maxLength={1000}
                placeholder={config.journalPlaceholder}
                className="min-h-32 rounded-xl border-line bg-surface text-sm"
              />

              <SchoolSupportNotice text={note} />

              <div className="flex flex-col gap-3 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-muted">
                  {noteError ? (
                    <strong role="alert" className="text-danger">
                      {noteError}
                    </strong>
                  ) : noteSavedToAccount ? (
                    <span className="font-medium text-ink">
                      Đã lưu vào Góc của tôi.{" "}
                      {onGoToAccount && (
                        <button
                          type="button"
                          onClick={onGoToAccount}
                          className="cursor-pointer font-semibold text-accent underline underline-offset-2"
                        >
                          Xem trong Góc của tôi
                        </button>
                      )}
                    </span>
                  ) : noteSavedSuccess ? (
                    <span>Đã lưu tạm trong phiên hiện tại.</span>
                  ) : isLoggedIn && onSaveToCorner ? (
                    <span>
                      Sẽ lưu riêng tư vào tài khoản tại mục Góc của tôi.
                    </span>
                  ) : (
                    <span>
                      Đang lưu tạm trong phiên.{" "}
                      {onGoToLogin && (
                        <button
                          type="button"
                          onClick={onGoToLogin}
                          className="cursor-pointer font-semibold text-accent underline underline-offset-2"
                        >
                          Đăng nhập để lưu vào Góc của tôi
                        </button>
                      )}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {note.trim().length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleCopyNote()}
                      className="cursor-pointer gap-1.5"
                    >
                      {noteCopied ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{noteCopied ? "Đã chép" : "Sao chép"}</span>
                    </Button>
                  )}

                  <Button
                    type="button"
                    onClick={() => void handleSaveNote()}
                    disabled={
                      noteSaving ||
                      !note.trim() ||
                      (!isLoggedIn && note.trim() === savedNote) ||
                      (noteSavedToAccount && note.trim() === savedNote)
                    }
                    className="min-h-10 cursor-pointer gap-2 rounded-xl px-5"
                  >
                    {noteSavedSuccess ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    <span>
                      {noteSaving
                        ? "Đang lưu…"
                        : noteSavedToAccount
                          ? "Đã lưu vào tài khoản"
                          : isLoggedIn && onSaveToCorner
                            ? "Lưu vào Góc của tôi"
                            : noteSavedSuccess
                              ? "Đã lưu tạm"
                              : "Lưu tạm trong phiên"}
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* TIẾP NỐI KHÔNG GIAN VÙNG MIỀN KHÁC (NO EMOJI TORII GATE!)                 */}
        {/* ========================================================================= */}
        <section
          className="mt-10 space-y-5"
          aria-labelledby="regional-next-heading"
        >
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <span className="regional-eyebrow">Tiếp nối hành trình</span>
              <h2 id="regional-next-heading" className="regional-section-title">
                Không gian văn hóa vùng miền khác
              </h2>
            </div>
            <p className="text-xs text-muted">
              Mỗi vùng đất lưu giữ một nếp sống và thanh âm riêng của người Việt
            </p>
          </div>

          <div className="regional-next-grid">
            {otherRegions.map((item) => (
              <button
                key={item.kind}
                type="button"
                onClick={() => navigateSibling(item.kind)}
                className="regional-next-card"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="regional-icon-badge" aria-hidden="true">
                      {renderRegionalIcon(item.icon, "h-5 w-5")}
                    </span>
                    <span className="regional-region-pill">
                      {item.regionLabel}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-ink">
                    {item.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-muted">
                    {item.description}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 border-t border-line pt-3 text-xs font-semibold text-accent">
                  <span>Mở không gian</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Footnote */}
        <aside className="regional-footnote">
          <div className="flex items-start gap-3.5">
            <span className="regional-icon-badge" aria-hidden="true">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold text-ink">
                Tôn trọng di sản văn hóa cộng đồng
              </h3>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
                Không gian trải nghiệm số mang tính giới thiệu văn hóa, hỗ trợ
                tự soi chiếu và nuôi dưỡng lòng biết ơn; không thay thế nghi lễ
                truyền thống tại địa phương.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={onBackToCulture ?? onBack}
            className="min-h-10 shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Về Khám phá văn hóa
          </Button>
        </aside>
      </main>
    </div>
  );
};
