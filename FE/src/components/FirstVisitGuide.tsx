import React, { useState } from "react";
import { ArrowRight, CalendarDays, Compass, Flower2, X } from "lucide-react";

export const FIRST_VISIT_STORAGE_KEY = "tltl-first-visit-dismissed-v1";

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function shouldShowFirstVisitGuide(storage?: StorageLike | null): boolean {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return false;
  try {
    return target.getItem(FIRST_VISIT_STORAGE_KEY) !== "1";
  } catch {
    return false;
  }
}

export function dismissFirstVisitGuide(storage?: StorageLike | null): boolean {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return false;
  try {
    target.setItem(FIRST_VISIT_STORAGE_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

interface FirstVisitGuideProps {
  hidden?: boolean;
  onSelectMood: () => void;
  onOpenCalendar: () => void;
  onGoToXinXam: () => void;
}

export const FirstVisitGuide: React.FC<FirstVisitGuideProps> = ({
  hidden = false,
  onSelectMood,
  onOpenCalendar,
  onGoToXinXam,
}) => {
  const [visible, setVisible] = useState<boolean>(() => shouldShowFirstVisitGuide());

  if (hidden || !visible) return null;

  const handleDismiss = () => {
    dismissFirstVisitGuide();
    setVisible(false);
  };

  return (
    <section
      aria-labelledby="first-visit-guide-title"
      className="tltl-onboarding-strip mb-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2
            id="first-visit-guide-title"
            className="font-display text-base sm:text-lg font-semibold text-ink"
          >
            Lần đầu ghé Tin Lắm Tâm Linh? Bắt đầu thật nhẹ nhàng
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-muted">
            Bạn có thể trải nghiệm ngay mà chưa cần tạo tài khoản.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Đóng hướng dẫn lần đầu"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-accent/40 hover:bg-surface hover:text-ink cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-2.5 md:grid-cols-3">
        <button
          type="button"
          onClick={onSelectMood}
          className="tltl-onboarding-step text-left"
        >
          <span className="tltl-onboarding-icon" aria-hidden="true">
            <Flower2 className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">1. Lắng nghe cảm xúc</span>
            <span className="block text-xs text-muted mt-0.5">Chọn tâm trạng để nhận lời gợi mở hôm nay</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        </button>

        <a
          href="/sanh"
          className="tltl-onboarding-step"
        >
          <span className="tltl-onboarding-icon" aria-hidden="true">
            <Compass className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">2. Dạo Sảnh Chùa 3D</span>
            <span className="block text-xs text-muted mt-0.5">Thỉnh chuông, thắp hương giữa rừng trúc</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        </a>

        <div className="tltl-onboarding-step">
          <span className="tltl-onboarding-icon" aria-hidden="true">
            <CalendarDays className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">3. Tra cứu & gieo quẻ</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-accent">
              <button
                type="button"
                onClick={onOpenCalendar}
                className="hover:underline cursor-pointer"
              >
                Lịch âm dương
              </button>
              <button
                type="button"
                onClick={onGoToXinXam}
                className="hover:underline cursor-pointer"
              >
                Xin xăm
              </button>
            </span>
          </span>
        </div>
      </div>
    </section>
  );
};
