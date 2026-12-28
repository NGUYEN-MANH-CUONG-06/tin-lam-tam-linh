import React, { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Flower2,
  BookOpen,
  Compass,
  Bell,
  Sparkles,
  CalendarDays,
  Clock3,
  ShieldCheck,
} from "lucide-react";

import type { MoodKey, SignalData } from "../data/moodTypes";
import { Button } from "@/src/components/ui/button";
import { TodayReminderCard } from "../components/TodayReminderCard";
import {
  CULTURAL_TOPICS,
  sanitizeCulturalTopics,
} from "../data/culturalTopics";
import { UnverifiedImage } from "../components/UnverifiedImage";
import {
  getAuspiciousHoursForDay,
  getCanChiDay,
  getCanChiMonth,
  getReliableLunarDate,
  getTraditionalDayDeity,
} from "../data/calendarData";
import "../styles/TodayScreen.css";
import { Sanh3DGatewayBanner } from "../components/Sanh3DGatewayBanner";
import { FirstVisitGuide } from "../components/FirstVisitGuide";

interface TodayScreenProps {
  guestHome?: boolean;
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
  onGoToRituals: () => void;
  onGoToGratitude: () => void;
  onGoToCultureMap: () => void;
  onGoToAbout?: () => void;
  onRegister?: () => void;
  onLogin?: () => void;
}

export const TodayScreen: React.FC<TodayScreenProps> = ({
  guestHome = false,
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
  onGoToRituals,
  onGoToGratitude,
  onGoToCultureMap,
  onGoToAbout,
  onRegister,
  onLogin,
}) => {
  const [bellRinging, setBellRinging] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Refresh the local date and greeting at the next boundary or on return.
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

  const today = new Date();
  const currentHour = today.getHours();

  // Lời chào theo buổi trong ngày
  const timeGreeting =
    currentHour < 12
      ? "Chào buổi sáng"
      : currentHour < 18
      ? "Chào buổi chiều"
      : "Chào buổi tối";

  // The local clock can advance before the parent refreshes its session.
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
  const weekday = today.toLocaleDateString("vi-VN", { weekday: "long" });
  const auspiciousHours = getAuspiciousHoursForDay(canChiDay.chi);

  const formattedSolarDate = `${today.getDate()} tháng ${today.getMonth() + 1}, ${today.getFullYear()}`;
  const formattedLunarDate = `Ngày ${lunarToday.lunarDay} tháng ${lunarToday.lunarMonth}`;

  // Web Audio chuông thiền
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

  const playZenBellSound = () => {
    try {
      const audio = new Audio("/audio/meditation-bowl.mp3");
      audio.volume = 0.8;
      audioElementRef.current = audio;

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          try {
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext: typeof AudioContext })
                .webkitAudioContext;
            if (AudioCtx) {
              const ctx = new AudioCtx();
              audioCtxRef.current = ctx;
              playSynthesizedBell(ctx, ctx.currentTime);
            }
          } catch {}
        });
      }
    } catch {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          playSynthesizedBell(ctx, ctx.currentTime);
        }
      } catch {}
    }
  };

  const lastBellTimeRef = useRef<number>(0);

  const handleRingBell = () => {
    const now = Date.now();
    if (now - lastBellTimeRef.current < 450) return;
    lastBellTimeRef.current = now;
    setBellRinging(true);
    playZenBellSound();
    setTimeout(() => setBellRinging(false), 1000);
  };

  useEffect(() => {
    return () => {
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

  const activities = [
    {
      title: "Đọc bài viết văn hóa",
      description:
        "Khám phá các bài viết sâu sắc về phong tục, tín ngưỡng và di sản ba miền.",
      icon: BookOpen,
      image: "/images/temple_bac_bo.jpg",
      imageSet: "/images/temple_bac_bo-home-sm.webp 640w, /images/temple_bac_bo-home-lg.webp 1376w",
      onClick: onGoToCulture,
      buttonLabel: "Tìm bài viết",
    },
    {
      title: "Cẩm nang nghi lễ",
      description:
        "Xem các bước chuẩn bị và lưu ý thực hành nghi lễ chu đáo theo nếp nhà.",
      icon: Compass,
      image: "/images/ritual_ram.jpg",
      imageSet: "/images/ritual_ram-home-sm.webp 640w, /images/ritual_ram-home-lg.webp 1376w",
      onClick: onGoToRituals,
      buttonLabel: "Mở cẩm nang nghi lễ",
    },
    {
      title: "Không gian thiền an trú",
      description:
        "Lắng đọng tâm tư, thả lỏng thân tâm và tìm lại sự bình an nội tại.",
      icon: Flower2,
      image: "/images/zen_meditation.jpg",
      imageSet: "/images/zen_meditation-home-sm.webp 640w, /images/zen_meditation-home-lg.webp 1264w",
      onClick: onGoToZen,
      buttonLabel: "Vào không gian thiền",
    },
  ];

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
      description:
        "Lắng nghe cảm xúc để nhận một gợi ý nhẹ nhàng cho ngày mới.",
      buttonLabel: "Chọn tâm trạng",
      onClick: onSelectMoodClick,
    },
    xinxam: {
      title: "Gieo quẻ đầu ngày",
      description:
        "Chọn một khía cạnh cuộc sống để mở quẻ chỉ dẫn trong không gian chung.",
      buttonLabel: "Mở quẻ xăm",
      onClick: onGoToXinXam,
    },
    bamien: {
      title: "Khám phá văn hóa ba miền",
      description:
        "Tìm hiểu nét đẹp phong tục, lễ hội và tín ngưỡng theo từng vùng miền.",
      buttonLabel: "Chọn vùng văn hóa",
      onClick: onGoToCultureMap,
    },
    nghile: {
      title: "Phong tục và nếp nhà",
      description:
        "Xem các bước chuẩn bị chu đáo; thực hành linh hoạt theo nếp sống gia đình.",
      buttonLabel: "Mở cẩm nang",
      onClick: onGoToRituals,
    },
    trian: {
      title: "Gửi lời tri ân nguồn cội",
      description:
        "Dành một khoảng lặng ghi lại lòng biết ơn và gửi gắm yêu thương.",
      buttonLabel: "Mở góc tri ân",
      onClick: onGoToGratitude,
    },
  };

  const validTopicIds = sanitizeCulturalTopics(
    selectedTopics
  ) as CulturalTopicId[];

  // Cẩm nang nghi lễ đã có thẻ riêng ở phần khám phá phía dưới.
  const preferredSuggestions = validTopicIds.filter((id) => id !== "nghile" && id !== "cadao").slice(0, 3).map((id) => ({
    id,
    ...topicSuggestions[id],
  }));

  const shortcuts = (
          <nav aria-label="Truy cập nhanh" className="tltl-shortcuts">
            {[
              { label: "Lịch văn hóa", icon: CalendarDays, action: onOpenFullCalendar },
              { label: "Xin xăm", icon: Sparkles, action: onGoToXinXam },
              { label: "Nghi lễ", icon: BookOpen, action: onGoToRituals },
              { label: "Tâm trạng", icon: Flower2, action: onSelectMoodClick },
              { label: "Thiền", icon: Bell, action: onGoToZen },
              { label: "Văn hóa", icon: Compass, action: onGoToCulture },
            ].map(({ label, icon: Icon, action }) => (
              <button type="button" key={label} onClick={action}>
                <Icon size={21} strokeWidth={1.65} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </nav>
  );

  return (
    <div className="screen-shell">
      <main className="page-container max-w-6xl py-6 sm:py-8">
        {/* ========================================================= */}
        {/* 1. HEADER NGÀY MỚI CÓ LỜI CHÀO ĐỘNG & NÚT THỈNH CHUÔNG     */}
        {/* ========================================================= */}
        {guestHome && (
          <section className="tltl-welcome" aria-labelledby="guest-title">
            <div>
              <p className="tltl-kicker">Sảnh chùa 3D</p>
              <h1 id="guest-title" tabIndex={-1} className="font-display">Một khoảng lặng<br />giữa đời thường</h1>
              <p className="tltl-lead">Dạo một vòng sân chùa, thỉnh chuông hoặc ghé chính điện dâng hương.</p>
              <div className="tltl-links">
                <a href="/sanh">Qua cổng tam quan <ArrowRight size={17} aria-hidden="true" /></a>
                <a href="/sanh?spawn=hall">Vào thẳng chính điện</a>
              </div>
              <button type="button" onClick={onGoToExperience}>Xem trải nghiệm khác <ArrowRight size={16} aria-hidden="true" /></button>
            </div>
            <figure>
              <img src="/images/sanh-home.webp" fetchPriority="high" alt="Từ cổng tam quan nhìn vào chính điện" />
            </figure>
          </section>
        )}
        {guestHome && shortcuts}
        <FirstVisitGuide
          onSelectMood={onSelectMoodClick}
          onOpenCalendar={onOpenFullCalendar}
          onGoToXinXam={onGoToXinXam}
        />
        <header className="mb-8">
          {!guestHome && <div className="tltl-member">
          <h1
            tabIndex={-1}
            className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-ink tracking-tight mb-2 flex items-center flex-wrap outline-none focus:outline-none focus-visible:outline-none focus:ring-0"
          >
            <span className="today-seal-badge" aria-hidden="true">
              安
            </span>
            <span className="text-2xl sm:text-4xl lg:text-5xl">
              <span className={memberName?.trim() ? "block text-sm font-medium font-sans tracking-normal text-muted" : undefined}>{timeGreeting}</span>
              {memberName?.trim() && <bdi>{memberName.trim()}</bdi>}
            </span>
          </h1>

          <button
            type="button"
            onClick={hasMessage ? onViewSignalDetails : onSelectMoodClick}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-on-accent focus-visible:outline-offset-4"
          >
            <Flower2 size={17} aria-hidden="true" />
            {hasMessage
              ? savedMessage ? "Xem lời nhắn đã lưu" : isActionDone ? "Xem lại lời nhắn" : "Đọc lời nhắn và thực hành"
              : isCheckedIn ? "Cập nhật tâm trạng" : "Chọn cảm xúc hôm nay"}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          </div>}
          <div className="tltl-date">
              <div className="tltl-date-info">
                <CalendarDays size={22} aria-hidden="true" />
                <div>
                  <time dateTime={localDateISO}>{weekday}, {formattedSolarDate}</time>
                  {!calendarOpen && <strong>Âm lịch · {formattedLunarDate}{lunarToday.isLeapMonth ? " (nhuận)" : ""}</strong>}
                </div>
              </div>
            {/* Nút Thỉnh chuông thiền sớm có hiệu ứng sóng âm */}
            <div className="relative inline-flex items-center">
              {bellRinging && <span className="today-bell-ripple" aria-hidden="true" />}
              <button
                type="button"
                onClick={handleRingBell}
                className={`relative z-1 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-amber-700/25 bg-amber-500/8 hover:bg-amber-500/15 text-xs sm:text-sm font-medium text-amber-900 dark:text-amber-200 transition-all cursor-pointer shadow-xs active:scale-95 ${
                  bellRinging ? "border-amber-600 bg-amber-500/25 ring-2 ring-amber-400/30" : ""
                }`}
                title="Thỉnh chuông tĩnh tâm"
              >
                <Bell className={`w-3.5 h-3.5 ${bellRinging ? "animate-bounce text-amber-600 dark:text-amber-300" : ""}`} />
                <span>Phát tiếng chuông</span>
              </button>
            </div>
              <button type="button" aria-expanded={calendarOpen} aria-controls="today-calendar-panel"
                onClick={() => setCalendarOpen(open => !open)}>
                {calendarOpen ? "Thu gọn lịch" : "Xem lịch chi tiết"}
              </button>
          </div>


          <section
            aria-label="Chi tiết lịch âm dương hôm nay"
            id="today-calendar-panel" hidden={!calendarOpen}
            className="today-calendar-detail mt-5"
          >
            <div className="today-calendar-header">
              <div className="today-calendar-title-wrap">
                <span className="today-calendar-title-icon" aria-hidden="true">
                  <CalendarDays />
                </span>
                <div>
                  <p className="today-calendar-eyebrow">Âm dương lịch · hôm nay</p>
                  <h2 className="today-calendar-title">Ngày trong lịch Việt</h2>
                </div>
              </div>
              <span className="today-calendar-zone">Việt Nam <span aria-hidden="true">·</span> UTC+7</span>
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
                  <div className="today-calendar-meta-canchi">
                    <span>Can Chi</span>
                    <div className="today-calendar-canchi-tags">
                      <span><strong>Ngày</strong> {canChiDay.name}</span>
                      <span className="sep">·</span>
                      <span><strong>Tháng</strong> {canChiMonth}</span>
                      <span className="sep">·</span>
                      <span><strong>Năm</strong> {lunarToday.canChiYear}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="today-calendar-aside">
                <div className="today-calendar-deity">
                  <div className="flex items-center justify-between gap-2">
                    <p className="today-calendar-section-label">Lịch dân gian hôm nay</p>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border border-amber-600/20 bg-amber-500/10 text-amber-900 dark:text-amber-200">
                      Gợi ý nếp nghĩ
                    </span>
                  </div>
                  <h3>Trực nhật · {dayDeity ?? "Bình an"}</h3>
                  <p>
                    {dayDeity === "Huyền Vũ"
                      ? "Theo nếp nghĩ xưa, ngày này nên hướng nội, điềm tĩnh lắng nghe và cẩn trọng lời ăn tiếng nói để giữ trọn sự hòa nhã."
                      : "Quan niệm thần trực ngày cổ truyền nhắc nhở con người điều hòa nhịp sống và hướng về sự an ổn nội tâm."}
                  </p>
                </div>
                <div className="today-calendar-hours">
                  <h3>
                    <Clock3 aria-hidden="true" className="w-3.5 h-3.5 text-accent" />
                    <span>Giờ Hoàng Đạo</span>
                    <span className="text-[11px] font-normal text-muted ml-auto">Khung giờ lành trong ngày</span>
                  </h3>
                  <div className="today-calendar-hour-list">
                    {auspiciousHours.map((hour) => (
                      <span key={hour}>{hour.replace(/(\d{2})[–-](\d{2})/, (_match, start: string, end: string) => `${Number(start)}-${Number(end)}`)}</span>
                    ))}
                  </div>
                </div>
                <p className="today-calendar-disclaimer">
                  Quan niệm ngày giờ tốt xấu là tập tục dân gian, không dự báo hay bảo đảm kết quả.
                </p>
              </div>
            </div>
          </section>
        </header>
        {!guestHome && (
          <>
            <Sanh3DGatewayBanner className="mb-8" />
            {shortcuts}
          </>
        )}

        {/* ========================================================= */}
        {/* 2. KHU VỰC TRỌNG TÂM: ĐÃ CHECK-IN HOẶC CHƯA CHECK-IN       */}
        {/* ========================================================= */}
        {isCheckedIn && signal ? (
          /* TRƯỜNG HỢP A: BỨC TRƯỚNG LỜI GỢI MỞ CHIÊM NGHIỆM */
          <section
            aria-labelledby="today-signal-title"
            className="today-scroll-card"
          >
            <div className="today-scroll-golden-rim" aria-hidden="true" />

            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent/10 border border-accent/20 text-accent font-semibold text-xs sm:text-sm tracking-wide">
                <Flower2 className="w-3.5 h-3.5" aria-hidden="true" />
                <h2 id="today-signal-title" className="font-medium">
                  Thông điệp dành riêng cho bạn
                </h2>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent text-on-accent px-3 py-1 text-xs font-semibold shadow-xs">
                <Sparkles className="w-3 h-3 text-amber-200" aria-hidden="true" />
                <span>Tâm trạng: {mood}</span>
              </span>
            </div>

            {/* Hai câu biên soạn minh họa */}
            <blockquote className="today-poem-quote">
              <p className="mb-1">{signal.poem.line1}</p>
              <p>{signal.poem.line2}</p>
            </blockquote>

            <p className="text-sm sm:text-base text-muted italic max-w-2xl leading-relaxed mt-2">
              {signal.poem.subtext}
            </p>

            {/* Thẻ Một việc nhỏ nuôi dưỡng tâm an */}
            <div className="today-action-box">
              <div className="flex items-start gap-3">
                {isActionDone ? (
                  <div className="w-8 h-8 rounded-full bg-success/15 border border-success/30 flex items-center justify-center text-success shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  </div>
                ) : (
                  <div className="w-8 h-8 rounded-full bg-accent/12 border border-accent/25 flex items-center justify-center text-accent shrink-0 mt-0.5">
                    <Flower2 className="w-4 h-4" aria-hidden="true" />
                  </div>
                )}

                <div className="flex-1">
                  <p className="text-xs font-semibold text-accent uppercase tracking-wider mb-0.5">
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

            {/* Các nút hành động */}
            <div className="flex flex-col sm:flex-row gap-3.5 mt-6">
              <button
                type="button"
                onClick={onViewSignalDetails}
                className="today-primary-btn group"
              >
                <span className="today-btn-sheen" />
                <span>
                  {savedMessage ? "Xem lời nhắn đã lưu" : isActionDone
                    ? "Xem lại lời chiêm nghiệm"
                    : "Đọc tiếp và thực hành"}
                </span>
                <ArrowRight
                  className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </button>

              <Button
                type="button"
                variant="outline"
                size="default"
                onClick={onSelectMoodClick}
                className="hover:border-accent/40"
              >
                Cập nhật lại tâm trạng
              </Button>
            </div>
          </section>
        ) : (
          /* TRƯỜNG HỢP B: BÀN TRÀ SỚM MỜI GỌI CHECK-IN */
          <section
            aria-labelledby="today-checkin-title"
            className={"today-tea-intro-card grid grid-cols-1 md:grid-cols-12 overflow-hidden" + " tltl-mood"}
          >
            <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent mb-3">
                <Flower2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{guestHome ? "Một phút cho mình" : isCheckedIn ? "Cảm xúc hôm nay" : timeHeroTag}</span>
              </div>

              <h2
                id="today-checkin-title"
                className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold text-ink leading-snug mb-3"
              >
                {guestHome ? "Hôm nay bạn thấy thế nào?" : isCheckedIn ? "Bạn đã ghi nhận cảm xúc hôm nay" : "Hôm nay bạn đang cảm thấy thế nào?"}
              </h2>

              <p className="text-base text-muted leading-relaxed max-w-lg mb-6">
                {guestHome ? "Chọn cảm xúc gần nhất với bạn để nhận một lời nhắn và gợi ý nhỏ cho hôm nay." : isCheckedIn ? "Nếu cảm xúc đã thay đổi, bạn có thể cập nhật ngay tại đây." : "Chọn cảm xúc gần nhất với bạn để nhận một lời nhắn và một việc nhỏ có thể làm hôm nay."}
              </p>

              <div>
                <button
                  type="button"
                  onClick={onSelectMoodClick}
                  className="today-primary-btn group"
                >
                  <span className="today-btn-sheen" />
                  <span>{isCheckedIn ? "Cập nhật tâm trạng" : guestHome ? "Chọn cảm xúc" : "Chọn tâm trạng ngay"}</span>
                  <ArrowRight
                    className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </button>
              </div>

              <p className="mt-3.5 text-xs text-muted flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-gold" />
                <span>{guestHome ? "Không cần đăng nhập" : "Dành một phút để lắng nghe mình"}</span>
              </p>
            </div>

            <div className="md:col-span-5 p-4 sm:p-6 flex items-center justify-center">
              <div className="w-full aspect-[4/3] rounded-2xl overflow-hidden shadow-sm border border-amber-900/15 dark:border-amber-400/20 bg-surface-soft relative group">
                <picture className="contents">
                  <source type="image/webp" srcSet="/images/tea_bowl-home-sm.webp 640w, /images/tea_bowl-home-lg.webp 1200w" sizes="auto, (min-width: 768px) 42vw, 100vw" />
                  <img
                    src="/images/tea_bowl.jpg"
                    alt="Chén trà trong không gian yên tĩnh thanh tịnh"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-104 filter contrast-[0.96] brightness-[1.02]"
                  />
                </picture>
                <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent pointer-events-none" aria-hidden="true" />
                {/* Làn khói trà bốc lên nhẹ nhàng */}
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

        {/* Nhắc lịch cá nhân nếu có */}
        <div className="mt-7">
          <TodayReminderCard
            email={currentUserEmail}
            onOpenReminders={onGoToReminders}
          />
        </div>

        {/* ========================================================= */}
        {/* 3. THEO CHỦ ĐỀ QUAN TÂM (NẾU CÓ CÀI ĐẶT)                   */}
        {/* ========================================================= */}
        {preferredSuggestions.length > 0 && (
          <section
            aria-labelledby="today-preferred-title"
            className="mt-10 sm:mt-12"
          >
            <div className="mb-5">
              <h2
                id="today-preferred-title"
                className="font-display text-xl sm:text-2xl font-semibold text-ink"
              >
                {guestHome ? "Có thể bạn quan tâm" : "Gợi ý theo chủ đề bạn yêu thích"}
              </h2>
              <p className="text-sm sm:text-base text-muted mt-1">
                {guestHome ? "Chọn một chủ đề để bắt đầu." : "Nội dung được cá nhân hóa dựa trên sở thích bạn đã chọn trong Cài đặt."}
              </p>
            </div>

            <div className={preferredSuggestions.length === 1 ? "grid grid-cols-1 gap-4" : preferredSuggestions.length === 2 ? "grid gap-4 md:grid-cols-2" : "grid gap-4 md:grid-cols-3"}>
              {preferredSuggestions.map((suggestion) => (
                <article
                  key={suggestion.id}
                  className="today-heritage-card p-6"
                >
                  <CornerOrnament className="today-card-corner today-card-corner--tl" />
                  <CornerOrnament className="today-card-corner today-card-corner--br" />

                  <div>
                    <h3 className="font-display text-lg font-semibold text-ink mb-2">
                      {suggestion.title}
                    </h3>
                    <p className="text-sm text-muted leading-relaxed mb-5">
                      {suggestion.description}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={suggestion.onClick}
                    className="w-full justify-between hover:border-accent/40"
                  >
                    <span>{suggestion.buttonLabel}</span>
                    <ArrowRight className="h-4 w-4 text-accent" aria-hidden="true" />
                  </Button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* ========================================================= */}
        {/* 4. BA HÀNH TRÌNH TĨNH TẠI — THẺ BÀI CỔ PHONG               */}
        {/* ========================================================= */}
        <section
          aria-labelledby="today-explore-title"
          className={guestHome ? "tltl-explore mt-10 sm:mt-14" : "mt-10 sm:mt-14"}
        >
          <div className="mb-6">
            <h2
              id="today-explore-title"
              className="font-display text-xl sm:text-2xl font-semibold text-ink mb-1.5"
            >
              Bạn muốn tìm gì?
            </h2>
            <p className="text-sm sm:text-base text-muted">
              Đọc về văn hóa Việt, tìm hiểu nghi lễ hoặc dành vài phút để thiền.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {activities.map((activity) => {
              const Icon = activity.icon;

              return (
                <article
                  key={activity.title}
                  className="today-heritage-card overflow-hidden flex flex-col"
                >
                  <CornerOrnament className="today-card-corner today-card-corner--tl" />
                  <CornerOrnament className="today-card-corner today-card-corner--br" />

                  {activity.image && (
                    <div className="today-card-image-box">
                      <picture className="contents">
                        <source type="image/webp" srcSet={activity.imageSet} sizes="auto, (min-width: 1024px) 33vw, 100vw" />
                        <img
                          src={activity.image}
                          alt={activity.title}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover transition-transform duration-500 hover:scale-103"
                        />
                      </picture>
                    </div>
                  )}

                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-center gap-2 mb-2.5">
                      <div className="w-8 h-8 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center text-accent shrink-0">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <h3 className="font-display text-lg font-semibold text-ink">
                        {activity.title}
                      </h3>
                    </div>

                    <p className="text-sm text-muted leading-relaxed mb-5">
                      {activity.description}
                    </p>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={activity.onClick}
                      className="mt-auto w-full justify-between hover:border-accent hover:bg-surface-soft"
                    >
                      <span>{activity.buttonLabel}</span>
                      <ArrowRight className="w-4 h-4 text-accent" aria-hidden="true" />
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
        {guestHome && onRegister && onLogin && (
          <section aria-labelledby="guest-account-title"
            className="mt-8 flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-lg">
              <h2 id="guest-account-title" className="font-display text-2xl font-semibold text-ink">
                Nhật ký cảm xúc
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Tạo tài khoản để lưu nhật ký và xem lại cảm xúc theo ngày. Bạn vẫn có thể khám phá trang này mà không cần đăng nhập.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <button type="button" onClick={onRegister}
                className="min-h-11 rounded-xl bg-[#8c2225] px-5 py-3 text-sm font-semibold text-white hover:underline focus-visible:outline-offset-4">
                Tạo tài khoản
              </button>
              <button type="button" onClick={onLogin}
                className="min-h-11 px-2 text-sm font-semibold text-accent underline underline-offset-4 focus-visible:outline-offset-4">
                Đăng nhập
              </button>
            </div>
          </section>
        )}

        {/* Trust Banner / Lời cam kết minh bạch */}
        <section
          aria-labelledby="today-trust-badge"
          className="mt-14 rounded-2xl border border-line/80 bg-gradient-to-r from-amber-500/5 via-surface to-red-500/5 p-5 shadow-sm transition-all hover:border-accent/40"
        >
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 max-w-4xl mx-auto">
            <div className="flex items-center gap-3.5 text-left">
              <div className="w-10 h-10 rounded-full bg-accent/10 border border-accent/25 flex items-center justify-center text-accent shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 id="today-trust-badge" className="font-display text-lg font-semibold text-ink">
                  Nguồn tư liệu
                </h2>
                <p className="text-sm text-muted mt-1">
                  Tìm hiểu cách Tin Lắm Tâm Linh chọn lọc và đối chiếu thông tin.
                </p>
              </div>
            </div>
            {onGoToAbout && (
              <button
                type="button"
                onClick={onGoToAbout}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-accent border border-accent/30 bg-surface hover:bg-accent/10 hover:border-accent transition-colors shrink-0 shadow-xs"
              >
                <span>Về chúng tôi và nguồn tư liệu</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};

const CornerOrnament: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    viewBox="0 0 28 28"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 24V9a5 5 0 0 1 5-5h15" />
    <path d="M9 19v-7a3 3 0 0 1 3-3h7" />
    <rect x="7" y="7" width="3" height="3" fill="currentColor" rx="0.5" />
  </svg>
);
