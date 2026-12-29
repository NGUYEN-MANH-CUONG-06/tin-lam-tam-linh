import { toast } from "../components/ui/Toast";
import { UnverifiedImage } from "../components/UnverifiedImage";
import React, { useState, useEffect, useMemo } from "react";
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Sparkles,
  Compass,
  Flower2,
  BookOpen,
  ArrowRight,
  Printer,
  Share2,
  Bookmark,
  CheckCircle2,
  CalendarPlus,
  Download,
  ExternalLink,
  Landmark,
  Waves,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Badge } from "@/src/components/ui/badge";
import { Card } from "@/src/components/ui/card";
import { getReliableLunarDate, CalendarEventItem } from "../data/calendarData";
import { getEventContextBridgeKind } from "../data/calendarScreenHelpers";
import { loadCalendarEvent } from "../data/contentService";
import { DetailNotFound } from "../components/DetailNotFound";
import { ScrollReveal } from "../components/ScrollReveal";
import "../styles/CulturalCalendarScreen.css";

interface EventDetailScreenProps {
  eventId?: string;
  currentUserEmail?: string;
  onBackToCalendar: () => void;
  onGoToRituals?: () => void;
  onGoToHome: () => void;
  onGoToExplore?: () => void;
}

type TextSize = "normal" | "medium" | "large";

const EventDetailSkeleton: React.FC = () => (
  <div className="screen-shell" role="status" aria-label="Đang tải sự kiện">
    <main className="page-container max-w-6xl pt-4 pb-20 animate-pulse space-y-6">
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-line/50">
        <div className="h-4 w-56 rounded bg-surface-soft" />
        <div className="h-8 w-44 rounded-lg bg-surface-soft" />
      </div>
      <div className="space-y-3">
        <div className="flex gap-2">
          <div className="h-6 w-28 rounded-full bg-surface-soft" />
          <div className="h-6 w-24 rounded-full bg-surface-soft" />
        </div>
        <div className="h-10 w-3/4 rounded-xl bg-surface-soft" />
        <div className="h-5 w-1/2 rounded bg-surface-soft" />
        <div className="h-4 w-2/3 rounded bg-surface-soft" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {Array.from({ length: 3 }, (_, idx) => (
          <div
            key={idx}
            className="h-20 rounded-2xl border border-line bg-surface-soft/60"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="aspect-[16/9] sm:aspect-[21/9] w-full rounded-3xl bg-surface-soft" />
          <div className="h-6 w-1/2 rounded bg-surface-soft" />
          <div className="space-y-2.5">
            <div className="h-4 w-full rounded bg-surface-soft" />
            <div className="h-4 w-11/12 rounded bg-surface-soft" />
            <div className="h-4 w-4/5 rounded bg-surface-soft" />
          </div>
        </div>
        <div className="lg:col-span-4 space-y-5">
          <div className="h-52 rounded-3xl border border-line bg-surface-soft/60" />
          <div className="h-40 rounded-3xl border border-line bg-surface-soft/60" />
        </div>
      </div>
    </main>
  </div>
);

const EventDetailContent: React.FC<EventDetailScreenProps> = ({
  eventId = "le-soc-vong-ngay-ram",
  currentUserEmail,
  onBackToCalendar,
  onGoToRituals,
  onGoToHome,
  onGoToExplore,
}) => {
  const [remoteEvent, setRemoteEvent] = useState<CalendarEventItem | null>(
    null,
  );
  const [remoteLoadFailed, setRemoteLoadFailed] = useState(false);
  const eventParts = eventId.split(":");
  const isApiEvent = eventParts.length === 5 && eventParts[0] === "api";
  const isDynamicEvent = isApiEvent;
  const event = remoteEvent || {
    id: eventId,
    title: "Đang tải sự kiện",
    day: Number(eventParts[4]) || 1,
    month: Number(eventParts[3]) || 1,
    year: Number(eventParts[2]) || new Date().getFullYear(),
    type: "festival" as const,
    typeLabel: "Sự kiện văn hóa",
    region: "Việt Nam",
    shortDesc: "",
    lunarDate: "",
  };

  const [readingProgress, setReadingProgress] = useState(0);
  const [textSize, setTextSize] = useState<TextSize>("normal");
  const [copiedLink, setCopiedLink] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState<boolean>(() => {
    try {
      const key = `tltl-calendar-bookmark-${currentUserEmail || "guest"}-${eventId}`;
      return localStorage.getItem(key) === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!isDynamicEvent) {
      setRemoteEvent(null);
      setRemoteLoadFailed(false);
      return;
    }
    let cancelled = false;
    setRemoteEvent(null);
    setRemoteLoadFailed(false);
    void loadCalendarEvent(eventParts[1])
      .then((item) => {
        if (cancelled) return;
        if (item.verified !== true)
          throw new Error("Sự kiện này chưa được duyệt xuất bản.");
        const day = Number(eventParts[4]);
        const month = Number(eventParts[3]);
        const year = Number(eventParts[2]);
        const lunar = getReliableLunarDate(day, month, year);
        setRemoteEvent({
          id: eventId,
          title: String(item.title || "Sự kiện văn hóa"),
          day,
          month,
          year,
          type: "festival",
          typeLabel: String(item.typeLabel || "Sự kiện văn hóa"),
          region: String(item.region || "Việt Nam"),
          shortDesc: String(item.shortDesc || ""),
          lunarDate: `${lunar.lunarDay}/${lunar.lunarMonth}${lunar.isLeapMonth ? " nhuận" : ""}`,
          verifiedSource:
            item.verified === true ? String(item.source || "") : undefined,
        });
      })
      .catch(() => {
        if (!cancelled) setRemoteLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, isDynamicEvent]);

  const eventDate = new Date(event.year, event.month - 1, event.day);
  const eventDateLabel = eventDate.toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const isPastEvent = eventDate < startOfToday;

  // Track scroll reading progress
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });

    const handleScroll = () => {
      const totalHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const progress = Math.min(
          100,
          Math.max(0, (window.scrollY / totalHeight) * 100),
        );
        setReadingProgress(progress);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [eventId]);

  const toggleBookmark = () => {
    const nextState = !isBookmarked;
    setIsBookmarked(nextState);
    try {
      const key = `tltl-calendar-bookmark-${currentUserEmail || "guest"}-${eventId}`;
      if (nextState) {
        localStorage.setItem(key, "true");
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
  };

  const handleCopyLink = async () => {
    try {
      if (!navigator.clipboard?.writeText)
        throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      toast.info(
        "Bạn có thể sao chép liên kết từ thanh địa chỉ trình duyệt.",
        "Chia sẻ",
      );
    }
  };

  const textSizeClass = useMemo(() => {
    switch (textSize) {
      case "medium":
        return "text-[18px] sm:text-[19px] leading-[2.0]";
      case "large":
        return "text-[20px] sm:text-[21px] leading-[2.1]";
      default:
        return "text-[16px] sm:text-[17px] leading-[1.85]";
    }
  }, [textSize]);

  // Generate Google Calendar Link
  const googleCalendarUrl = useMemo(() => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const dateStr = `${event.year}${pad(event.month)}${pad(event.day)}`;
    const startTime = `${dateStr}T010000Z`;
    const endTime = `${dateStr}T120000Z`;

    const title = encodeURIComponent(`[Lịch Văn Hóa] ${event.title}`);
    const details = encodeURIComponent(
      `${event.shortDesc}\n\nÂm lịch: ${event.lunarDate}\nÝ nghĩa: ${event.coreMeaning || "Tri ân cội nguồn"}`,
    );
    const location = encodeURIComponent(
      event.scope || event.region || "Việt Nam",
    );

    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${startTime}/${endTime}&details=${details}&location=${location}`;
  }, [event]);

  // Download iCal (.ics) file
  const handleDownloadIcs = () => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const escapeIcs = (value: string) =>
      value
        .replace(/\\/g, "\\\\")
        .replace(/\r?\n/g, "\\n")
        .replace(/,/g, "\\,")
        .replace(/;/g, "\\;");
    const startDate = new Date(
      Date.UTC(event.year, event.month - 1, event.day),
    );
    const endDate = new Date(
      Date.UTC(event.year, event.month - 1, event.day + 1),
    );
    const dateStr = `${startDate.getUTCFullYear()}${pad(startDate.getUTCMonth() + 1)}${pad(startDate.getUTCDate())}`;
    const nextDateStr = `${endDate.getUTCFullYear()}${pad(endDate.getUTCMonth() + 1)}${pad(endDate.getUTCDate())}`;
    const safeFilename = event.id.replace(/[^a-zA-Z0-9_-]/g, "-");

    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Tin Lam Tam Linh//Lich Van Hoa Viet//VI",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      `UID:${safeFilename}-${dateStr}@tinlamtamlinh.vn`,
      `DTSTAMP:${dateStr}T000000Z`,
      `DTSTART;VALUE=DATE:${dateStr}`,
      `DTEND;VALUE=DATE:${nextDateStr}`,
      `SUMMARY:${escapeIcs(event.title)}`,
      `DESCRIPTION:${escapeIcs(`${event.shortDesc} - Âm lịch: ${event.lunarDate}`)}`,
      `LOCATION:${escapeIcs(event.scope || event.region)}`,
      "STATUS:CONFIRMED",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([icsContent], {
      type: "text/calendar;charset=utf-8",
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${safeFilename}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  // Contextual Bridge CTA derived dynamically from event data
  const contextBridge = useMemo(() => {
    const kind = getEventContextBridgeKind(event);
    if (kind === "rituals") {
      return {
        tag: "CẨM NANG NGHI LỄ TẠI GIA",
        title: "Xem hướng dẫn chuẩn bị nghi thức & bài khấn tại gia",
        desc: "Chuẩn bị chén nước trong, nén hương mộc và bài khấn truyền thống tinh giản, trang nghiêm trước bàn thờ gia tiên.",
        actionLabel: "Xem Cẩm nang Nghi lễ",
        icon: <BookOpen className="w-4 h-4" />,
        action: () => {
          if (onGoToRituals) onGoToRituals();
          else if (onGoToExplore) onGoToExplore();
          else onGoToHome();
        },
      };
    }

    if (kind === "explore") {
      return {
        tag: "KHÁM PHÁ VĂN HÓA & DI SẢN",
        title: "Tìm hiểu chiều sâu lễ hội & bản đồ di sản ba miền",
        desc: "Kết nối câu chuyện của ngày lễ với kiến trúc truyền thống, phong tục vùng miền và tư liệu văn hóa đã biên tập.",
        actionLabel: "Khám phá Văn hóa",
        icon: <Compass className="w-4 h-4" />,
        action: () => {
          if (onGoToExplore) onGoToExplore();
          else if (onGoToRituals) onGoToRituals();
          else onGoToHome();
        },
      };
    }

    return {
      tag: "KHOẢNG LẶNG CHIÊM NGHIỆM",
      title: "Góc tĩnh tâm & chiêm nghiệm đạo hiếu",
      desc: "Dành vài phút thưởng thức chén trà ấm, hồi tưởng nếp xưa và gửi trao lời chúc bình an tới người thân yêu.",
      actionLabel: "Về Trang chủ",
      icon: <Flower2 className="w-4 h-4" />,
      action: onGoToHome,
    };
  }, [event, onGoToRituals, onGoToExplore, onGoToHome]);

  if (isDynamicEvent && !remoteEvent) {
    return remoteLoadFailed ? (
      <DetailNotFound
        title="Không tìm thấy sự kiện"
        backLabel="Quay lại lịch"
        onBack={onBackToCalendar}
      />
    ) : (
      <EventDetailSkeleton />
    );
  }

  return (
    <div className="screen-shell relative">
      {/* Top Reading Progress Bar */}
      <div
        className="cal-detail-progress"
        style={{ width: `${readingProgress}%` }}
        aria-hidden="true"
      />

      <main className="page-container max-w-6xl pt-4 pb-20">
        {/* Top Breadcrumb & Reading Accessibility Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted mb-6 pb-3 border-b border-line/60">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGoToExplore ?? onGoToHome}
              className="hover:text-accent cursor-pointer transition-colors font-medium"
            >
              Khám phá
            </button>
            <span className="text-muted/60">›</span>
            <button
              type="button"
              onClick={onBackToCalendar}
              className="hover:text-accent cursor-pointer transition-colors font-medium"
            >
              Lịch văn hóa
            </button>
            <span className="text-muted/60">›</span>
            <span className="text-accent font-semibold truncate max-w-[220px] sm:max-w-md">
              {event.title}
            </span>
          </div>

          {/* Reading Accessibility Toolbar */}
          <div className="flex items-center gap-2">
            {/* Font size switcher */}
            <div className="flex items-center bg-surface border border-line rounded-lg p-0.5 text-xs">
              {(
                [
                  { size: "normal", label: "A", title: "Cỡ chữ chuẩn" },
                  { size: "medium", label: "A+", title: "Cỡ chữ vừa" },
                  { size: "large", label: "A++", title: "Cỡ chữ lớn" },
                ] as const
              ).map((option) => (
                <button
                  key={option.size}
                  type="button"
                  title={option.title}
                  onClick={() => setTextSize(option.size)}
                  className={`px-2 py-1 rounded transition-colors cursor-pointer !min-h-0 h-7 ${
                    textSize === option.size
                      ? "bg-accent-soft text-accent font-bold"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {/* Print Button */}
            <button
              type="button"
              onClick={() => window.print()}
              title="In thông tin sự kiện văn hóa"
              className="p-1.5 rounded-lg border border-line bg-surface hover:border-accent hover:text-accent transition-colors flex items-center gap-1 text-xs text-muted cursor-pointer !min-h-0 h-8"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">In</span>
            </button>

            {/* Bookmark Button */}
            <button
              type="button"
              onClick={toggleBookmark}
              title={
                isBookmarked
                  ? "Bỏ đánh dấu sự kiện"
                  : "Lưu vào danh sách yêu thích"
              }
              className={`p-1.5 rounded-lg border transition-colors flex items-center gap-1 text-xs cursor-pointer !min-h-0 h-8 ${
                isBookmarked
                  ? "border-accent bg-accent-soft text-accent font-semibold"
                  : "border-line bg-surface text-muted hover:border-accent hover:text-accent"
              }`}
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${isBookmarked ? "fill-current" : ""}`}
              />
              <span className="hidden sm:inline">
                {isBookmarked ? "Đã lưu" : "Lưu"}
              </span>
            </button>

            {/* Share / Copy Link Button */}
            <button
              type="button"
              onClick={handleCopyLink}
              title="Sao chép liên kết chia sẻ"
              className="p-1.5 rounded-lg border border-line bg-surface hover:border-accent hover:text-accent transition-colors flex items-center gap-1 text-xs text-muted cursor-pointer !min-h-0 h-8"
            >
              {copiedLink ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                  <span className="text-success font-semibold">Đã chép</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Chia sẻ</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Badges Strip Header */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <Badge
            variant="outline"
            className="text-xs font-semibold px-3 py-1 uppercase bg-gold-soft text-gold border-gold/35 rounded-full"
          >
            ✦ {event.typeLabel}
          </Badge>

          <Badge
            variant="outline"
            className="text-xs font-medium px-3 py-1 bg-surface text-ink border-line rounded-full"
          >
            {event.region}
          </Badge>

          {event.badge && (
            <Badge className="text-xs font-semibold px-3 py-1 bg-action text-on-action shadow-xs rounded-full">
              {event.badge}
            </Badge>
          )}
        </div>

        {/* Main Title & Solar/Lunar Date Bar */}
        <div className="mb-6">
          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-ink mb-3 leading-snug">
            {event.title}
          </h1>

          <div className="flex flex-wrap items-center gap-3 text-sm sm:text-base text-accent font-semibold mb-3">
            <span className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-accent" />
              <span>{eventDateLabel}</span>
            </span>
            <span className="text-muted/60">•</span>
            <span className="text-gold font-medium">
              Âm lịch: {event.lunarDate}
            </span>
          </div>

          {isPastEvent && (
            <div className="mb-4 rounded-2xl border border-line bg-surface-soft/70 px-4 py-3 text-xs sm:text-sm text-muted leading-relaxed">
              <span>
                ✤ Sự kiện đã diễn ra trong chu kỳ lịch. Tư liệu văn hóa được
                lưu giữ trọn vẹn để bạn chiêm nghiệm và đối chiếu thường niên.
              </span>
            </div>
          )}

          <p className="text-sm sm:text-base text-ink/85 leading-relaxed max-w-4xl font-serif">
            {event.shortDesc}
          </p>
        </div>

        {/* 3 Meta Info Strip Cards */}
        <ScrollReveal variant="up" delay={75} className="mb-8">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-surface border border-line flex items-center gap-3.5 shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0 border border-accent/25">
                <Calendar className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wider font-bold text-muted">
                  Thời điểm diễn ra
                </div>
                <div className="font-semibold text-xs sm:text-sm text-ink truncate">
                  {event.timing || event.lunarDate}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-surface border border-line flex items-center gap-3.5 shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-gold-soft text-gold flex items-center justify-center shrink-0 border border-gold/25">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wider font-bold text-muted">
                  Phạm vi lưu truyền
                </div>
                <div className="font-semibold text-xs sm:text-sm text-ink truncate">
                  {event.scope || event.region}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-surface border border-line flex items-center gap-3.5 shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0 border border-accent/25">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wider font-bold text-muted">
                  Ý nghĩa cốt lõi
                </div>
                <div className="font-semibold text-xs sm:text-sm text-ink line-clamp-1">
                  {event.coreMeaning || "Tri ân cội nguồn & Nuôi dưỡng tâm lành"}
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* 2-Column Content Layout: Left Body (8 cols) & Right Sticky Sidebar (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start mb-16">
          {/* Left Column (8 cols) */}
          <div className="lg:col-span-8 space-y-8">
            {/* Hero Artwork Image Card */}
            <ScrollReveal variant="scale">
              <div className="rounded-3xl overflow-hidden bg-surface border border-gold/30 shadow-md">
                <div className="relative aspect-[16/9] sm:aspect-[21/9] w-full bg-surface-soft overflow-hidden">
                  <UnverifiedImage
                    src={event.heroImage || "/images/ritual_ram.jpg"}
                    alt={event.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                  {event.heroCaption && (
                    <div className="absolute bottom-3 left-4 right-4 text-white/90 text-xs sm:text-sm font-medium drop-shadow-md">
                      {event.heroCaption}
                    </div>
                  )}
                </div>
              </div>
            </ScrollReveal>

            {/* Section 1: Chiều sâu ý nghĩa văn hóa & Drop Cap */}
            <ScrollReveal variant="up" as="section" className="space-y-4">
              <div className="flex items-center gap-2.5 mb-2 pb-2 border-b border-line/60">
                <span className="cal-section-bar" />
                <h2 className="font-display font-bold text-xl sm:text-2xl text-ink">
                  Chiều sâu nếp sống & Ý nghĩa văn hóa truyền đời
                </h2>
              </div>

              <div className={`space-y-4 text-ink ${textSizeClass}`}>
                {event.culturalMeaning?.paragraphs ? (
                  event.culturalMeaning.paragraphs.map((p, idx) => {
                    if (idx === 0) {
                      const firstChar = p.charAt(0);
                      const rest = p.slice(1);
                      return (
                        <p key={idx} className="text-justify">
                          <span className="float-left text-4xl sm:text-5xl font-serif font-bold text-accent mr-3 px-3 py-1 bg-accent-soft border border-accent/25 rounded-2xl shadow-xs leading-none">
                            {firstChar}
                          </span>
                          {rest}
                        </p>
                      );
                    }
                    return (
                      <p key={idx} className="text-justify leading-relaxed">
                        {p}
                      </p>
                    );
                  })
                ) : (
                  <p className="text-justify leading-relaxed">
                    Mỗi phong tục hay lễ hội trong văn hóa Việt đều là một nhịp
                    cầu nối kết con người với tổ tiên, với cộng đồng và với đất
                    trời. Dành thời gian tìm hiểu về ngày này giúp người trẻ
                    thấu hiểu mạch nguồn văn hóa, giữ được nếp nhà thanh tao mà
                    không vướng bận vào những hủ tục mê tín dị đoan.
                  </p>
                )}
              </div>

              {/* Callout Pull-Quote */}
              {event.culturalMeaning?.quote && (
                <div className="cal-quote-card my-6 p-5 sm:p-6 shadow-xs relative">
                  <Flower2 className="w-6 h-6 text-accent/35 absolute top-4 right-4 pointer-events-none" />
                  <blockquote className="font-serif italic font-semibold text-base sm:text-lg text-ink leading-relaxed pr-6">
                    “{event.culturalMeaning.quote}”
                  </blockquote>
                </div>
              )}
            </ScrollReveal>

            {/* Section 2: Thực hành phong tục truyền thống */}
            {event.customs && event.customs.length > 0 && (
              <ScrollReveal variant="up" as="section" className="space-y-4">
                <div className="flex items-center gap-2.5 mb-2 pb-2 border-b border-line/60">
                  <span className="cal-section-bar" />
                  <h2 className="font-display font-bold text-xl sm:text-2xl text-ink">
                    Những việc thường làm giản dị mà trang trọng
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {event.customs.map((custom, idx) => (
                    <div
                      key={idx}
                      className="p-5 rounded-2xl bg-surface border border-line hover:border-accent/40 hover:shadow-xs transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-gold shrink-0" />
                          <h3 className="font-display font-bold text-sm sm:text-base text-ink">
                            {custom.title}
                          </h3>
                        </div>
                        <p className="text-xs sm:text-sm text-ink/80 leading-relaxed">
                          {custom.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollReveal>
            )}

            {/* Section 3: Người trẻ thực hành & Nếp sống đương đại */}
            {event.youthActions && event.youthActions.length > 0 && (
              <ScrollReveal variant="up" as="section" className="space-y-4">
                <div className="flex items-center gap-2.5 mb-2 pb-2 border-b border-line/60">
                  <span className="cal-section-bar" />
                  <h2 className="font-display font-bold text-xl sm:text-2xl text-ink">
                    Hành động gợi ý cho người trẻ hôm nay
                  </h2>
                </div>

                <div className="space-y-3.5">
                  {event.youthActions.map((action) => (
                    <div
                      key={action.step}
                      className="p-4 sm:p-5 rounded-2xl bg-surface border border-line hover:border-accent/35 transition-all flex items-start gap-4 shadow-2xs"
                    >
                      <div className="w-8 h-8 rounded-xl bg-action text-on-action font-bold font-serif text-sm flex items-center justify-center shrink-0 shadow-xs">
                        0{action.step}
                      </div>
                      <div>
                        <h3 className="font-display font-bold text-sm sm:text-base text-ink mb-1">
                          {action.title}
                        </h3>
                        <p
                          className={`text-ink/85 leading-relaxed ${textSizeClass}`}
                        >
                          {action.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollReveal>
            )}

            {/* Section 4: Sắc thái văn hóa vùng miền */}
            {event.regionalNuances && (
              <ScrollReveal variant="up" as="section" className="space-y-4">
                <div className="flex items-center gap-2.5 mb-2 pb-2 border-b border-line/60">
                  <span className="cal-section-bar" />
                  <h2 className="font-display font-bold text-xl sm:text-2xl text-ink">
                    Sắc thái phong tục ba miền Bắc — Trung — Nam
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl border border-gold/25 bg-surface-soft/50">
                    <div className="flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider text-accent mb-1.5">
                      <Landmark className="w-3.5 h-3.5" />
                      <span>Miền Bắc</span>
                    </div>
                    <p className="text-xs sm:text-sm text-ink leading-relaxed">
                      {event.regionalNuances.bac}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl border border-gold/25 bg-surface-soft/50">
                    <div className="flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider text-accent mb-1.5">
                      <Waves className="w-3.5 h-3.5" />
                      <span>Miền Trung</span>
                    </div>
                    <p className="text-xs sm:text-sm text-ink leading-relaxed">
                      {event.regionalNuances.trung}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl border border-gold/25 bg-surface-soft/50">
                    <div className="flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider text-accent mb-1.5">
                      <Compass className="w-3.5 h-3.5" />
                      <span>Miền Nam</span>
                    </div>
                    <p className="text-xs sm:text-sm text-ink leading-relaxed">
                      {event.regionalNuances.nam}
                    </p>
                  </div>
                </div>

                {event.regionalNuances.note && (
                  <div className="p-4 rounded-2xl bg-surface-soft/70 border border-line text-xs text-muted leading-relaxed">
                    <strong>Ghi chú từ Ban Biên Tập:</strong>{" "}
                    {event.regionalNuances.note}
                  </div>
                )}
              </ScrollReveal>
            )}

            {/* Section 5: Contextual Bridge Card */}
            <ScrollReveal variant="scale">
              <div className="cal-bridge-card p-6 sm:p-7 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <Badge
                      variant="outline"
                      className="text-xs px-3 py-0.5 font-bold uppercase bg-gold-soft text-gold border-gold/30"
                    >
                      {contextBridge.tag}
                    </Badge>
                    <h3 className="font-display font-bold text-lg sm:text-xl text-ink">
                      {contextBridge.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted max-w-xl leading-relaxed">
                      {contextBridge.desc}
                    </p>
                  </div>
                  <Button
                    onClick={contextBridge.action}
                    className="shrink-0 font-semibold cursor-pointer shadow-sm min-h-11 px-5 bg-action hover:bg-action-hover text-on-action"
                  >
                    <span className="flex items-center gap-2">
                      {contextBridge.icon}
                      <span>{contextBridge.actionLabel}</span>
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </Button>
                </div>
              </div>
            </ScrollReveal>
          </div>

          {/* Right Column (4 cols): Sticky Sidebar Widgets */}
          <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            <ScrollReveal variant="fade" delay={150}>
              {/* Widget 1: Thêm vào lịch cá nhân (Google Calendar & iCal) */}
              <Card className="p-6 rounded-3xl bg-surface border border-gold/30 shadow-sm space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-line/60">
                  <CalendarPlus className="w-5 h-5 text-accent" />
                  <h2 className="font-display font-bold text-base text-ink">
                    Đồng bộ Lịch cá nhân
                  </h2>
                </div>

                <p className="text-xs text-muted leading-relaxed">
                  Thêm sự kiện này vào ứng dụng lịch điện thoại hoặc máy tính
                  của bạn để nhận thông báo chuẩn bị nếp nhà chu đáo.
                </p>

                <div className="space-y-2.5 pt-1">
                  <a
                    href={googleCalendarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-11 px-4 rounded-xl border border-accent/30 bg-accent-soft hover:border-accent text-accent text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>Thêm vào Google Calendar</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleDownloadIcs}
                    className="w-full min-h-11 px-4 rounded-xl border-line hover:border-accent/45 text-xs font-semibold text-ink flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải file Lịch (.ics cho iPhone/Mac/Outlook)</span>
                  </Button>
                </div>
              </Card>

              {/* Widget 2: Cẩm nang nghi lễ Shortcut */}
              {onGoToRituals && (
                <Card className="mt-6 p-6 rounded-3xl bg-surface-soft/55 border border-line shadow-xs space-y-3">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-accent">
                    CẨM NANG NGHI LỄ TẠI GIA
                  </div>

                  <h3 className="font-display font-bold text-base text-ink leading-snug">
                    Sửa soạn tiết lễ chu đáo, tinh giản
                  </h3>

                  <p className="text-xs text-muted leading-relaxed">
                    Xem chi tiết cách chuẩn bị chén nước thanh tịnh, đĩa quả
                    mùa, nén hương mộc và bài khấn cổ truyền.
                  </p>

                  <Button
                    type="button"
                    onClick={onGoToRituals}
                    className="w-full min-h-10 text-xs font-bold bg-action hover:bg-action-hover text-on-action rounded-xl gap-1.5 shadow-xs cursor-pointer"
                  >
                    <span>Xem cẩm nang nghi lễ</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Card>
              )}

              {/* Widget 3: Classical Quote Card */}
              <div className="mt-6 text-center p-5 rounded-3xl bg-surface border border-gold/25 text-xs text-muted italic leading-relaxed space-y-1.5">
                <Flower2 className="w-4 h-4 text-gold mx-auto" />
                <p>
                  “Cây có cội mới trổ cành xanh ngọn, nước có nguồn mới biển
                  rộng sông sâu.”
                </p>
              </div>
            </ScrollReveal>
          </div>
        </div>

        {/* Bottom Navigation */}
        <div className="pt-6 border-t border-line/60 flex flex-col sm:flex-row items-center justify-between gap-4">
          <Button
            variant="outline"
            onClick={onBackToCalendar}
            className="rounded-xl border-line text-xs font-semibold text-muted hover:text-ink gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại Lịch văn hóa</span>
          </Button>

          <Button
            variant="default"
            onClick={onGoToHome}
            className="rounded-xl bg-action text-on-action hover:bg-action-hover text-xs font-semibold gap-2 shadow-xs cursor-pointer"
          >
            <span>Về Trang chủ</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </main>
    </div>
  );
};

export const EventDetailScreen: React.FC<EventDetailScreenProps> = (props) => {
  const eventId = props.eventId ?? "le-soc-vong-ngay-ram";
  const parts = eventId.split(":");
  const isApiEvent =
    eventId.startsWith("api:") && parts.length === 5 && Boolean(parts[1]);
  if (!isApiEvent) {
    return (
      <DetailNotFound
        title="Không tìm thấy sự kiện văn hóa"
        backLabel="Về Lịch văn hóa"
        onBack={props.onBackToCalendar}
      />
    );
  }

  return <EventDetailContent {...props} eventId={eventId} key={eventId} />;
};
