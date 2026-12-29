import { useEffect, useState } from "react";
import "../styles/HoroscopeScreen.css";
import {
  ArrowRight,
  Briefcase,
  Check,
  Crown,
  Heart,
  Info,
  Leaf,
  LogIn,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { YearlyReading } from "../components/YearlyReading";
import { apiRequest } from "../lib/api";
import {
  YEARLY_PILLARS,
  formatHoroscopeDate,
  formatHoroscopeVnd,
  type MembershipPlanSummary,
  type YearlyPillarId,
  type YearlyUsageSnapshot,
} from "../data/horoscopeScreenData";

interface HoroscopeScreenProps {
  onBackToExperience: () => void;
  onGoToCulture?: () => void;
  onGoToHome?: () => void;
  currentUserEmail?: string;
  onGoToLogin: () => void;
  onGoToMembership: () => void;
}

interface MembershipStatus {
  subscription: {
    id: string;
    expires_at: string;
  } | null;
  price?: number;
  plans?: MembershipPlanSummary[];
  aiLimits?: {
    successfulReadingsPer24Hours: number;
    providerAttemptsPer24Hours: number;
  };
  checkoutAvailable?: boolean;
  aiUsage: YearlyUsageSnapshot;
}

const PILLAR_ICONS: Record<YearlyPillarId, typeof Briefcase> = {
  work: Briefcase,
  relationships: Users,
  selfcare: Leaf,
  kindness: Heart,
};

const PillarGrid = () => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
    {YEARLY_PILLARS.map((pillar) => {
      const Icon = PILLAR_ICONS[pillar.id];
      return (
        <div key={pillar.id} className="horoscope-pillar-card">
          <span className="horoscope-pillar-icon" aria-hidden="true">
            <Icon className="w-4 h-4" />
          </span>
          <h3 className="font-display text-base font-semibold text-ink leading-snug">
            {pillar.title}
          </h3>
          <p className="text-xs sm:text-sm text-muted leading-relaxed">
            {pillar.description}
          </p>
        </div>
      );
    })}
  </div>
);

const PrivacySummary = () => (
  <div className="rounded-2xl border border-line bg-surface-soft/45 p-4 flex items-start gap-3 text-xs text-muted leading-relaxed">
    <ShieldCheck
      className="w-4 h-4 text-accent shrink-0 mt-0.5"
      aria-hidden="true"
    />
    <div className="space-y-1">
      <p className="font-semibold text-ink">
        Minh bạch dữ liệu & tinh thần văn hóa
      </p>
      <p>
        Chỉ khi bạn chủ động đồng ý và tạo bài mới, ngày sinh và năm lựa chọn
        mới được gửi tới dịch vụ AI. Check-in cảm xúc, nhật ký và ghi chú riêng
        không bao giờ được đính kèm; bạn có thể xóa toàn bộ lịch sử trong Cài
        đặt bất kỳ lúc nào.
      </p>
    </div>
  </div>
);

export const HoroscopeScreen = ({
  onBackToExperience,
  onGoToCulture,
  currentUserEmail,
  onGoToLogin,
  onGoToMembership,
}: HoroscopeScreenProps) => {
  const [status, setStatus] = useState<MembershipStatus | null>(null);
  const [loading, setLoading] = useState(Boolean(currentUserEmail));
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const handleCommerceUpdate = () => setReload((value) => value + 1);
    window.addEventListener("tltl:commerce-updated", handleCommerceUpdate);
    return () => {
      window.removeEventListener("tltl:commerce-updated", handleCommerceUpdate);
    };
  }, []);

  useEffect(() => {
    let active = true;

    setStatus(null);
    setError("");
    setLoading(Boolean(currentUserEmail));

    void apiRequest<MembershipStatus>("/membership/status")
      .then((result) => {
        if (active) setStatus(result);
      })
      .catch(() => {
        // Khách vẫn xem được màn giới thiệu khi tải thông tin gói bị lỗi tạm thời.
        if (active && currentUserEmail) {
          setError("Chưa kiểm tra được quyền hội viên. Bạn hãy thử tải lại.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentUserEmail, reload]);

  const canGenerate = Boolean(currentUserEmail && status?.subscription);
  const expiryLabel = formatHoroscopeDate(status?.subscription?.expires_at);
  const successfulLimit =
    status?.aiLimits?.successfulReadingsPer24Hours ??
    status?.aiUsage?.successfulLimit ??
    3;
  const availablePlans = Array.isArray(status?.plans) ? status.plans : [];

  const renderPlanSummary = () => {
    if (availablePlans.length > 0) {
      return (
        <div className="space-y-2 rounded-2xl border border-line bg-surface/80 p-3.5">
          {availablePlans.map((plan) => {
            const priceLabel = formatHoroscopeVnd(plan.price);
            const originalLabel =
              plan.originalPrice > plan.price
                ? formatHoroscopeVnd(plan.originalPrice)
                : "";
            return (
              <div
                key={plan.term}
                className="flex items-baseline justify-between gap-2 text-xs sm:text-sm"
              >
                <span className="font-medium text-ink">{plan.name}</span>
                <span className="flex items-baseline gap-1.5 tabular-nums">
                  {originalLabel && (
                    <span className="text-[11px] text-muted line-through">
                      {originalLabel}
                    </span>
                  )}
                  <strong className="font-semibold text-accent">
                    {priceLabel || "Xem chi tiết"}
                  </strong>
                </span>
              </div>
            );
          })}
        </div>
      );
    }

    return (
      <div className="rounded-2xl border border-line bg-surface/80 p-3.5 text-xs text-muted leading-relaxed">
        Mở trang Gói hội viên để xem biểu phí mới nhất của{" "}
        <strong className="text-ink">Tâm An tháng</strong> và{" "}
        <strong className="text-ink">Tâm An năm</strong>.
      </div>
    );
  };

  return (
    <div className="screen-shell">
      <main className="page-container max-w-6xl py-5 sm:py-6 space-y-5">
        {/* Top Breadcrumb & Membership Status Pill */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted">
          <nav aria-label="Đường dẫn" className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToExperience}
              className="hover:text-accent cursor-pointer transition-colors"
            >
              Trải nghiệm
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-accent font-semibold">
              Chiêm nghiệm theo năm
            </span>
          </nav>

          <div className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink">
            {canGenerate ? (
              <>
                <Crown
                  className="w-3.5 h-3.5 text-accent shrink-0"
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  Hội viên Tâm An
                  {expiryLabel ? ` · Hết hạn ${expiryLabel}` : ""}
                </span>
              </>
            ) : currentUserEmail ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-muted" />
                <span>Tài khoản miễn phí</span>
              </>
            ) : (
              <>
                <Sparkles
                  className="w-3.5 h-3.5 text-accent shrink-0"
                  aria-hidden="true"
                />
                <span>Tính năng gói Tâm An</span>
              </>
            )}
          </div>
        </div>

        {/* Page Header */}
        <header className="space-y-1.5">
          <h1
            tabIndex={-1}
            className="horoscope-page-title font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink"
          >
            Chiêm nghiệm theo năm
          </h1>
          <p className="text-sm sm:text-base text-muted leading-relaxed max-w-3xl">
            Góc nhìn gợi mở từ AI giúp bạn tự soi chiếu và lập kế hoạch cho một
            năm mới. Không tính lá số tử vi và không dự báo vận hạn.
          </p>
        </header>

        {/* State 1: Guest */}
        {!currentUserEmail && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
            <section className="horoscope-panel lg:col-span-7 space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-ink">
                  4 khía cạnh chiêm nghiệm trong mỗi bản
                </h2>
                <p className="text-sm text-muted leading-relaxed">
                  Mỗi bản chiêm nghiệm được viết rõ ràng, thực tế và mang tính
                  đồng hành nhẹ nhàng cho năm bạn lựa chọn.
                </p>
              </div>
              <PillarGrid />
              <PrivacySummary />
            </section>

            <aside className="horoscope-cta-card lg:col-span-5 lg:sticky lg:top-24 space-y-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                  <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Gói Hội viên Tâm An</span>
                </div>
                <h2 className="font-display text-xl font-semibold text-ink">
                  Mở khóa Chiêm nghiệm theo năm
                </h2>
                <p className="text-sm text-muted leading-relaxed">
                  Tối đa{" "}
                  <strong className="text-ink tabular-nums">
                    {successfulLimit} bản thành công / 24 giờ
                  </strong>{" "}
                  khi gói đang hoạt động.
                </p>
              </div>

              {renderPlanSummary()}

              <ul className="space-y-2 text-xs text-muted leading-relaxed">
                <li className="flex items-start gap-2">
                  <Check
                    className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    Lưu lịch sử trọn vẹn theo tài khoản và xem lại mọi lúc, kể
                    cả khi gói hết hạn.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check
                    className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    Gợi mở 4 mục thực tế (học tập/công việc, quan hệ, chăm sóc
                    bản thân, việc thiện).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check
                    className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    Kèm quyền lợi AI Xin xăm / Xin keo lên đến 10 lượt mỗi ngày.
                  </span>
                </li>
              </ul>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={onGoToLogin}
                  className="tltl-btn-primary w-full min-h-12"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>Đăng nhập để bắt đầu</span>
                </button>
                <button
                  type="button"
                  onClick={onGoToMembership}
                  className="tltl-btn-secondary w-full min-h-11"
                >
                  <Crown className="w-4 h-4" aria-hidden="true" />
                  <span>Tìm hiểu gói Hội viên Tâm An</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* State 2: Signed in & Loading Membership */}
        {currentUserEmail && loading && (
          <div className="space-y-4" role="status">
            <p className="text-sm text-muted">Đang kiểm tra quyền hội viên…</p>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="horoscope-skeleton h-52 lg:col-span-7" />
              <div className="horoscope-skeleton h-52 lg:col-span-5" />
            </div>
          </div>
        )}

        {/* State 3: Signed in & Error */}
        {currentUserEmail && !loading && error && (
          <section
            role="alert"
            className="horoscope-panel flex flex-wrap items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-ink">
                Không kiểm tra được quyền hội viên
              </h2>
              <p className="text-sm text-muted">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => setReload((value) => value + 1)}
              className="tltl-btn-secondary min-h-11 px-4"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Thử tải lại</span>
            </button>
          </section>
        )}

        {/* State 4: Signed in & Ready */}
        {currentUserEmail && !loading && !error && status && (
          <div className="space-y-6">
            {!canGenerate && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
                <section className="horoscope-panel lg:col-span-7 space-y-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-semibold text-ink">
                      4 khía cạnh chiêm nghiệm trong mỗi bản
                    </h2>
                    <p className="text-sm text-muted leading-relaxed">
                      Nâng cấp gói Hội viên Tâm An để tạo bản chiêm nghiệm mới;
                      các bản cũ đã lưu vẫn có thể đọc lại ngay bên dưới.
                    </p>
                  </div>
                  <PillarGrid />
                </section>

                <aside className="horoscope-cta-card lg:col-span-5 space-y-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                      <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Chưa có gói hoạt động</span>
                    </div>
                    <h2 className="font-display text-xl font-semibold text-ink">
                      Nâng cấp để tạo bản mới
                    </h2>
                    <p className="text-sm text-muted leading-relaxed">
                      Tài khoản hiện chưa có Hội viên Tâm An đang hiệu lực. Bạn
                      vẫn xem lại được toàn bộ lịch sử đã lưu.
                    </p>
                  </div>

                  {renderPlanSummary()}

                  <button
                    type="button"
                    onClick={onGoToMembership}
                    className="tltl-btn-primary w-full min-h-12"
                  >
                    <Crown className="w-4 h-4" aria-hidden="true" />
                    <span>Khám phá gói Hội viên Tâm An</span>
                  </button>
                </aside>
              </div>
            )}

            <YearlyReading
              key={currentUserEmail}
              canGenerate={canGenerate}
              usage={status.aiUsage}
              onGoToMembership={onGoToMembership}
            />

            {canGenerate && (
              <section className="horoscope-panel space-y-4">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-semibold text-ink">
                    4 khía cạnh chiêm nghiệm trong mỗi bản
                  </h2>
                  <p className="text-sm text-muted">
                    Cấu trúc nội dung được giữ thống nhất để bạn dễ đối chiếu và
                    lập kế hoạch theo từng năm.
                  </p>
                </div>
                <PillarGrid />
              </section>
            )}
          </div>
        )}

        {/* Calm Cultural Footer Note */}
        <footer className="rounded-2xl border border-line bg-surface/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted leading-relaxed">
          <div className="flex items-start gap-3">
            <Info
              className="w-4 h-4 text-accent shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              <strong className="text-ink">Lưu ý từ Tin Lắm Tâm Linh: </strong>
              Nội dung AI chỉ nhằm gợi ý tự soi chiếu và lập kế hoạch cá nhân;
              không thay thế tư vấn y tế, tài chính, pháp lý và không khẳng định
              số mệnh.
            </span>
          </div>
          {onGoToCulture && (
            <button
              type="button"
              onClick={onGoToCulture}
              className="tltl-btn-ghost h-auto min-h-0 px-0 py-1 text-xs font-semibold text-accent shrink-0 self-start sm:self-center"
            >
              <span>Đọc bài viết văn hóa</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </footer>
      </main>
    </div>
  );
};
