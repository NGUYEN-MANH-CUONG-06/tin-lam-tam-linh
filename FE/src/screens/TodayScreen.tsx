import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Coins,
  Compass,
  Crown,
  Flame,
  Flower2,
  ShieldCheck,
  Sparkles,
  SunMoon,
} from "lucide-react";

import type { MoodKey, SignalData } from "../data/moodTypes";
import { apiRequest, getSessionGeneration, isSessionCurrent } from "../lib/api";
import {
  type DailyProverb,
  loadCalendarEvents,
  loadCulturePreview,
  loadDailyProverb,
  loadRitualPreview,
  type RemoteContentItem,
} from "../data/contentService";
import {
  buildLiveExploreCards,
  getDayDeityGuidance,
  selectUpcomingCulturalEvents,
  type LiveExploreCard,
} from "../data/todayHomeData";
import {
  CULTURAL_TOPICS,
  sanitizeCulturalTopics,
} from "../data/culturalTopics";
import {
  getAuspiciousHoursForDay,
  getCanChiDay,
  getCanChiMonth,
  getReliableLunarDate,
  getTraditionalDayDeity,
} from "../data/calendarData";
import type { Status as MembershipStatus } from "../components/MembershipCheckout";
import { TodayReminderCard } from "../components/TodayReminderCard";
import { Sanh3DGatewayBanner } from "../components/Sanh3DGatewayBanner";
import { FirstVisitGuide } from "../components/FirstVisitGuide";
import "../styles/TodayScreen.css";

interface TodayScreenProps {
  guestHome?: boolean;
  accountId?: string;
  memberName?: string;
  onOpenFullCalendar: () => void;
  signal?: SignalData | null;
  savedMessage?: boolean;
  isCheckedIn?: boolean;
  checkInDay?: string;
  isActionDone?: boolean;
  mood?: MoodKey;
  onSelectMoodClick: () => void;
  onViewSignalDetails: () => void;
  selectedTopics?: string[];
  onGoToCulture: () => void;
  onGoToExperience: () => void;
  onGoToZen: () => void;
  currentUserEmail?: string;
  onGoToReminders: () => void;
  onGoToXinXam: () => void;
  onGoToXinKeo?: () => void;
  onGoToAncestorAltar?: () => void;
  onGoToAstrology?: () => void;
  onGoToMembership?: () => void;
  onGoToRituals: () => void;
  onGoToGratitude: () => void;
  onGoToCultureMap: () => void;
  onGoToAbout?: () => void;
  onOpenArticle?: (id: string) => void;
  onOpenRitual?: (id: string) => void;
  onOpenCalendarEvent?: (eventId: string) => void;
  onRegister?: () => void;
  onLogin?: () => void;
}

export const TodayScreen: React.FC<TodayScreenProps> = ({
  guestHome = false,
  accountId,
  memberName,
  onOpenFullCalendar,
  signal,
  savedMessage = false,
  isCheckedIn: recorded = false,
  checkInDay,
  isActionDone = false,
  mood = "Chênh vênh",
  onSelectMoodClick,
  onViewSignalDetails,
  selectedTopics = [],
  onGoToCulture,
  onGoToExperience,
  onGoToZen,
  currentUserEmail,
  onGoToReminders,
  onGoToXinXam,
  onGoToXinKeo,
  onGoToAncestorAltar,
  onGoToAstrology,
  onGoToMembership,
  onGoToRituals,
  onGoToGratitude,
  onGoToCultureMap,
  onGoToAbout,
  onOpenArticle,
  onOpenRitual,
  onOpenCalendarEvent,
  onRegister,
  onLogin,
}) => {
  const [bellRinging, setBellRinging] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [proverbExpanded, setProverbExpanded] = useState(false);
  const [dailyProverb, setDailyProverb] = useState<DailyProverb | null>(null);
  const [calendarEvents, setCalendarEvents] = useState<RemoteContentItem[]>([]);
  const [exploreCards, setExploreCards] = useState<LiveExploreCard[]>(() => buildLiveExploreCards());
  const [membershipStatus, setMembershipStatus] = useState<MembershipStatus | null>(null);

  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const bellTimerRef = useRef<number | null>(null);
  const lastBellTimeRef = useRef<number>(0);

  // Làm mới lời chào và ngày âm dương khi đổi buổi hoặc quay lại tab
  const [, refreshClock] = React.useReducer((tick: number) => tick + 1, 0);
  useEffect(() => {
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const now = new Date();
      const next = new Date(now);
      const hour = now.getHours();
      next.setHours(hour < 12 ? 12 : hour < 18 ? 18 : 24, 0, 0, 0);
      timer = window.setTimeout(sync, Math.max(1, next.getTime() - now.getTime()));
    };
    function sync() {
      if (!document.hidden) refreshClock();
      schedule();
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pageshow", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  // Nạp dữ liệu công khai từ BE cho Trang Chủ (không chặn render)
  useEffect(() => {
    let active = true;
    void loadDailyProverb()
      .then((item) => {
        if (active) setDailyProverb(item);
      })
      .catch(() => {});

    void loadCalendarEvents()
      .then((items) => {
        if (active && Array.isArray(items)) setCalendarEvents(items);
      })
      .catch(() => {});

    void Promise.allSettled([loadCulturePreview(6), loadRitualPreview(6)]).then(
      ([cultureResult, ritualResult]) => {
        if (!active) return;
        const articles = cultureResult.status === "fulfilled" ? cultureResult.value : [];
        const rituals = ritualResult.status === "fulfilled" ? ritualResult.value : [];
        setExploreCards(buildLiveExploreCards(articles, rituals));
      },
    );

    return () => {
      active = false;
    };
  }, []);

  // Nạp trạng thái Hội viên & lượt luận giải AI cho thành viên đã đăng nhập
  useEffect(() => {
    setMembershipStatus(null);
    if (guestHome || !accountId) return;

    let active = true;
    const generation = getSessionGeneration();
    const fetchStatus = () => {
      void apiRequest<MembershipStatus>("/membership/status", { method: "GET" })
        .then((status) => {
          if (active && isSessionCurrent(generation)) {
            setMembershipStatus(status);
          }
        })
        .catch(() => {});
    };

    fetchStatus();
    const handleCommerceUpdated = () => fetchStatus();
    window.addEventListener("tltl:commerce-updated", handleCommerceUpdated);
    return () => {
      active = false;
      window.removeEventListener("tltl:commerce-updated", handleCommerceUpdated);
    };
  }, [accountId, guestHome]);

  const today = new Date();
  const currentHour = today.getHours();

  const timeGreeting =
    currentHour < 12
      ? "Chào buổi sáng"
      : currentHour < 18
        ? "Chào buổi chiều"
        : "Chào buổi tối";

  const isCheckedIn = recorded && (!checkInDay || checkInDay === today.toDateString());
  const hasMessage = isCheckedIn && Boolean(signal);

  const timeHeroTag =
    currentHour < 12
      ? "Bắt đầu ngày mới từ cảm xúc"
      : currentHour < 18
        ? "Khoảng thở thả lỏng giữa ngày"
        : "Lắng đọng tâm trí cuối ngày";

  const localDateISO = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
  const lunarToday = getReliableLunarDate(
    today.getDate(),
    today.getMonth() + 1,
    today.getFullYear(),
  );
  const canChiDay = getCanChiDay(today);
  const canChiMonth = getCanChiMonth(lunarToday.lunarMonth, lunarToday.lunarYear);
  const dayDeity = getTraditionalDayDeity(today, canChiDay.chi);
  const deityGuidance = getDayDeityGuidance(dayDeity);
  const weekday = today.toLocaleDateString("vi-VN", { weekday: "long" });
  const auspiciousHours = getAuspiciousHoursForDay(canChiDay.chi);
  const formattedSolarDate = `${today.getDate()} tháng ${today.getMonth() + 1}, ${today.getFullYear()}`;
  const formattedLunarDate = `Ngày ${lunarToday.lunarDay} tháng ${lunarToday.lunarMonth}`;

  const upcomingEvents = useMemo(
    () => selectUpcomingCulturalEvents(calendarEvents, new Date(), 7),
    [calendarEvents, localDateISO],
  );
  const nextEvent = upcomingEvents[0] ?? null;

  // Web Audio chuông thiền — tái sử dụng 1 AudioContext và dọn timer khi unmount
  const getAudioContext = () => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === "suspended") {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  };

  const playSynthesizedBell = (ctx: AudioContext, now: number) => {
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.3, now + 0.05);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 8.5);
    masterGain.connect(ctx.destination);

    const freqs = [216, 432, 648, 864, 1296];
    const decays = [8.5, 6.2, 4.8, 3.5, 2.2];
    const amps = [0.4, 0.25, 0.15, 0.08, 0.04];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(amps[idx], now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decays[idx]);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + decays[idx]);
    });
  };

  const playFallbackBell = () => {
    try {
      const ctx = getAudioContext();
      if (ctx) playSynthesizedBell(ctx, ctx.currentTime);
    } catch {
      // Bỏ qua khi trình duyệt chặn âm thanh tự động
    }
  };

  const playZenBellSound = () => {
    try {
      if (!audioElementRef.current) {
        audioElementRef.current = new Audio("/audio/meditation-bowl.mp3");
      }
      const audio = audioElementRef.current;
      audio.volume = 0.8;
      audio.currentTime = 0;

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(playFallbackBell);
      }
    } catch {
      playFallbackBell();
    }
  };

  const handleRingBell = () => {
    const now = Date.now();
    if (now - lastBellTimeRef.current < 450) return;
    lastBellTimeRef.current = now;
    setBellRinging(true);
    playZenBellSound();
    if (bellTimerRef.current !== null) {
      window.clearTimeout(bellTimerRef.current);
    }
    bellTimerRef.current = window.setTimeout(() => {
      setBellRinging(false);
      bellTimerRef.current = null;
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (bellTimerRef.current !== null) {
        window.clearTimeout(bellTimerRef.current);
        bellTimerRef.current = null;
      }
      if (audioElementRef.current) {
        audioElementRef.current.pause();
        audioElementRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  type CulturalTopicId = (typeof CULTURAL_TOPICS)[number]["id"];

  const topicSuggestions: Record<
    CulturalTopicId,
    {
      title: string;
      description: string;
      buttonLabel: string;
      onClick: () => void;
    }
  > = {
    cadao: {
      title: "Thông điệp an lành",
      description: "Lắng nghe cảm xúc để nhận một gợi ý nhẹ nhàng cho ngày mới.",
      buttonLabel: "Chọn tâm trạng",
      onClick: onSelectMoodClick,
    },
    xinxam: {
      title: "Gieo quẻ đầu ngày",
      description: "Chọn một khía cạnh cuộc sống để mở quẻ chỉ dẫn trong không gian chung.",
      buttonLabel: "Mở quẻ xăm",
      onClick: onGoToXinXam,
    },
    bamien: {
      title: "Khám phá văn hóa ba miền",
      description: "Tìm hiểu nét đẹp phong tục, lễ hội và tín ngưỡng theo từng vùng miền.",
      buttonLabel: "Chọn vùng văn hóa",
      onClick: onGoToCultureMap,
    },
    nghile: {
      title: "Phong tục và nếp nhà",
      description: "Xem các bước chuẩn bị chu đáo; thực hành linh hoạt theo nếp sống gia đình.",
      buttonLabel: "Mở cẩm nang",
      onClick: onGoToRituals,
    },
    trian: {
      title: "Gửi lời tri ân nguồn cội",
      description: "Dành một khoảng lặng ghi lại lòng biết ơn và gửi gắm yêu thương.",
      buttonLabel: "Mở góc tri ân",
      onClick: onGoToGratitude,
    },
  };

  const validTopicIds = sanitizeCulturalTopics(selectedTopics) as CulturalTopicId[];
  const preferredSuggestions = validTopicIds
    .filter((id) => id !== "nghile" && id !== "cadao")
    .slice(0, 3)
    .map((id) => ({ id, ...topicSuggestions[id] }));

  const practiceItems = [
    {
      label: "Xin xăm",
      hint: "Gieo quẻ & chiêm nghiệm",
      icon: Sparkles,
      action: onGoToXinXam,
    },
    {
      label: "Xin keo",
      hint: "Âm dương đôi quẻ",
      icon: Coins,
      action: onGoToXinKeo || onGoToExperience,
    },
    {
      label: "Bàn thờ gia tiên",
      hint: "Thắp hương & tưởng nhớ",
      icon: Flame,
      action: onGoToAncestorAltar || onGoToGratitude,
    },
    {
      label: "Tử vi & Hoàng đạo",
      hint: "Nhận định theo năm",
      icon: SunMoon,
      action: onGoToAstrology || onGoToExperience,
    },
    {
      label: "Lịch văn hóa",
      hint: "Âm dương & ngày lễ",
      icon: CalendarDays,
      action: onOpenFullCalendar,
    },
    {
      label: "Cẩm nang nghi lễ",
      hint: "Nếp nhà từng dịp",
      icon: BookOpen,
      action: onGoToRituals,
    },
    {
      label: "Không gian thiền",
      hint: "Tĩnh tâm theo nhịp chuông",
      icon: Bell,
      action: onGoToZen,
    },
    {
      label: "Văn hóa ba miền",
      hint: "Di sản & phong tục",
      icon: Compass,
      action: onGoToCultureMap,
    },
  ];

  const handleOpenExploreCard = (card: LiveExploreCard) => {
    if (card.key === "culture") {
      if (card.targetId && onOpenArticle) {
        onOpenArticle(card.targetId);
        return;
      }
      onGoToCulture();
      return;
    }
    if (card.key === "ritual") {
      if (card.targetId && onOpenRitual) {
        onOpenRitual(card.targetId);
        return;
      }
      onGoToRituals();
      return;
    }
    onGoToZen();
  };

  const hasActiveMembership = Boolean(membershipStatus?.subscription);
  const aiRemaining = membershipStatus?.aiUsage?.successfulRemaining;
  const aiLimit = membershipStatus?.aiUsage?.successfulLimit;

  return (
    <div className="screen-shell">
      <main className="page-container max-w-6xl py-6 sm:py-8 space-y-8 sm:space-y-10">
        {/* 1. HERO ĐIỆN ẢNH CHO KHÁCH / LỜI CHÀO & BANNER CHO THÀNH VIÊN */}
        {guestHome ? (
          <section className="tltl-hero-banner tltl-hero-banner--guest" aria-labelledby="guest-title">
            <img
              src="/images/sanh-home.jpg"
              fetchPriority="high"
              alt="Cổng tam quan chùa Việt giữa rừng trúc trong ánh bình minh"
              className="tltl-hero-banner__bg"
            />
            <div className="tltl-hero-banner__scrim" aria-hidden="true" />

            <div className="tltl-hero-banner__content">
              <div className="max-w-xl">
                <p className="inline-flex items-center gap-2 text-xs font-semibold text-amber-200/95">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>Không gian văn hóa và tâm linh Việt</span>
                </p>

                <h1 id="guest-title" tabIndex={-1} className="tltl-hero-title outline-none">
                  Một khoảng lặng
                  <br />
                  giữa đời thường
                </h1>

                <p className="tltl-hero-lead">
                  Ghé Sảnh Chùa 3D dâng hương thỉnh chuông, chiêm nghiệm xin xăm cùng AI,
                  tra cứu lịch âm gia tiên và lưu giữ nhật ký cảm xúc mỗi ngày.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <a href="/sanh" className="tltl-btn-primary">
                    <span>Qua cổng tam quan</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a href="/sanh?spawn=hall" className="tltl-btn-secondary-dark">
                    <Compass className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>Vào thẳng chính điện</span>
                  </a>
                </div>

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={onGoToExperience}
                    className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-amber-200/95 hover:text-amber-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-amber-200 rounded-md"
                  >
                    <span>Xem tất cả trải nghiệm</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="tltl-hero-capabilities" aria-label="Điểm nổi bật">
                  <span>Sảnh chùa 3D tương tác</span>
                  <span>Xin xăm &amp; xin keo AI</span>
                  <span>Lịch âm &amp; nhắc ngày giỗ</span>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <div className="space-y-6">
            <header className="tltl-member-band">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="today-seal-badge" aria-hidden="true">
                  安
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-muted">{timeGreeting}</p>
                  <h1
                    tabIndex={-1}
                    className="font-display text-2xl sm:text-4xl font-semibold text-ink tracking-tight outline-none truncate"
                  >
                    {memberName?.trim() ? <bdi>{memberName.trim()}</bdi> : "Chào mừng trở lại"}
                  </h1>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {membershipStatus && (
                  <button
                    type="button"
                    onClick={onGoToMembership}
                    className={`tltl-plan-pill ${hasActiveMembership ? "tltl-plan-pill--member" : ""}`}
                  >
                    <Crown className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    <span>
                      {hasActiveMembership ? "Hội viên" : "Miễn phí"}
                      {typeof aiRemaining === "number" && typeof aiLimit === "number"
                        ? ` · còn ${aiRemaining}/${aiLimit} lượt AI`
                        : ""}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={hasMessage ? onViewSignalDetails : onSelectMoodClick}
                  className="tltl-btn-primary"
                >
                  <Flower2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {hasMessage
                      ? savedMessage
                        ? "Xem lời nhắn đã lưu"
                        : isActionDone
                          ? "Xem lại lời nhắn"
                          : "Đọc lời nhắn hôm nay"
                      : isCheckedIn
                        ? "Cập nhật tâm trạng"
                        : "Chọn cảm xúc hôm nay"}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </header>

            <Sanh3DGatewayBanner />
          </div>
        )}

        {/* 2. HƯỚNG DẪN LẦN ĐẦU (CHỈ HIỆN CHO KHÁCH CHƯA TẮT) */}
        <FirstVisitGuide
          hidden={!guestHome}
          onSelectMood={onSelectMoodClick}
          onOpenCalendar={onOpenFullCalendar}
          onGoToXinXam={onGoToXinXam}
        />

        {/* 3. THANH HÔM NAY: LỊCH ÂM DƯƠNG + SỰ KIỆN BE + CA DAO BE + CHUÔNG THIỀN */}
        <section aria-label="Thông tin hôm nay">
          <div className="tltl-today-strip">
            <div className="tltl-today-strip__main">
              <div className="flex flex-wrap items-center gap-3.5 min-w-0">
                <div className="flex items-center gap-3">
                  <span className="inline-grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                    <CalendarDays className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <time dateTime={localDateISO} className="block text-sm font-medium text-muted capitalize">
                      {weekday}, {formattedSolarDate}
                    </time>
                    <strong className="block text-sm sm:text-base font-semibold text-ink">
                      Âm lịch · {formattedLunarDate}
                      {lunarToday.isLeapMonth ? " (nhuận)" : ""}
                    </strong>
                  </div>
                </div>

                {nextEvent && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCalendarEvent
                        ? onOpenCalendarEvent(nextEvent.eventDetailId)
                        : onOpenFullCalendar()
                    }
                    className="tltl-event-chip"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-60 sm:max-w-72">
                      {nextEvent.daysAway === 0
                        ? `Hôm nay: ${nextEvent.title}`
                        : `Còn ${nextEvent.daysAway} ngày: ${nextEvent.title}`}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative inline-flex items-center">
                  {bellRinging && <span className="today-bell-ripple" aria-hidden="true" />}
                  <button
                    type="button"
                    onClick={handleRingBell}
                    className={`tltl-btn-secondary ${bellRinging ? "border-accent text-accent" : ""}`}
                    title="Thỉnh chuông tĩnh tâm"
                  >
                    <Bell className={`h-4 w-4 ${bellRinging ? "animate-bounce text-accent" : "text-accent"}`} aria-hidden="true" />
                    <span>Phát tiếng chuông</span>
                  </button>
                </div>

                <button
                  type="button"
                  aria-expanded={calendarOpen}
                  aria-controls="today-calendar-panel"
                  onClick={() => setCalendarOpen((open) => !open)}
                  className="tltl-btn-secondary"
                >
                  <span>{calendarOpen ? "Thu gọn lịch" : "Xem lịch chi tiết"}</span>
                </button>
              </div>
            </div>

            {dailyProverb && (
              <div className="tltl-proverb-line">
                <div className="min-w-0 flex-1">
                  <p className="font-serif italic text-sm sm:text-base text-ink leading-relaxed">
                    “{dailyProverb.content}”
                  </p>
                  {proverbExpanded && dailyProverb.meaning && (
                    <p className="mt-1.5 text-xs sm:text-sm text-muted leading-relaxed max-w-3xl">
                      {dailyProverb.meaning}
                    </p>
                  )}
                </div>
                {dailyProverb.meaning && (
                  <button
                    type="button"
                    onClick={() => setProverbExpanded((open) => !open)}
                    className="tltl-btn-ghost shrink-0"
                    aria-expanded={proverbExpanded}
                  >
                    <span>{proverbExpanded ? "Thu gọn ý nghĩa" : "Xem ý nghĩa"}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <section
            aria-label="Chi tiết lịch âm dương hôm nay"
            id="today-calendar-panel"
            hidden={!calendarOpen}
            className="today-calendar-detail mt-5"
          >
            <div className="today-calendar-header">
              <div className="today-calendar-title-wrap">
                <span className="today-calendar-title-icon" aria-hidden="true">
                  <CalendarDays />
                </span>
                <div>
                  <p className="text-xs font-medium text-muted">Âm dương lịch hôm nay</p>
                  <h2 className="today-calendar-title">Ngày trong lịch Việt</h2>
                </div>
              </div>
              <span className="today-calendar-zone">Việt Nam · UTC+7</span>
            </div>

            <div className="today-calendar-content">
              <div className="today-calendar-primary">
                <div className="today-calendar-date-row">
                  <span className="today-calendar-date-label">Dương lịch</span>
                  <strong className="today-calendar-date today-calendar-date--solar">
                    {formattedSolarDate}
                  </strong>
                </div>
                <div className="today-calendar-date-row">
                  <span className="today-calendar-date-label">Âm lịch</span>
                  <strong className="today-calendar-date today-calendar-date--lunar">
                    {formattedLunarDate}
                    {lunarToday.isLeapMonth ? " (nhuận)" : ""}
                  </strong>
                </div>
                <div className="today-calendar-meta">
                  <div>
                    <span>Thứ trong tuần</span>
                    <strong className="capitalize font-display text-ink">{weekday}</strong>
                  </div>
                  <div>
                    <span>Can Chi</span>
                    <div className="today-calendar-canchi-tags">
                      <span><strong>Ngày</strong> {canChiDay.name}</span>
                      <span>·</span>
                      <span><strong>Tháng</strong> {canChiMonth}</span>
                      <span>·</span>
                      <span><strong>Năm</strong> {lunarToday.canChiYear}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="today-calendar-aside">
                <div className="today-calendar-deity">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-muted">Lịch dân gian hôm nay</p>
                    <span
                      className={`tltl-deity-badge ${
                        deityGuidance.nature === "Hoàng đạo"
                          ? "tltl-deity-badge--hoang"
                          : "tltl-deity-badge--hac"
                      }`}
                    >
                      {deityGuidance.nature}
                    </span>
                  </div>
                  <h3>Trực nhật · {deityGuidance.name}</h3>
                  <p>{deityGuidance.summary}</p>
                </div>

                <div className="today-calendar-hours">
                  <h3>
                    <Clock3 aria-hidden="true" className="h-4 w-4 text-accent" />
                    <span>Giờ hoàng đạo</span>
                  </h3>
                  <div className="today-calendar-hour-list">
                    {auspiciousHours.map((hour) => (
                      <span key={hour}>
                        {hour.replace(/(\d{2})[–-](\d{2})/, (_match, start: string, end: string) => `${Number(start)}-${Number(end)}`)}
                      </span>
                    ))}
                  </div>
                </div>

                <p className="today-calendar-disclaimer">
                  Quan niệm ngày giờ tốt xấu là tập tục dân gian tham khảo, không dự báo hay bảo đảm kết quả.
                </p>
              </div>
            </div>
          </section>
        </section>

        {/* 4. KHU TRỌNG TÂM: CHECK-IN TÂM TRẠNG & NHẮC LỊCH TỔNG HỢP */}
        <div className="space-y-6">
          {isCheckedIn && signal ? (
            <section aria-labelledby="today-signal-title" className="today-scroll-card">
              <div className="today-scroll-golden-rim" aria-hidden="true" />

              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="inline-flex items-center gap-2 text-accent font-semibold text-sm">
                  <Flower2 className="h-4 w-4" aria-hidden="true" />
                  <h2 id="today-signal-title" className="font-semibold">
                    Thông điệp dành riêng cho bạn
                  </h2>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent text-on-accent px-3 py-1 text-xs font-semibold">
                  <Sparkles className="h-3 w-3 text-amber-200" aria-hidden="true" />
                  <span>Tâm trạng: {mood}</span>
                </span>
              </div>

              <blockquote className="today-poem-quote">
                <p className="mb-1">{signal.poem.line1}</p>
                <p>{signal.poem.line2}</p>
              </blockquote>

              <p className="text-sm sm:text-base text-muted italic max-w-2xl leading-relaxed mt-2">
                {signal.poem.subtext}
              </p>

              <div className="today-action-box">
                <div className="flex items-start gap-3">
                  {isActionDone ? (
                    <div className="w-8 h-8 rounded-full bg-success/15 border border-success/30 flex items-center justify-center text-success shrink-0 mt-0.5">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    </div>
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-accent/12 border border-accent/25 flex items-center justify-center text-accent shrink-0 mt-0.5">
                      <Flower2 className="h-4 w-4" aria-hidden="true" />
                    </div>
                  )}

                  <div className="flex-1">
                    <p className="text-xs font-semibold text-accent mb-0.5">
                      {isActionDone
                        ? "Đã hoàn thành hôm nay"
                        : `Gợi ý thực hành · ${signal.action.duration}`}
                    </p>
                    <p className="text-base font-semibold text-ink leading-snug">
                      {signal.action.title}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 mt-6">
                <button
                  type="button"
                  onClick={onViewSignalDetails}
                  className="tltl-btn-primary"
                >
                  <span>
                    {savedMessage
                      ? "Xem lời nhắn đã lưu"
                      : isActionDone
                        ? "Xem lại lời chiêm nghiệm"
                        : "Đọc tiếp và thực hành"}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onSelectMoodClick}
                  className="tltl-btn-secondary"
                >
                  Cập nhật lại tâm trạng
                </button>
              </div>
            </section>
          ) : (
            <section
              aria-labelledby="today-checkin-title"
              className="today-tea-intro-card grid grid-cols-1 md:grid-cols-12"
            >
              <div className="md:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
                <p className="inline-flex items-center gap-2 text-xs font-semibold text-accent mb-2.5">
                  <Flower2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{guestHome ? "Một phút cho mình" : isCheckedIn ? "Cảm xúc hôm nay" : timeHeroTag}</span>
                </p>

                <h2
                  id="today-checkin-title"
                  className="font-display text-2xl sm:text-3xl font-semibold text-ink leading-snug"
                >
                  {guestHome
                    ? "Hôm nay bạn thấy thế nào?"
                    : isCheckedIn
                      ? "Bạn đã ghi nhận cảm xúc hôm nay"
                      : "Hôm nay bạn đang cảm thấy thế nào?"}
                </h2>

                <p className="mt-3 text-sm sm:text-base text-muted leading-relaxed max-w-lg">
                  {guestHome
                    ? "Chọn cảm xúc gần nhất với bạn để nhận một lời nhắn và gợi ý nhỏ dễ thực hành ngay."
                    : isCheckedIn
                      ? "Nếu cảm xúc đã thay đổi, bạn có thể cập nhật lại ngay tại đây."
                      : "Chọn cảm xúc gần nhất với bạn để nhận một lời gợi mở và một việc nhỏ nuôi dưỡng sự bình an."}
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onSelectMoodClick}
                    className="tltl-btn-primary"
                  >
                    <span>
                      {isCheckedIn
                        ? "Cập nhật tâm trạng"
                        : guestHome
                          ? "Chọn cảm xúc"
                          : "Chọn tâm trạng ngay"}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="text-xs text-muted">
                    {guestHome ? "Không cần đăng nhập" : "Dành một phút lắng nghe mình"}
                  </span>
                </div>
              </div>

              <div className="md:col-span-5 p-4 sm:p-6 flex items-center justify-center">
                <div className="w-full aspect-[4/3] rounded-2xl overflow-hidden border border-line bg-surface-soft relative group">
                  <picture className="contents">
                    <source
                      type="image/webp"
                      srcSet="/images/tea_bowl-home-sm.webp 640w, /images/tea_bowl-home-lg.webp 1200w"
                      sizes="auto, (min-width: 768px) 42vw, 100vw"
                    />
                    <img
                      src="/images/tea_bowl.jpg"
                      alt="Chén trà trong không gian yên tĩnh thanh tịnh"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-104"
                    />
                  </picture>
                  <div className="tea-steam-layer" aria-hidden="true">
                    <div className="tea-steam-emitter">
                      <span className="tea-steam-tendril tea-steam-tendril--1" />
                      <span className="tea-steam-tendril tea-steam-tendril--2" />
                      <span className="tea-steam-tendril tea-steam-tendril--3" />
                      <span className="tea-steam-tendril tea-steam-tendril--4" />
                      <span className="tea-steam-tendril tea-steam-tendril--5" />
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          <TodayReminderCard
            email={currentUserEmail}
            accountId={accountId}
            onOpenReminders={onGoToReminders}
          />
        </div>

        {/* 5. DANH MỤC 8 KHÔNG GIAN THỰC HÀNH (ĐƯA ĐỦ TÍNH NĂNG CHỦ LỰC LÊN HOME) */}
        <section aria-labelledby="today-practice-title">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
            <div>
              <h2
                id="today-practice-title"
                className="font-display text-xl sm:text-2xl font-semibold text-ink"
              >
                Không gian thực hành
              </h2>
              <p className="text-sm sm:text-base text-muted mt-1">
                Chọn nhanh nghi thức, công cụ tra cứu hoặc góc lắng tâm bạn cần hôm nay.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToExperience}
              className="tltl-btn-ghost"
            >
              <span>Xem tất cả</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="tltl-practice-grid">
            {practiceItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.action}
                  className="tltl-practice-tile"
                >
                  <span className="tltl-practice-icon" aria-hidden="true">
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">
                      {item.label}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted leading-snug">
                      {item.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 6. GỢI Ý THEO CHỦ ĐỀ YÊU THÍCH (NẾU THÀNH VIÊN ĐÃ CHỌN TRONG CÀI ĐẶT) */}
        {preferredSuggestions.length > 0 && (
          <section aria-labelledby="today-preferred-title">
            <div className="mb-5">
              <h2
                id="today-preferred-title"
                className="font-display text-xl sm:text-2xl font-semibold text-ink"
              >
                Gợi ý theo chủ đề bạn quan tâm
              </h2>
              <p className="text-sm text-muted mt-1">
                Cá nhân hóa dựa trên sở thích bạn đã chọn trong Cài đặt.
              </p>
            </div>

            <div
              className={
                preferredSuggestions.length === 1
                  ? "grid grid-cols-1 gap-4"
                  : preferredSuggestions.length === 2
                    ? "grid gap-4 md:grid-cols-2"
                    : "grid gap-4 md:grid-cols-3"
              }
            >
              {preferredSuggestions.map((suggestion) => (
                <article
                  key={suggestion.id}
                  className="today-heritage-card p-6 justify-between"
                >
                  <div>
                    <h3 className="font-display text-lg font-semibold text-ink mb-2">
                      {suggestion.title}
                    </h3>
                    <p className="text-sm text-muted leading-relaxed mb-5">
                      {suggestion.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={suggestion.onClick}
                    className="tltl-btn-secondary w-full justify-between"
                  >
                    <span>{suggestion.buttonLabel}</span>
                    <ArrowRight className="h-4 w-4 text-accent" aria-hidden="true" />
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* 7. KHÁM PHÁ (KÉO NỘI DUNG ĐÃ XUẤT BẢN TỪ BE, CÓ FALLBACK AN TOÀN) */}
        <section aria-labelledby="today-explore-title">
          <div className="mb-5">
            <h2
              id="today-explore-title"
              className="font-display text-xl sm:text-2xl font-semibold text-ink"
            >
              Đọc và chiêm nghiệm hôm nay
            </h2>
            <p className="text-sm sm:text-base text-muted mt-1">
              Bài viết văn hóa, hướng dẫn nghi lễ được tuyển chọn cùng góc thiền an trú.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {exploreCards.map((card) => (
              <article key={card.key} className="today-heritage-card">
                <div className="today-card-image-box">
                  {card.imageSet ? (
                    <picture className="contents">
                      <source
                        type="image/webp"
                        srcSet={card.imageSet}
                        sizes="auto, (min-width: 1024px) 33vw, 100vw"
                      />
                      <img
                        src={card.image}
                        alt={card.title}
                        loading="lazy"
                        decoding="async"
                      />
                    </picture>
                  ) : (
                    <img
                      src={card.image}
                      alt={card.title}
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5 sm:p-6">
                  <p className="text-xs font-semibold text-accent mb-1.5">
                    {card.eyebrow}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-ink leading-snug">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm text-muted leading-relaxed line-clamp-3 mb-5">
                    {card.description}
                  </p>

                  <button
                    type="button"
                    onClick={() => handleOpenExploreCard(card)}
                    className="tltl-btn-secondary mt-auto w-full justify-between"
                  >
                    <span>{card.buttonLabel}</span>
                    <ArrowRight className="h-4 w-4 text-accent" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 8. MỜI ĐĂNG KÝ / NÂNG CẤP HỘI VIÊN & CAM KẾT NGUỒN TƯ LIỆU */}
        <section className="space-y-5" aria-label="Đồng hành và nguồn tư liệu">
          {guestHome && onRegister && onLogin ? (
            <div className="tltl-cta-band flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-xl">
                <h2 className="font-display text-2xl font-semibold text-ink">
                  Lưu giữ hành trình riêng tư của bạn
                </h2>
                <p className="mt-2 text-sm sm:text-base leading-relaxed text-muted">
                  Tạo tài khoản miễn phí để lưu nhật ký cảm xúc, nhận nhắc lịch giỗ gia tiên,
                  ngày mùng 1 / rằm và đồng bộ vật phẩm giữa mọi thiết bị.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onRegister}
                  className="tltl-btn-primary"
                >
                  <span>Tạo tài khoản miễn phí</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onLogin}
                  className="tltl-btn-secondary"
                >
                  Đăng nhập
                </button>
              </div>
            </div>
          ) : !guestHome && membershipStatus && !hasActiveMembership && onGoToMembership ? (
            <div className="tltl-cta-band flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-xl">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent mb-1.5">
                  <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gói Hội viên &amp; Cửa hàng vật phẩm</span>
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
                  Mở rộng lượt luận giải AI &amp; bộ sưu tập Sảnh Chùa 3D
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  Thêm lượt chiêm nghiệm xin xăm / xin keo sâu hơn mỗi ngày cùng vật phẩm dâng lễ độc quyền.
                </p>
              </div>
              <button
                type="button"
                onClick={onGoToMembership}
                className="tltl-btn-primary shrink-0"
              >
                <span>Khám phá Gói hội viên</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-line pt-6">
            <div className="flex items-center gap-3">
              <span className="inline-grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-base sm:text-lg font-semibold text-ink">
                  Nguồn tư liệu &amp; Nguyên tắc biên soạn
                </h2>
                <p className="text-xs sm:text-sm text-muted">
                  Tìm hiểu cách Tin Lắm Tâm Linh chọn lọc, đối chiếu và trích dẫn thông tin văn hóa.
                </p>
              </div>
            </div>
            {onGoToAbout && (
              <button
                type="button"
                onClick={onGoToAbout}
                className="tltl-btn-secondary shrink-0"
              >
                <span>Về chúng tôi &amp; Nguồn tư liệu</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
