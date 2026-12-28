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
  onSelectMood: () => void;
  onOpenCalendar: () => void;
  onGoToXinXam: () => void;
}

export const FirstVisitGuide: React.FC<FirstVisitGuideProps> = ({
  onSelectMood,
  onOpenCalendar,
  onGoToXinXam,
}) => {
  const [visible, setVisible] = useState<boolean>(() => shouldShowFirstVisitGuide());

  if (!visible) return null;

  const handleDismiss = () => {
    dismissFirstVisitGuide();
    setVisible(false);
  };

  return (
    <section
      aria-labelledby="first-visit-guide-title"
      className="mb-8 rounded-2xl border border-line bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Bắt đầu nhẹ nhàng
          </p>
          <h2
            id="first-visit-guide-title"
            className="mt-1 font-display text-lg font-semibold text-ink sm:text-xl"
          >
            3 gợi ý cho lần ghé đầu tiên
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDismiss}
            className="hidden sm:inline-flex min-h-9 items-center rounded-full border border-line px-3 py-1 text-xs font-medium text-muted hover:bg-surface-soft hover:text-ink"
          >
            Ẩn hướng dẫn
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Đóng hướng dẫn lần đầu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line text-muted hover:bg-surface-soft hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-xl border border-line bg-surface-soft/50 p-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Flower2 className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>1. Lắng tâm hôm nay</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Chọn cảm xúc hiện tại để nhận lời gợi mở an yên và một việc nhỏ dễ thực hành.
            </p>
          </div>
          <button
            type="button"
            onClick={onSelectMood}
            className="mt-3 inline-flex min-h-9 items-center gap-1 self-start text-xs font-semibold text-accent hover:underline"
          >
            <span>Chọn cảm xúc</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-line bg-surface-soft/50 p-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Compass className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>2. Bước vào Sảnh Chùa 3D</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Dạo sân chùa giữa rừng trúc, dâng hương, thỉnh chuông, gõ mõ và ngồi thiền an tĩnh.
            </p>
          </div>
          <a
            href="/sanh"
            className="mt-3 inline-flex min-h-9 items-center gap-1 self-start text-xs font-semibold text-accent hover:underline"
          >
            <span>Mở Sảnh 3D</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-line bg-surface-soft/50 p-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <CalendarDays className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>3. Khám phá nếp nhà</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Tra cứu lịch âm Việt Nam (UTC+7), lễ hội truyền thống hoặc gieo quẻ xin xăm.
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onOpenCalendar}
              className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              <span>Xem lịch âm</span>
            </button>
            <button
              type="button"
              onClick={onGoToXinXam}
              className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              <span>Xin xăm</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
