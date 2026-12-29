import React, { useState, useEffect, useMemo } from "react";
import { ApiError, getSessionGeneration, isSessionCurrent } from "../lib/api";
import {
  loadCalendarNotes,
  saveCalendarNote,
  deleteCalendarNote,
} from "../data/memoryService";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Sparkles,
  Flower2,
  BookOpen,
  ArrowRight,
  Plus,
  Info,
  Heart,
  Trash2,
  Compass,
  LogIn,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Badge } from "@/src/components/ui/badge";
import { Card } from "@/src/components/ui/card";
import { AppDialog } from "../components/AppDialog";
import {
  CalendarEventType,
  CalendarEventItem,
  getReliableLunarDate,
  getCanChiDay,
  getCanChiMonth,
  getAuspiciousHoursForDay,
  loadCalendarPersonalNotes,
  CALENDAR_NOTES_CHANGED_EVENT,
  getCalendarNotesStorageKey,
  saveCalendarPersonalNotes,
} from "../data/calendarData";
import {
  CalendarFilterType,
  getSolarTermTransitionLabel,
  matchesCalendarFilter,
} from "../data/calendarScreenHelpers";
import { loadCalendarEvents, type RemoteContentItem } from "../data/contentService";
import "../styles/CulturalCalendarScreen.css";

interface CulturalCalendarScreenProps {
  onGoToToday?: () => void;
  onGoToHome?: () => void;
  onSelectEvent: (eventId: string) => void;
  onGoToRituals?: () => void;
  onGoToCulture?: () => void;
  onGoToGoodDays?: () => void;
  onGoToLogin?: () => void;
  currentUserEmail?: string;
}

const WEEKDAY_LABELS = [
  { full: "Thứ Hai", short: "T2" },
  { full: "Thứ Ba", short: "T3" },
  { full: "Thứ Tư", short: "T4" },
  { full: "Thứ Năm", short: "T5" },
  { full: "Thứ Sáu", short: "T6" },
  { full: "Thứ Bảy", short: "T7" },
  { full: "Chủ Nhật", short: "CN" },
];

export const CulturalCalendarScreen: React.FC<CulturalCalendarScreenProps> = ({
  onGoToToday,
  onGoToHome,
  onSelectEvent,
  onGoToRituals,
  onGoToCulture,
  onGoToGoodDays,
  onGoToLogin,
  currentUserEmail,
}) => {
  // Lấy thời gian thực tế từ hệ thống (Date)
  const today = useMemo(() => new Date(), []);
  const todayRealDay = today.getDate();
  const todayRealMonth = today.getMonth() + 1;
  const todayRealYear = today.getFullYear();

  // Khởi tạo trạng thái lịch động theo Date hiện tại
  const [selectedYear, setSelectedYear] = useState<number>(todayRealYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(todayRealMonth);
  const [selectedDay, setSelectedDay] = useState<number>(todayRealDay);

  const [activeFilter, setActiveFilter] = useState<CalendarFilterType>("all");
  const [showAddModal, setShowAddModal] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState("");
  const [newNoteDesc, setNewNoteDesc] = useState("");
  const [noteSaveError, setNoteSaveError] = useState("");
  const [noteDeleteError, setNoteDeleteError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const lock = React.useRef(false);
  const [busy, setBusy] = useState(false);

  async function change(item: CalendarEventItem, remove = false) {
    if (lock.current) return;
    const error = remove ? setNoteDeleteError : setNoteSaveError;
    const gen = getSessionGeneration();
    const email = currentUserEmail;
    lock.current = true;
    setBusy(true);
    setNoteDeleteError("");
    let deleted = false;
    try {
      if (remove) {
        const rows = email ? await loadCalendarNotes() : [];
        if (!Array.isArray(rows)) throw Error();
        const remote = rows.some((x) => x.id === item.id);
        if (!isSessionCurrent(gen)) return;
        if (remote) {
          await deleteCalendarNote(item.id);
          deleted = true;
        }
      } else if (email) {
        const input = {
          title: item.title,
          day: item.day,
          month: item.month,
          year: item.year,
          note: newNoteDesc.trim(),
        };
        const row: CalendarEventItem & { note?: string } =
          await saveCalendarNote(input);
        if (!isSessionCurrent(gen)) return;
        if (
          !row?.id ||
          row.title !== input.title ||
          row.year !== input.year ||
          row.month !== input.month ||
          row.day !== input.day
        ) {
          throw Error();
        }
        if ((row.note ?? "") !== input.note) {
          error(
            "Ngày này đã có ghi chú cùng tên với nội dung khác. Hãy đổi tên để lưu riêng.",
          );
          return;
        }
        item = {
          ...row,
          lunarDate: item.lunarDate || row.lunarDate,
          synced: true,
        };
      }
      if (!isSessionCurrent(gen)) return;
      const next = loadCalendarPersonalNotes(email).filter(
        (x) => x.id !== item.id,
      );
      if (!remove) next.unshift(item);
      if (!saveCalendarPersonalNotes(email, next)) {
        if (deleted) {
          setPersonalNotes(next);
          setConfirmDeleteId(null);
          error("Đã xóa trên tài khoản. Bản lưu trên thiết bị chưa cập nhật.");
          return;
        }
        if (!email || remove) {
          error(
            "Chưa cập nhật được lịch trên thiết bị. Hãy kiểm tra lại trước khi thử tiếp.",
          );
          return;
        }
        setNoteDeleteError(
          "Đã lưu vào tài khoản nhưng thiết bị chưa cập nhật.",
        );
      }
      setPersonalNotes(next);
      if (remove) {
        setConfirmDeleteId(null);
      } else {
        setNewNoteTitle("");
        setNewNoteDesc("");
        setShowAddModal(false);
      }
    } catch (err) {
      if (!isSessionCurrent(gen)) return;
      if (!remove && err instanceof ApiError && err.status === 409) {
        error(
          "Ngày này đã có ghi chú cùng tên với nội dung khác. Hãy đổi tên để lưu riêng.",
        );
        return;
      }
      error("Chưa xác nhận được thay đổi. Hãy kiểm tra lịch trước khi thử lại.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  // Dữ liệu "Ngày tôi lưu": nạp trực tiếp theo tài khoản riêng biệt
  const [personalNotes, setPersonalNotes] = useState<CalendarEventItem[]>(() =>
    loadCalendarPersonalNotes(currentUserEmail),
  );
  const [remoteEvents, setRemoteEvents] = useState<RemoteContentItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [calendarError, setCalendarError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoadingEvents(true);
    void loadCalendarEvents()
      .then((rows) => {
        if (cancelled) return;
        setRemoteEvents(rows);
        setCalendarError("");
      })
      .catch(() => {
        if (cancelled) return;
        setCalendarError(
          "Chưa tải được sự kiện từ máy chủ. Vui lòng tải lại trang; lịch ngày và ghi chú cá nhân vẫn dùng được.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingEvents(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Khi tài khoản đăng nhập thay đổi hoặc đăng xuất, tự động nạp lại đúng dữ liệu lịch
  useEffect(() => {
    const reload = () =>
      setPersonalNotes(loadCalendarPersonalNotes(currentUserEmail));
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === getCalendarNotesStorageKey(currentUserEmail)
      ) {
        reload();
      }
    };
    reload();
    window.addEventListener(CALENDAR_NOTES_CHANGED_EVENT, reload);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CALENDAR_NOTES_CHANGED_EVENT, reload);
      window.removeEventListener("storage", onStorage);
    };
  }, [currentUserEmail]);

  // Tổng hợp sự kiện: sự kiện lịch sử văn hóa đã kiểm chứng + ngày cá nhân người dùng thực sự lưu
  const allEvents = useMemo(() => {
    const remotePublicEvents: CalendarEventItem[] = [];
    const daysInYear =
      new Date(selectedYear, 1, 29).getMonth() === 1 ? 366 : 365;

    // 1. Tự động gắn 2 mốc phong tục quan trọng nhất của nếp nhà truyền thống: Sóc (Mùng 1) và Vọng (Rằm)
    for (let offset = 0; offset < daysInYear; offset += 1) {
      const date = new Date(selectedYear, 0, 1 + offset);
      const d = date.getDate();
      const m = date.getMonth() + 1;
      const lunar = getReliableLunarDate(d, m, selectedYear);
      if (lunar.isFirstDay) {
        remotePublicEvents.push({
          id: `custom:soc:${selectedYear}:${m}:${d}`,
          title: `Ngày Sóc (Mùng Một Âm lịch) - Khởi đầu thanh tịnh`,
          day: d,
          month: m,
          year: selectedYear,
          type: "custom",
          typeLabel: "Phong tục nếp nhà",
          region: "Toàn quốc",
          shortDesc: `Ngày đầu tháng theo nếp xưa: dọn dẹp hương án thanh tịnh, thắp nén trầm mộc và giữ tâm thế an hòa đón tháng mới.`,
          lunarDate: `Âm lịch: 1/${lunar.lunarMonth}${lunar.isLeapMonth ? " nhuận" : ""}`,
          badge: "Mùng 1",
        });
      } else if (lunar.isFullMoon) {
        remotePublicEvents.push({
          id: `custom:vong:${selectedYear}:${m}:${d}`,
          title: `Ngày Vọng (Rằm tháng ${lunar.lunarMonth} Âm lịch) - Trăng tròn viên mãn`,
          day: d,
          month: m,
          year: selectedYear,
          type: "custom",
          typeLabel: "Phong tục nếp nhà",
          region: "Toàn quốc",
          shortDesc: `Ngày rằm trăng sáng tỏ: chuẩn bị chén nước trong, đĩa hoa quả thơm, hướng niệm tri ân cội nguồn tổ tiên và giữ sự hòa thuận trong gia đình.`,
          lunarDate: `Âm lịch: 15/${lunar.lunarMonth}${lunar.isLeapMonth ? " nhuận" : ""}`,
          badge: "Ngày Rằm",
        });
      }
    }

    // 2. Nạp các ngày lễ truyền thống & quốc gia trước để không bị "Ngày Rằm" che mất tên lễ lớn (Trung Thu, Vu Lan...)
    const apiPublicEvents: CalendarEventItem[] = [];
    for (const item of remoteEvents) {
      if (item.verified !== true) continue;
      const eventDay = Number(item.day);
      const eventMonth = Number(item.month);
      if (!Number.isInteger(eventDay) || !Number.isInteger(eventMonth)) continue;
      const calendar = item.calendar === "SOLAR" ? "SOLAR" : "LUNAR";
      for (let offset = 0; offset < daysInYear; offset += 1) {
        const date = new Date(selectedYear, 0, 1 + offset);
        const lunar = getReliableLunarDate(
          date.getDate(),
          date.getMonth() + 1,
          selectedYear,
        );
        const matches =
          calendar === "SOLAR"
            ? date.getDate() === eventDay && date.getMonth() + 1 === eventMonth
            : !lunar.isLeapMonth &&
              lunar.lunarDay === eventDay &&
              lunar.lunarMonth === eventMonth;
        if (!matches) continue;
        const region = String(item.region || "Toàn quốc");
        const title = String(item.title || "Sự kiện văn hóa");
        const typeLabelLower = String(item.typeLabel || "").toLowerCase();
        const isCustom =
          typeLabelLower.includes("phong tục") ||
          typeLabelLower.includes("nếp nhà");
        apiPublicEvents.push({
          id: `api:${item.id}:${selectedYear}:${date.getMonth() + 1}:${date.getDate()}`,
          title,
          day: date.getDate(),
          month: date.getMonth() + 1,
          year: selectedYear,
          type: isCustom ? "custom" : "festival",
          typeLabel: String(item.typeLabel || "Sự kiện văn hóa"),
          region,
          shortDesc: String(item.shortDesc || ""),
          lunarDate:
            calendar === "SOLAR"
              ? `Dương lịch: ${eventDay}/${eventMonth} (Âm lịch: ${lunar.lunarDay}/${lunar.lunarMonth})`
              : `Âm lịch: ${lunar.lunarDay}/${lunar.lunarMonth}${lunar.isLeapMonth ? " nhuận" : ""}`,
          verifiedSource:
            item.verified === true ? String(item.source || "") : undefined,
          badge: title.length > 8 ? title.slice(0, 7) + "…" : title,
        });
      }
    }

    return [...apiPublicEvents, ...remotePublicEvents, ...personalNotes];
  }, [remoteEvents, personalNotes, selectedYear]);

  const eventsInSelectedMonth = useMemo(
    () =>
      allEvents.filter(
        (event) =>
          event.year === selectedYear && event.month === selectedMonth,
      ),
    [allEvents, selectedYear, selectedMonth],
  );

  const customCount = useMemo(
    () =>
      eventsInSelectedMonth.filter((event) => event.type === "custom").length,
    [eventsInSelectedMonth],
  );

  const festivalCount = useMemo(
    () =>
      eventsInSelectedMonth.filter((event) => event.type === "festival").length,
    [eventsInSelectedMonth],
  );

  const personalCount = personalNotes.length;

  const annualFestivals = useMemo(
    () =>
      [
        ...new Map(
          allEvents
            .filter((e) => e.type === "festival" && !e.id.startsWith("custom:"))
            .map((e) => [e.title, e]),
        ).values(),
      ].slice(0, 8),
    [allEvents],
  );

  const yearOptions = useMemo(() => {
    const start = selectedYear - 2;
    return Array.from({ length: 6 }, (_, index) => start + index);
  }, [selectedYear]);

  const applyMonthYear = (nextMonth: number, nextYear: number) => {
    setSelectedMonth(nextMonth);
    setSelectedYear(nextYear);
    setSelectedDay((prev) => {
      const maxDays = new Date(nextYear, nextMonth, 0).getDate();
      return Math.min(prev, maxDays);
    });
  };

  const handlePrevMonth = () => {
    const prevM = selectedMonth === 1 ? 12 : selectedMonth - 1;
    const prevY = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
    applyMonthYear(prevM, prevY);
  };

  const handleNextMonth = () => {
    const nextM = selectedMonth === 12 ? 1 : selectedMonth + 1;
    const nextY = selectedMonth === 12 ? selectedYear + 1 : selectedYear;
    applyMonthYear(nextM, nextY);
  };

  // Nút trở về ngày hôm nay theo Date thực tế
  const handleResetToday = () => {
    const now = new Date();
    setSelectedYear(now.getFullYear());
    setSelectedMonth(now.getMonth() + 1);
    setSelectedDay(now.getDate());
  };

  const handleAddPersonalNote = (event: React.FormEvent) => {
    event.preventDefault();
    setNoteSaveError("");

    const cleanTitle = newNoteTitle.trim();

    if (!cleanTitle) {
      setNoteSaveError("Bạn hãy nhập tên ngày hoặc việc muốn ghi nhớ.");
      return;
    }

    const lunarInfo = getReliableLunarDate(
      selectedDay,
      selectedMonth,
      selectedYear,
    );

    const lunarDate = lunarInfo
      ? `Ngày ${lunarInfo.lunarDay}/${lunarInfo.lunarMonth} Âm lịch (${lunarInfo.canChiYear})`
      : "Dấu mốc tự lưu";

    const newNote: CalendarEventItem = {
      id: crypto.randomUUID(),
      day: selectedDay,
      month: selectedMonth,
      year: selectedYear,
      type: "personal",
      typeLabel: "Ghi chú của tôi",
      region: "Cá nhân",
      title: cleanTitle,
      shortDesc:
        newNoteDesc.trim() || "Dấu mốc nếp nhà bạn ghi nhớ cho riêng mình.",
      lunarDate,
    };

    void change(newNote);
  };

  // Các sự kiện hiển thị cho ngày được chọn (hoặc toàn bộ danh sách khi chọn tab "Ngày tôi lưu")
  const selectedDayEvents = useMemo(() => {
    return (
      activeFilter === "personal"
        ? personalNotes
        : allEvents.filter(
            (e) =>
              e.day === selectedDay &&
              e.month === selectedMonth &&
              e.year === selectedYear,
          )
    ).filter((e) => (activeFilter === "all" ? true : e.type === activeFilter));
  }, [
    activeFilter,
    personalNotes,
    allEvents,
    selectedDay,
    selectedMonth,
    selectedYear,
  ]);

  // Sinh lưới ngày ĐỘNG theo tháng và năm đang chọn (Thứ Hai -> Chủ Nhật)
  const calendarGridDays = useMemo(() => {
    const daysInCurrentMonth = new Date(selectedYear, selectedMonth, 0).getDate();
    const prevMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;
    const prevYear = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
    const daysInPrevMonth = new Date(prevYear, prevMonth, 0).getDate();

    const firstDayOfWeek = new Date(selectedYear, selectedMonth - 1, 1).getDay();
    const startOffset = (firstDayOfWeek + 6) % 7;

    const grid = [];

    // Các ngày thuộc tháng trước (mờ)
    for (let i = startOffset - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const lunar = getReliableLunarDate(day, prevMonth, prevYear);
      grid.push({
        day,
        month: prevMonth,
        year: prevYear,
        isCurrentMonth: false,
        lunarText: lunar ? `${lunar.lunarDay}/${lunar.lunarMonth}` : undefined,
        hasDot: false,
        hasPersonalNote: false,
        matchesFilter: true,
        badge: undefined as string | undefined,
        isSpecial: false,
        subText: undefined as string | undefined,
        type: undefined as CalendarEventType | undefined,
      });
    }

    // Các ngày thuộc tháng hiện tại
    for (let day = 1; day <= daysInCurrentMonth; day++) {
      const lunar = getReliableLunarDate(day, selectedMonth, selectedYear);
      const dayEvents = allEvents.filter(
        (e) =>
          e.day === day && e.month === selectedMonth && e.year === selectedYear,
      );
      const hasPersonal = personalNotes.some(
        (n) =>
          n.day === day && n.month === selectedMonth && n.year === selectedYear,
      );
      const mainEvent = dayEvents[0];

      let badge: string | undefined = mainEvent?.badge || mainEvent?.title;
      let type: CalendarEventType | undefined = mainEvent?.type;
      let isSpecial = false;
      const subText = getSolarTermTransitionLabel(
        day,
        selectedMonth,
        selectedYear,
      );

      if (!badge && lunar) {
        if (lunar.specialBadge) {
          badge = lunar.specialBadge;
          isSpecial = true;
          type = "festival";
        } else if (lunar.isFullMoon) {
          badge = `Rằm tháng ${lunar.lunarMonth}`;
          isSpecial = true;
          type = "custom";
        } else if (lunar.isFirstDay) {
          badge = `Mùng 1/${lunar.lunarMonth} AL`;
          type = "custom";
        }
      }

      grid.push({
        day,
        month: selectedMonth,
        year: selectedYear,
        isCurrentMonth: true,
        lunarText: lunar ? `${lunar.lunarDay}/${lunar.lunarMonth}` : undefined,
        subText,
        badge,
        isSpecial,
        hasDot: dayEvents.length > 0,
        hasPersonalNote: hasPersonal,
        matchesFilter: matchesCalendarFilter(
          dayEvents,
          hasPersonal,
          activeFilter,
        ),
        type,
      });
    }

    // Các ngày thuộc tháng sau để hoàn thiện bảng (35 hoặc 42 ô)
    const nextMonth = selectedMonth === 12 ? 1 : selectedMonth + 1;
    const nextYear = selectedMonth === 12 ? selectedYear + 1 : selectedYear;
    const totalCells = Math.ceil(grid.length / 7) * 7;
    const remaining = totalCells - grid.length;
    for (let day = 1; day <= remaining; day++) {
      const lunar = getReliableLunarDate(day, nextMonth, nextYear);
      grid.push({
        day,
        month: nextMonth,
        year: nextYear,
        isCurrentMonth: false,
        lunarText: lunar ? `${lunar.lunarDay}/${lunar.lunarMonth}` : undefined,
        hasDot: false,
        hasPersonalNote: false,
        matchesFilter: true,
        badge: undefined,
        isSpecial: false,
        subText: undefined,
        type: undefined,
      });
    }

    return grid;
  }, [selectedYear, selectedMonth, allEvents, personalNotes, activeFilter]);

  // Thông tin âm lịch của ngày đang được chọn trong chi tiết
  const currentSelectedLunar = useMemo(() => {
    return getReliableLunarDate(selectedDay, selectedMonth, selectedYear);
  }, [selectedDay, selectedMonth, selectedYear]);

  const currentCalendarFacts = useMemo(() => {
    const date = new Date(selectedYear, selectedMonth - 1, selectedDay);
    const canChiDay = getCanChiDay(date);
    return {
      canChiDay: canChiDay.name,
      canChiMonth: getCanChiMonth(
        currentSelectedLunar.lunarMonth,
        currentSelectedLunar.lunarYear,
      ),
      auspiciousHours: getAuspiciousHoursForDay(canChiDay.chi),
    };
  }, [selectedDay, selectedMonth, selectedYear, currentSelectedLunar]);

  // Âm lịch tiêu đề tháng
  const monthHeaderLunar = useMemo(() => {
    return getReliableLunarDate(15, selectedMonth, selectedYear);
  }, [selectedMonth, selectedYear]);

  const handleBreadcrumbExplore = onGoToCulture ?? onGoToHome ?? onGoToToday;

  return (
    <div className="screen-shell">
      <main className="page-container max-w-7xl">
        {noteDeleteError && (
          <p
            role="alert"
            className="mb-5 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm leading-relaxed text-danger"
          >
            {noteDeleteError}
          </p>
        )}

        {/* Top Breadcrumb & Status Ribbon */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 text-xs text-muted">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBreadcrumbExplore}
              className="hover:text-accent cursor-pointer transition-colors"
            >
              Khám phá
            </button>
            <span>/</span>
            <span className="text-accent font-semibold">Lịch văn hóa</span>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 uppercase font-semibold text-xs text-muted">
              <span className="text-accent">✤</span>
              <span>LỊCH ÂM DƯƠNG · DẤU MỐC CÁ NHÂN</span>
            </div>
            {onGoToGoodDays && (
              <button
                type="button"
                onClick={onGoToGoodDays}
                className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent-soft px-3 py-1 text-xs font-semibold text-accent hover:border-accent transition-colors cursor-pointer !min-h-0 h-8"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Kế hoạch ngày dự định</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Header Title Section */}
        <div className="mb-5">
          <div className="text-xs uppercase font-bold tracking-wider text-accent mb-1 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-action" />
            <span>DÒNG THỜI GIAN VĂN HÓA</span>
          </div>
          <h1 className="page-title mb-1.5">Lịch văn hóa & Nếp nhà</h1>
          <p className="text-sm sm:text-base text-ink/85 max-w-3xl leading-relaxed">
            Tra cứu ngày âm/dương, xem sự kiện văn hóa đã được biên tập và lưu
            những ngày bạn muốn nhớ.
          </p>
        </div>

        {calendarError && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-danger/30 bg-surface p-4"
          >
            <p className="text-sm text-danger leading-relaxed">
              {calendarError} Sự kiện văn hóa sẽ xuất hiện khi kết nối máy chủ
              được khôi phục.
            </p>
          </div>
        )}

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column (8 cols): Calendar Grid & Cultural Insights */}
          <div className="lg:col-span-8 min-w-0 space-y-6">
            <div className="bg-surface border border-line rounded-panel p-3 sm:p-5 shadow-xs">
              {/* Row 1: Month/Year Navigation & Quick Selectors */}
              <div className="flex flex-col gap-3.5 mb-5 pb-4 border-b border-line">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      className="cal-nav-btn"
                      aria-label="Tháng trước"
                      title="Tháng trước"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <div className="min-w-[168px] text-center">
                      <h2 className="section-title text-lg sm:text-xl leading-tight">
                        Tháng {selectedMonth}, {selectedYear}
                      </h2>
                      <p className="text-xs sm:text-sm text-muted font-medium">
                        {monthHeaderLunar
                          ? `Tháng ${monthHeaderLunar.lunarMonth} Âm lịch • Năm ${monthHeaderLunar.canChiYear}`
                          : "Lịch Âm Dương thuần Việt"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleNextMonth}
                      className="cal-nav-btn"
                      aria-label="Tháng sau"
                      title="Tháng sau"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Chọn tháng"
                      value={selectedMonth}
                      onChange={(e) =>
                        applyMonthYear(Number(e.target.value), selectedYear)
                      }
                      className="cal-select"
                    >
                      {Array.from({ length: 12 }, (_, idx) => idx + 1).map(
                        (monthNum) => (
                          <option key={monthNum} value={monthNum}>
                            Tháng {monthNum}
                          </option>
                        ),
                      )}
                    </select>

                    <select
                      aria-label="Chọn năm"
                      value={selectedYear}
                      onChange={(e) =>
                        applyMonthYear(selectedMonth, Number(e.target.value))
                      }
                      className="cal-select tabular-nums"
                    >
                      {yearOptions.map((yearNum) => (
                        <option key={yearNum} value={yearNum}>
                          Năm {yearNum}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={handleResetToday}
                      className="cal-today-btn"
                      title="Về ngày hiện tại theo thời gian thực"
                    >
                      <CalendarIcon className="w-3.5 h-3.5" />
                      <span>
                        Hôm nay ({todayRealDay}/{todayRealMonth})
                      </span>
                    </button>
                  </div>
                </div>

                {/* Row 2: Filter Chips + Compact Dot Legend */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
                  <div
                    className="flex items-center gap-1.5 flex-wrap"
                    role="group"
                    aria-label="Lọc loại ngày trên lịch"
                  >
                    {(
                      [
                        { key: "all", label: "Tất cả" },
                        { key: "custom", label: `Phong tục (${customCount})` },
                        { key: "festival", label: `Lễ hội (${festivalCount})` },
                        {
                          key: "personal",
                          label: `Ngày tôi lưu (${personalCount})`,
                        },
                      ] as const
                    ).map((chip) => {
                      const active = activeFilter === chip.key;
                      return (
                        <button
                          key={chip.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setActiveFilter(chip.key)}
                          className={`cal-chip ${active ? "cal-chip--active" : ""}`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="cal-legend" aria-label="Chú giải ký hiệu lịch">
                    <span className="cal-legend-item">
                      <span className="w-2 h-2 rounded-full bg-action" />
                      <span>Sự kiện / Phong tục</span>
                    </span>
                    <span className="cal-legend-item">
                      <span className="w-2 h-2 rounded-full bg-gold" />
                      <span>Ghi chú của tôi</span>
                    </span>
                    <span className="cal-legend-item">
                      <span className="w-2.5 h-2.5 rounded-sm border border-accent bg-accent-soft" />
                      <span>Hôm nay</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Calendar Days of Week Header (Bắt đầu từ Thứ Hai) */}
              <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center text-xs font-bold text-muted mb-2.5">
                {WEEKDAY_LABELS.map((day) => (
                  <div key={day.short}>
                    <span className="hidden sm:inline">{day.full}</span>
                    <span className="sm:hidden">{day.short}</span>
                  </div>
                ))}
              </div>

              {/* Calendar Days Grid */}
              <div className="grid grid-cols-7 gap-1 sm:gap-2">
                {calendarGridDays.map((cell, index) => {
                  const isSelected =
                    cell.isCurrentMonth &&
                    cell.day === selectedDay &&
                    cell.month === selectedMonth &&
                    cell.year === selectedYear;

                  const isRealToday =
                    cell.isCurrentMonth &&
                    cell.day === todayRealDay &&
                    cell.month === todayRealMonth &&
                    cell.year === todayRealYear;

                  const isDimmed =
                    cell.isCurrentMonth &&
                    activeFilter !== "all" &&
                    !cell.matchesFilter;

                  const labelParts = [`Ngày ${cell.day} tháng ${cell.month}`];
                  if (isRealToday) labelParts.push("hôm nay");
                  if (cell.subText) labelParts.push(`giao tiết ${cell.subText}`);
                  if (cell.hasPersonalNote) labelParts.push("có ghi chú cá nhân");
                  if (cell.hasDot || cell.isSpecial) labelParts.push("có sự kiện");

                  return (
                    <button
                      key={`${cell.year}-${cell.month}-${cell.day}-${index}`}
                      type="button"
                      disabled={!cell.isCurrentMonth}
                      aria-pressed={isSelected}
                      aria-label={labelParts.join(", ")}
                      onClick={() => {
                        if (cell.isCurrentMonth) {
                          setSelectedDay(cell.day);
                        }
                      }}
                      className={[
                        "cal-cell",
                        isSelected ? "cal-cell--selected" : "",
                        isRealToday ? "cal-cell--today" : "",
                        isDimmed ? "cal-cell--dimmed" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {/* Top Row: Solar Day Number + Notification Dots */}
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <span
                            className={`text-xs sm:text-sm font-bold font-sans tabular-nums ${
                              isSelected ? "text-on-action" : ""
                            }`}
                          >
                            {cell.day}
                          </span>
                          {isRealToday && (
                            <span
                              className={`hidden sm:inline text-[11px] px-1 rounded-sm uppercase font-bold tracking-tight ${
                                isSelected
                                  ? "bg-white/20 text-on-action"
                                  : "bg-accent-soft text-accent"
                              }`}
                              title="Hôm nay theo thời gian thực"
                            >
                              Nay
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {cell.hasPersonalNote && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isSelected ? "bg-on-action" : "bg-gold"
                              }`}
                              title="Có ghi chú của tôi"
                            />
                          )}
                          {cell.hasDot && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isSelected ? "bg-on-action" : "bg-action"
                              }`}
                              title="Có sự kiện hoặc phong tục"
                            />
                          )}
                        </div>
                      </div>

                      {/* Middle: Lunar Day + transition solar term only */}
                      {cell.lunarText && (
                        <div className="text-[11px] sm:text-xs leading-tight font-medium">
                          <span
                            className={
                              isSelected ? "text-on-action/90" : "text-ink/75"
                            }
                          >
                            AL: {cell.lunarText}
                          </span>
                          {cell.subText && (
                            <span
                              className="cal-solar-term-pill block"
                              title={`Ngày giao tiết ${cell.subText}`}
                            >
                              {cell.subText}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Bottom: Event Badge if reliable */}
                      {cell.badge && (
                        <span
                          className={`text-[11px] sm:text-xs px-1 py-0.5 rounded-md font-semibold block text-center truncate ${
                            isSelected
                              ? "bg-white/20 text-on-action"
                              : cell.isSpecial
                                ? "bg-action text-on-action"
                                : "bg-accent-soft text-accent border border-accent/20"
                          }`}
                          title={cell.badge}
                        >
                          {cell.badge.startsWith("Mùng 1")
                            ? "Mùng 1"
                            : cell.badge.startsWith("Rằm")
                              ? "Ngày Rằm"
                              : cell.badge.length > 8
                                ? cell.badge.slice(0, 7) + "…"
                                : cell.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Seasonal Term & Folk Living Wisdom */}
            <div className="cal-wisdom-card p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 mb-4 border-b border-gold/25">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-gold-soft text-gold flex items-center justify-center shrink-0 border border-gold/30">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-gold">
                      TIẾT KHÍ & NẾP SỐNG DÂN GIAN
                    </span>
                    <h3 className="font-display font-bold text-base sm:text-lg text-ink">
                      {currentSelectedLunar.solarTerm
                        ? `Tiết ${currentSelectedLunar.solarTerm}`
                        : "Tiết khí thuận hòa"}{" "}
                      • {monthHeaderLunar?.canChiYear || "Năm Bính Ngọ"}
                    </h3>
                  </div>
                </div>

                <div className="text-xs text-muted">
                  Âm dương tương hợp, dưỡng thân an tâm
                </div>
              </div>

              <p className="text-xs sm:text-sm text-ink/80 leading-relaxed mb-4">
                Người xưa quan sát 24 tiết khí để điều hòa nhịp sống thuận theo
                bốn mùa. Giữ nhịp sinh hoạt điều độ, dành chút tĩnh lặng bên
                chén trà ấm và chăm lo sự hòa thuận nơi gia đình giúp thân tâm
                luôn an lành.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={onGoToRituals}
                  disabled={!onGoToRituals}
                  className="cal-action-card group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-gold-soft text-gold flex items-center justify-center shrink-0 border border-gold/25">
                      <Flower2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <strong className="text-xs sm:text-sm font-bold text-ink block group-hover:text-accent transition-colors">
                        Chuẩn bị Ngày Rằm thanh tịnh
                      </strong>
                      <span className="text-xs text-muted block truncate">
                        Hương mộc, hoa quả tươi và chén nước trong
                      </span>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted group-hover:text-accent transition-transform group-hover:translate-x-0.5 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onGoToRituals}
                  disabled={!onGoToRituals}
                  className="cal-action-card group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0 border border-accent/25">
                      <Heart className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <strong className="text-xs sm:text-sm font-bold text-ink block group-hover:text-accent transition-colors">
                        Nghi thức Mùng Một nếp nhà
                      </strong>
                      <span className="text-xs text-muted block truncate">
                        Khởi đầu tháng mới an hòa, thuận thảo
                      </span>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted group-hover:text-accent transition-transform group-hover:translate-x-0.5 shrink-0" />
                </button>
              </div>
            </div>

            {/* Annual Traditional Festivals List */}
            <div className="p-5 sm:p-6 rounded-card bg-surface border border-line shadow-xs">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-line">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-accent">
                    DẤU MỐC CỘI NGUỒN
                  </span>
                  <h3 className="font-display font-bold text-base sm:text-lg text-ink">
                    Các ngày lễ & Lễ hội truyền thống tiêu biểu trong năm
                  </h3>
                </div>
                <span className="text-xs text-muted hidden sm:inline">
                  Đối chiếu lịch Âm Dương thuần Việt
                </span>
              </div>

              {loadingEvents ? (
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                  aria-label="Đang tải danh sách lễ hội truyền thống"
                >
                  {Array.from({ length: 6 }, (_, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-line bg-surface-soft/50 p-3.5 animate-pulse space-y-2"
                    >
                      <div className="h-4 w-2/3 rounded bg-line/60" />
                      <div className="h-3 w-1/2 rounded bg-line/50" />
                    </div>
                  ))}
                </div>
              ) : annualFestivals.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {annualFestivals.map((event) => (
                    <button
                      key={event.title}
                      type="button"
                      onClick={() => onSelectEvent(event.id)}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-line/80 bg-surface-soft/40 hover:bg-surface p-3.5 text-left hover:border-accent/40 transition-all cursor-pointer group shadow-2xs"
                    >
                      <div className="min-w-0">
                        <strong className="block text-xs sm:text-sm text-ink font-bold group-hover:text-accent transition-colors truncate">
                          {event.title}
                        </strong>
                        <span className="text-xs text-muted block mt-0.5 truncate">
                          {event.region} · {event.lunarDate}
                        </span>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-muted group-hover:text-accent transition-transform group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-line bg-surface-soft/30 px-4 py-6 text-center text-sm text-muted">
                  {calendarError
                    ? "Hiện chưa tải được danh sách lễ hội từ máy chủ. Bạn vẫn có thể tra cứu lịch Âm Dương và quản lý ghi chú cá nhân ở trên."
                    : "Chưa có sự kiện lễ hội đã duyệt cho năm này. Bạn có thể chuyển năm hoặc xem cẩm nang nghi lễ."}
                </div>
              )}
            </div>
          </div>

          {/* Right Column (4 cols): Day Detail Panel */}
          <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
            <Card className="p-5 sm:p-6 rounded-card bg-surface border border-line shadow-xs">
              {/* Day Header Info */}
              <div className="pb-4 mb-4 border-b border-line">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-accent">
                    {activeFilter === "personal"
                      ? "DANH MỤC LƯU RIÊNG"
                      : "CHI TIẾT NGÀY ĐƯỢC CHỌN"}
                  </span>
                  <Button
                    disabled={busy}
                    onClick={() => setShowAddModal(true)}
                    size="sm"
                    className="rounded-xl text-xs gap-1.5 py-1.5 px-3 bg-action hover:bg-action-hover text-on-action shrink-0 cursor-pointer shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ghi chú</span>
                  </Button>
                </div>
                <h3 className="font-display font-bold text-2xl sm:text-[26px] leading-tight text-ink mt-2.5">
                  {activeFilter === "personal"
                    ? `Các ngày tôi đã lưu (${personalCount})`
                    : `Ngày ${selectedDay} tháng ${selectedMonth}, ${selectedYear}`}
                </h3>
                {activeFilter !== "personal" && currentSelectedLunar && (
                  <div className="mt-4 space-y-3 text-sm text-muted">
                    <p className="rounded-xl bg-surface-soft/70 border border-line/70 px-3 py-2 font-semibold text-ink">
                      Âm lịch: ngày {currentSelectedLunar.lunarDay} tháng{" "}
                      {currentSelectedLunar.lunarMonth} (
                      {currentSelectedLunar.canChiYear})
                      {currentSelectedLunar.solarTerm &&
                        ` · Tiết ${currentSelectedLunar.solarTerm}`}
                    </p>
                    <div className="space-y-1 leading-relaxed">
                      <p>
                        Can Chi ngày:{" "}
                        <strong className="text-ink">
                          {currentCalendarFacts.canChiDay}
                        </strong>
                      </p>
                      <p>
                        Can Chi tháng:{" "}
                        <strong className="text-ink">
                          {currentCalendarFacts.canChiMonth}
                        </strong>
                      </p>
                    </div>
                    <div className="rounded-xl border border-accent/20 bg-accent-soft/55 px-3 py-2.5">
                      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-accent">
                        Giờ hoàng đạo
                      </p>
                      <p className="leading-relaxed text-ink/85">
                        {currentCalendarFacts.auspiciousHours.join(", ")}
                      </p>
                    </div>
                    <p className="text-xs leading-relaxed text-muted">
                      Thông tin giờ là tham khảo phong tục, không dự báo hay bảo
                      đảm kết quả công việc.
                    </p>
                  </div>
                )}
              </div>

              {/* Event Cards List */}
              <div className="space-y-3.5 mb-5">
                {selectedDayEvents.length > 0 ? (
                  selectedDayEvents.map((event) => {
                    const isConfirming = confirmDeleteId === event.id;
                    return (
                      <div
                        key={event.id}
                        className="p-4 rounded-panel bg-surface border border-line transition-all shadow-2xs flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5 gap-2">
                            <Badge
                              variant="secondary"
                              className={`text-xs font-semibold px-2 py-0.5 uppercase ${
                                event.type === "festival"
                                  ? "bg-gold-soft text-gold border-gold/40"
                                  : event.type === "personal"
                                    ? "bg-accent-soft text-accent border-accent/30"
                                    : "bg-surface-soft text-accent border-line"
                              }`}
                            >
                              {event.typeLabel}
                            </Badge>
                            <span className="text-xs text-muted font-medium">
                              {event.region}
                            </span>
                          </div>

                          <h4 className="font-display font-bold text-sm sm:text-base text-ink mb-1.5">
                            {event.title}
                          </h4>

                          <p className="text-sm text-ink/90 leading-relaxed mb-3">
                            {event.shortDesc}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-line space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-muted">
                              {event.type === "personal"
                                ? `${event.day}/${event.month}/${event.year}${event.lunarDate ? ` · ${event.lunarDate}` : ""}`
                                : event.lunarDate}
                            </span>

                            <div className="flex items-center gap-2 shrink-0">
                              {event.type === "personal" && !isConfirming && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setNoteDeleteError("");
                                    setConfirmDeleteId(event.id);
                                  }}
                                  className="text-xs text-muted hover:text-danger p-1.5 rounded-lg hover:bg-danger-soft/60 transition-colors cursor-pointer !min-h-0"
                                  aria-label={`Xóa ghi chú ${event.title}`}
                                  title="Xóa ghi chú"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {event.type !== "personal" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (
                                      event.id.startsWith("custom:soc") ||
                                      event.id.startsWith("custom:vong")
                                    ) {
                                      if (onGoToRituals) onGoToRituals();
                                    } else {
                                      onSelectEvent(event.id);
                                    }
                                  }}
                                  className="text-xs font-bold text-accent hover:underline flex items-center gap-1 cursor-pointer !min-h-0"
                                >
                                  <span>
                                    {event.id.startsWith("custom:")
                                      ? "Xem cẩm nang"
                                      : "Xem chi tiết"}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {event.type === "personal" && isConfirming && (
                            <div
                              role="alertdialog"
                              aria-label="Xác nhận xóa ghi chú"
                              className="rounded-xl border border-danger/30 bg-danger-soft p-3 text-xs space-y-2"
                            >
                              <p className="font-medium text-danger leading-relaxed">
                                {currentUserEmail && event.synced
                                  ? "Xóa ghi chú này khỏi tài khoản và thiết bị?"
                                  : "Xóa ghi chú này khỏi thiết bị?"}
                              </p>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink hover:bg-surface-soft cursor-pointer !min-h-0"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void change(event, true)}
                                  className="rounded-lg bg-danger-action hover:bg-danger-action-hover px-2.5 py-1 text-xs font-semibold text-on-action cursor-pointer !min-h-0"
                                >
                                  {busy ? "Đang xóa…" : "Xác nhận xóa"}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="p-6 rounded-panel bg-surface border border-dashed border-line text-center text-xs text-muted">
                    {activeFilter === "personal" ? (
                      <>
                        <p className="font-semibold text-ink mb-1">
                          Bạn chưa lưu ngày văn hóa hay ghi chú cá nhân nào
                        </p>
                        <p className="text-sm text-muted mb-3 leading-relaxed">
                          Chọn một ngày trên lịch và bấm &ldquo;+ Ghi chú&rdquo;
                          để lưu lại dấu mốc nếp nhà của bạn.
                        </p>
                        <Button
                          disabled={busy}
                          onClick={() => setShowAddModal(true)}
                          size="sm"
                          variant="outline"
                          className="text-xs border-line text-accent"
                        >
                          + Thêm ghi chú ngay
                        </Button>
                      </>
                    ) : (
                      <>
                        <p className="font-semibold text-ink mb-1">
                          Chưa có sự kiện lễ hội lớn cho ngày này
                        </p>
                        <p className="text-sm text-muted mb-4 leading-relaxed">
                          Ngày thường nhật bình an. Bạn có thể lưu dấu mốc cá
                          nhân hoặc việc cần làm cho ngày này.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <Button
                            disabled={busy}
                            onClick={() => setShowAddModal(true)}
                            size="sm"
                            className="rounded-xl text-xs bg-action hover:bg-action-hover text-on-action"
                          >
                            + Thêm ghi chú ngày này
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Ritual Guide Link Widget */}
              {onGoToRituals && (
                <button
                  type="button"
                  onClick={onGoToRituals}
                  className="w-full text-left p-4 rounded-panel bg-surface-soft border border-line cursor-pointer hover:border-accent/50 transition-all mb-4 group shadow-2xs"
                >
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent mb-1">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Gợi ý nếp nhà • Cẩm nang nghi lễ</span>
                  </div>
                  <p className="text-sm text-ink leading-relaxed">
                    Bạn cần chuẩn bị cho ngày lễ sắp tới? Khám phá hướng dẫn
                    tinh gọn, mộc mạc tại{" "}
                    <strong className="text-accent group-hover:underline">
                      Cẩm nang nghi lễ →
                    </strong>
                  </p>
                </button>
              )}

              {/* Transparency Notice Box */}
              <div className="p-3.5 rounded-panel bg-surface border border-line text-xs text-muted leading-relaxed flex items-start gap-2.5">
                <Info className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold text-ink">
                    Minh bạch tư liệu:
                  </strong>{" "}
                  Ngày âm lịch có thể khác theo cách tính và phong tục từng địa
                  phương.
                </div>
              </div>
            </Card>
          </div>
        </div>

        {/* Modal: Thêm ngày lưu riêng */}
        {showAddModal && (
          <AppDialog
            labelledBy="calendar-note-dialog-title"
            onClose={() => {
              if (lock.current) return;
              setShowAddModal(false);
              setNoteSaveError("");
            }}
          >
            <div className="mb-5 pb-4 border-b border-line">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent border border-accent/20">
                    <CalendarIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent">
                      Nhật ký nếp nhà
                    </p>
                    <h3
                      id="calendar-note-dialog-title"
                      className="mt-1 font-display font-bold text-xl leading-tight text-ink"
                    >
                      Thêm ghi chú
                    </h3>
                    <p className="mt-1 text-sm text-muted">
                      {selectedDay}/{selectedMonth}/{selectedYear}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Đóng hộp thoại thêm ghi chú"
                  onClick={() => {
                    if (lock.current) return;
                    setShowAddModal(false);
                    setNoteSaveError("");
                  }}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-soft hover:text-ink cursor-pointer"
                >
                  <span aria-hidden="true">✕</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleAddPersonalNote} className="space-y-5">
              {noteSaveError && (
                <p
                  role="alert"
                  className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm leading-relaxed text-danger"
                >
                  {noteSaveError}
                </p>
              )}
              <div>
                <label
                  htmlFor="calendar-note-title"
                  className="mb-2 block text-sm font-bold text-ink"
                >
                  Tiêu đề dấu mốc
                  <span className="ml-1 text-danger">*</span>
                  <span className="mt-0.5 block text-xs font-normal text-muted">
                    Một tên ngắn để bạn dễ nhớ ngày này
                  </span>
                </label>
                <input
                  id="calendar-note-title"
                  type="text"
                  autoFocus
                  required
                  disabled={busy}
                  value={newNoteTitle}
                  onChange={(e) => setNewNoteTitle(e.target.value)}
                  placeholder="Ví dụ: Giỗ cụ cố, Lễ mừng thọ, Họp mặt gia đình..."
                  className="w-full min-h-12 px-4 py-3 rounded-2xl border border-line/80 text-base text-ink placeholder:text-subtle bg-surface shadow-xs transition-shadow focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/10"
                />
              </div>

              <div>
                <label
                  htmlFor="calendar-note-description"
                  className="mb-2 block text-sm font-bold text-ink"
                >
                  Ghi chú chi tiết
                  <span className="ml-1 text-xs font-normal text-muted">
                    (không bắt buộc)
                  </span>
                  <span className="mt-0.5 block text-xs font-normal text-muted">
                    Thêm lời dặn, việc cần chuẩn bị hoặc người thân liên quan
                  </span>
                </label>
                <textarea
                  id="calendar-note-description"
                  rows={3}
                  disabled={busy}
                  value={newNoteDesc}
                  onChange={(e) => setNewNoteDesc(e.target.value)}
                  placeholder="Chuẩn bị lễ vật mộc mạc, dặn dò các thành viên trong gia đình..."
                  className="w-full px-4 py-3 rounded-2xl border border-line/80 text-base text-ink placeholder:text-subtle bg-surface shadow-xs transition-shadow focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/10 resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-accent/20 bg-accent-soft/55 px-3.5 py-3 text-xs leading-relaxed text-muted">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <span>
                    {currentUserEmail
                      ? "Lưu vào tài khoản"
                      : "Chỉ lưu trên thiết bị"}{" "}
                    · {selectedDay}/{selectedMonth}/{selectedYear}
                  </span>
                </div>
                {!currentUserEmail && onGoToLogin && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (lock.current) return;
                      setShowAddModal(false);
                      setNoteSaveError("");
                      onGoToLogin();
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-accent hover:underline cursor-pointer !min-h-0"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Đăng nhập để đồng bộ</span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-line/70 pt-5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (lock.current) return;
                    setShowAddModal(false);
                    setNoteSaveError("");
                  }}
                  className="min-h-11 rounded-xl border-line px-4 text-sm font-semibold"
                >
                  Hủy bỏ
                </Button>
                <Button
                  disabled={busy}
                  type="submit"
                  size="sm"
                  className="min-h-11 rounded-xl bg-action px-5 text-sm font-bold text-on-action shadow-sm hover:bg-action-hover"
                >
                  {busy ? "Đang lưu…" : "Lưu vào lịch"}
                </Button>
              </div>
            </form>
          </AppDialog>
        )}
      </main>
    </div>
  );
};
