import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Crown,
  Handshake,
  Info,
  Lock,
  ShieldBan,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Badge } from "@/src/components/ui/badge";
import { Card } from "@/src/components/ui/card";
import { UnverifiedImage } from "../components/UnverifiedImage";
import { MembershipCheckout } from "../components/MembershipCheckout";
import type { Status as MembershipStatus } from "../components/MembershipCheckout";
import { MemberLibrary } from "../components/MemberLibrary";
import { DigitalShop } from "../components/DigitalShop";
import { DigitalInventory } from "../components/DigitalInventory";
import { PaymentHistory } from "../components/PaymentHistory";
import { PartnershipPanel } from "../components/PartnershipPanel";
import { PartnerGifts } from "../components/PartnerGifts";
import type { MembershipTerm } from "../data/membershipIntent";
import { writeMembershipIntent } from "../data/membershipIntent";
import {
  MembershipTabKey,
  getMembershipAvailabilityMeta,
  resolveInitialMembershipTab,
} from "../data/membershipScreenHelpers";
import { apiRequest } from "../lib/api";
import "../styles/MembershipScreen.css";

interface MembershipScreenProps {
  onBackToHome: () => void;
  onGoToAccount?: () => void;
  onGoToExperience?: () => void;
  currentUserEmail?: string;
  onGoToLogin: (term: MembershipTerm) => void;
}

const TABS: Array<{
  key: MembershipTabKey;
  label: string;
  icon: React.ElementType;
}> = [
  { key: "membership", label: "Gói Hội viên Tâm An", icon: Crown },
  { key: "shop", label: "Cửa hàng & Kho vật phẩm", icon: ShoppingBag },
  { key: "library", label: "Thư viện & Lịch sử đơn", icon: BookOpen },
  { key: "partners", label: "Hộp quà & Hợp tác", icon: Handshake },
];

export const MembershipScreen: React.FC<MembershipScreenProps> = ({
  onBackToHome,
  onGoToAccount,
  onGoToExperience,
  currentUserEmail,
  onGoToLogin,
}) => {
  const [activeTab, setActiveTab] = useState<MembershipTabKey>(() =>
    resolveInitialMembershipTab(
      typeof window !== "undefined" ? window.location.search : "",
    ),
  );
  const [membershipStatus, setMembershipStatus] =
    useState<MembershipStatus | null>(null);

  // Giữ badge trạng thái trên Hero luôn chính xác khi mở thẳng tab khác qua query param (?orderId=DI...)
  useEffect(() => {
    if (activeTab === "membership" || membershipStatus) return;
    let cancelled = false;
    void apiRequest<MembershipStatus>("/membership/status")
      .then((next) => {
        if (!cancelled) setMembershipStatus(next);
      })
      .catch(() => {
        // silent fallback
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, membershipStatus]);

  const availabilityMeta = getMembershipAvailabilityMeta(membershipStatus);

  const membershipPriceLabel = membershipStatus
    ? membershipStatus.plans
        .map((plan) => {
          if (plan.term === "yearly") {
            const orig = plan.originalPrice || 588000;
            return `${plan.name}: ${plan.price.toLocaleString("vi-VN")}đ (giá gốc: ${orig.toLocaleString("vi-VN")}đ)`;
          }
          return `${plan.name}: ${plan.price.toLocaleString("vi-VN")}đ`;
        })
        .join(" · ")
    : "Theo cấu hình máy chủ";

  const featureMatrix = membershipStatus?.benefits ?? [];

  const triggerLogin = (term: MembershipTerm = "monthly") => {
    writeMembershipIntent(term);
    onGoToLogin(term);
  };

  return (
    <div className="screen-shell">
      <main className="page-container max-w-6xl space-y-6 pb-16">
        {/* Top Breadcrumb & Quick Links */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-muted">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoToAccount ?? onBackToHome}
              className="hover:text-accent cursor-pointer transition-colors !min-h-0"
            >
              Góc cá nhân
            </button>
            <span>/</span>
            <span className="text-accent font-semibold">Gói hội viên</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {onGoToExperience && (
              <button
                type="button"
                onClick={onGoToExperience}
                className="text-xs font-semibold text-muted hover:text-accent transition-colors cursor-pointer !min-h-0"
              >
                Khám phá trải nghiệm
              </button>
            )}
            <button
              type="button"
              onClick={onBackToHome}
              className="text-xs font-semibold text-accent hover:underline transition-colors cursor-pointer !min-h-0"
            >
              Về Trang chủ
            </button>
          </div>
        </div>

        {/* Hero Section */}
        <section className="membership-hero p-6 sm:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold uppercase tracking-wider text-gold">
                  Cộng đồng gìn giữ nếp nhà &amp; di sản
                </span>
                <span className="text-muted">·</span>
                <span className="text-muted">Độc lập &amp; Thanh tịnh</span>
              </div>

              <h1 className="page-title font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-ink leading-tight">
                Nuôi Dưỡng Tâm An Qua Chiều Sâu Văn Hóa Việt
              </h1>

              <p className="text-xs sm:text-sm text-ink/85 leading-relaxed max-w-2xl">
                Các trải nghiệm hiện có để tham khảo. Bạn không cần tin theo hay
                làm theo; nội dung không dùng nỗi sợ vận hạn hoặc điềm gở để
                thuyết phục.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <span
                  className={`membership-badge membership-badge--${availabilityMeta.tone}`}
                >
                  {availabilityMeta.tone === "success" ? (
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Info className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{availabilityMeta.label}</span>
                </span>
                <span className="membership-badge membership-badge--gold">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>AI không tính lá số cá nhân</span>
                </span>
                <span className="membership-badge membership-badge--muted">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Gia hạn thủ công, không tự trừ tiền</span>
                </span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden border border-gold/25 shadow-xs relative aspect-[16/10] bg-surface-soft">
                <UnverifiedImage
                  src="/images/tea_bowl.jpg"
                  alt="Nhâm nhi tách trà thơm và tìm hiểu nếp xưa dân tộc"
                  loading="eager"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none" />
                <div className="absolute bottom-2.5 left-3.5 right-3.5 text-[11px] text-white/90 italic flex items-center justify-between">
                  <span>Khoảnh khắc thưởng trà và lắng lòng chiêm nghiệm</span>
                  <span className="text-gold-metallic">✦</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Tab Segmented Navigation */}
        <nav
          aria-label="Phân khu hội viên và cửa hàng"
          className="membership-tabs"
          role="tablist"
        >
          {TABS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(key)}
                className={`membership-tab-btn ${active ? "membership-tab-btn--active" : ""}`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* TAB 1: GÓI HỘI VIÊN TÂM AN */}
        {activeTab === "membership" && (
          <div className="space-y-6" role="tabpanel">
            <MembershipCheckout
              key={currentUserEmail || "guest"}
              email={currentUserEmail}
              onLogin={triggerLogin}
              onStatusChange={setMembershipStatus}
              onOpenHistory={() => setActiveTab("library")}
            />

            {/* 2 Primary Plans Comparison: Free vs Tam An */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              <Card className="p-6 rounded-3xl bg-surface border border-line shadow-xs flex flex-col justify-between gap-5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      Tính năng miễn phí
                    </span>
                    <span className="membership-badge membership-badge--success">
                      Mở hoàn toàn miễn phí
                    </span>
                  </div>

                  <h2 className="font-display font-bold text-2xl text-ink mb-1">
                    Trải Nghiệm Tự Do
                  </h2>
                  <p className="text-xs text-muted mb-4">
                    Dành cho mọi người dùng tìm kiếm sự an yên
                  </p>

                  <div className="space-y-3 text-xs sm:text-sm text-ink/90 leading-relaxed">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="w-4 h-4 text-success shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>Check-in tâm trạng:</strong> Nhận lời gợi mở an
                        yên và lưu hành trình cảm xúc mỗi ngày.
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="w-4 h-4 text-success shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>Xin xăm &amp; Xin keo:</strong> Mô phỏng dân
                        gian để chiêm nghiệm văn hóa theo chủ đề.
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="w-4 h-4 text-success shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>Lời nguyện hoa đăng:</strong> Thả đèn thường
                        miễn phí và lưu lời nguyện trong Góc cá nhân.
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="w-4 h-4 text-success shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>Lịch &amp; Cẩm nang nghi lễ:</strong> Tra cứu âm
                        dương, kế hoạch ngày dự định và hướng dẫn nghi lễ đã
                        biên tập.
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="w-4 h-4 text-success shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>Tĩnh tâm &amp; Chiêm nghiệm theo năm:</strong>{" "}
                        Dùng phiên thở ngắn, Sảnh Chùa 3D và xem mục tham khảo
                        ngũ hành cơ bản.
                      </span>
                    </div>
                  </div>
                </div>

                <Button
                  variant="outline"
                  onClick={onGoToExperience ?? onBackToHome}
                  className="w-full rounded-xl border-line text-xs font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer min-h-11"
                >
                  <span>Tiếp tục trải nghiệm bản miễn phí</span>
                  <ArrowRight className="w-4 h-4 ml-1" aria-hidden="true" />
                </Button>
              </Card>

              <Card className="p-6 rounded-3xl bg-surface border border-gold/40 shadow-sm flex flex-col justify-between gap-5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
                      Hội viên Tâm An
                    </span>
                    <span className="membership-badge membership-badge--gold">
                      Ưu đãi thành viên
                    </span>
                  </div>

                  <h2 className="font-display font-bold text-2xl text-ink mb-1">
                    Đồng hành cùng nếp sống văn hóa
                  </h2>
                  <p className="text-xs text-muted mb-4">
                    {availabilityMeta.label}
                  </p>

                  {(() => {
                    const monthlyPlan = membershipStatus?.plans?.find(
                      (p) => p.term === "monthly",
                    );
                    const yearlyPlan = membershipStatus?.plans?.find(
                      (p) => p.term === "yearly",
                    );
                    const monthlyPrice = monthlyPlan?.price ?? null;
                    const yearlyPrice = yearlyPlan?.price ?? null;
                    const baselineYearly = monthlyPrice
                      ? monthlyPrice * 12
                      : null;
                    const savings =
                      baselineYearly &&
                      yearlyPrice &&
                      baselineYearly > yearlyPrice
                        ? baselineYearly - yearlyPrice
                        : null;
                    const discountPct =
                      baselineYearly && savings
                        ? Math.round((savings / baselineYearly) * 100)
                        : null;
                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
                        <div className="p-3.5 rounded-2xl bg-surface-soft border border-line">
                          <div className="text-xs font-semibold text-muted">
                            Gói 1 tháng
                          </div>
                          <div className="mt-1 flex items-baseline gap-1">
                            <span className="text-xl font-bold text-ink tabular-nums">
                              {monthlyPrice
                                ? `${monthlyPrice.toLocaleString("vi-VN")}đ`
                                : "Theo máy chủ"}
                            </span>
                            {monthlyPrice && (
                              <span className="text-xs text-muted">/tháng</span>
                            )}
                          </div>
                          <div className="text-[11px] text-muted mt-1">
                            Trải nghiệm linh hoạt từng tháng
                          </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-gold-soft/70 border border-gold/40">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-gold">
                              Gói 1 năm
                            </span>
                            {savings !== null && (
                              <span className="membership-badge membership-badge--danger text-[10px] py-0.5 px-1.5">
                                -{Math.round(savings / 1000)}k
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
                            {baselineYearly && savings !== null && (
                              <span className="line-through text-muted text-xs tabular-nums">
                                {baselineYearly.toLocaleString("vi-VN")}đ
                              </span>
                            )}
                            <span className="text-xl font-bold text-accent tabular-nums">
                              {yearlyPrice
                                ? `${yearlyPrice.toLocaleString("vi-VN")}đ`
                                : "Theo máy chủ"}
                            </span>
                          </div>
                          <div className="text-[11px] text-gold font-medium mt-1">
                            {discountPct !== null
                              ? `Tiết kiệm ~${discountPct}% · `
                              : ""}
                            Tặng hoa đăng &amp; sen ngọc
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <ul className="list-disc space-y-2.5 pl-5 text-xs sm:text-sm text-ink/90 leading-relaxed">
                    <li>
                      Diễn giải AI theo năm để tự suy ngẫm về công việc, quan hệ
                      và chăm sóc bản thân.
                    </li>
                    <li>
                      Đọc các bài chuyên sâu đã phát hành trong thư viện hội
                      viên văn hóa.
                    </li>
                    <li>
                      Gói năm tặng một lượt đèn hoa đăng trang trí và bình sen
                      ngọc dùng trong không gian tưởng niệm.
                    </li>
                  </ul>
                </div>

                <div className="p-3 rounded-xl bg-surface-soft/70 border border-line text-xs text-muted leading-relaxed">
                  Gia hạn thủ công, không tự động trừ tiền. Quyền lợi chỉ được
                  kích hoạt sau khi máy chủ xác nhận thanh toán.
                </div>
              </Card>
            </div>

            {/* Current Account & AI Quota Status */}
            <section
              className="rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-xs space-y-2"
              aria-labelledby="membership-current-title"
            >
              <h2
                id="membership-current-title"
                className="font-display text-lg font-bold text-ink"
              >
                Trạng thái tài khoản &amp; Hạn mức AI
              </h2>
              {!membershipStatus ? (
                <p className="text-sm text-muted">
                  Chưa tải được dữ liệu hội viên từ máy chủ.
                </p>
              ) : (
                <>
                  <p className="text-sm text-ink">
                    {membershipStatus.subscription
                      ? `Tâm An đang hoạt động đến ${new Date(membershipStatus.subscription.expires_at).toLocaleString("vi-VN")}.`
                      : "Tài khoản hiện chưa có gói Tâm An đang hoạt động."}
                  </p>
                  <p className="text-xs sm:text-sm text-muted leading-relaxed">
                    AI theo năm: {membershipStatus.aiUsage.successfulUsed} bản
                    thành công, {membershipStatus.aiUsage.inProgress} lượt đang
                    xử lý; còn {membershipStatus.aiUsage.successfulRemaining}/
                    {membershipStatus.aiUsage.successfulLimit} suất. Đã gọi{" "}
                    {membershipStatus.aiUsage.attemptsUsed}/
                    {membershipStatus.aiUsage.providerAttemptLimit} lần trong 24
                    giờ; lượt lỗi vẫn tính số lần gọi.
                  </p>
                  {membershipStatus.aiUsage.nextUsableAt && (
                    <p className="text-xs text-muted">
                      Lượt tiếp theo dự kiến từ{" "}
                      {new Date(
                        membershipStatus.aiUsage.nextUsableAt,
                      ).toLocaleString("vi-VN")}
                      .
                    </p>
                  )}
                </>
              )}
            </section>

            {/* Feature Comparison Matrix Table */}
            <section className="p-5 sm:p-6 rounded-3xl bg-surface border border-line shadow-xs space-y-4">
              <div>
                <h2 className="font-display font-bold text-xl text-ink">
                  So Sánh Quyền Lợi Trực Quan
                </h2>
                <p className="text-xs text-muted mt-1">
                  Bảng quyền lợi Miễn phí / Tâm An và trạng thái khả dụng được
                  tải trực tiếp từ máy chủ.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-line text-muted uppercase text-[11px] tracking-wider font-bold">
                      <th className="py-3 px-3">Quyền lợi</th>
                      <th className="py-3 px-3">Miễn phí</th>
                      <th className="py-3 px-3">Tâm An</th>
                      <th className="py-3 px-3">Khả dụng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {featureMatrix.length ? (
                      featureMatrix.map((row) => (
                        <tr
                          key={row.name}
                          className="hover:bg-surface-soft/55 transition-colors"
                        >
                          <td className="py-3 px-3 font-semibold text-ink">
                            {row.name}
                          </td>
                          <td className="py-3 px-3 text-ink">{row.free}</td>
                          <td className="py-3 px-3 text-ink">{row.premium}</td>
                          <td className="py-3 px-3 text-muted">
                            {row.availability}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td className="py-4 px-3 text-muted" colSpan={4}>
                          {membershipStatus
                            ? "Hiện chưa có dữ liệu bảng so sánh quyền lợi."
                            : "Chưa tải được bảng quyền lợi từ máy chủ."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 3 Ethical Principles */}
            <section className="p-5 sm:p-6 rounded-3xl bg-surface border border-line shadow-xs space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent">
                <ShieldCheck className="w-4 h-4 text-success" aria-hidden="true" />
                <span>
                  Ba nguyên tắc đạo đức bất di bất dịch của Tin Lắm Tâm Linh
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-ink/85 leading-relaxed">
                <div className="p-4 rounded-2xl bg-surface-soft/60 border border-line space-y-1.5">
                  <div className="font-bold text-danger flex items-center gap-2">
                    <ShieldBan className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Không thương mại hóa nỗi sợ</span>
                  </div>
                  <p>
                    Không quy định vận hạn xui xẻo, không đe dọa tâm lý hay bán
                    phép giải hạn. Tâm linh chân chính là hướng thiện và soi
                    mình.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-surface-soft/60 border border-line space-y-1.5">
                  <div className="font-bold text-gold flex items-center gap-2">
                    <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Tự nguyện &amp; Minh bạch</span>
                  </div>
                  <p>
                    Tính năng cơ bản miễn phí. Giá gói hiện tại:{" "}
                    {membershipPriceLabel}. Bạn luôn thấy rõ quyền lợi trước khi
                    chọn gói.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-surface-soft/60 border border-line space-y-1.5">
                  <div className="font-bold text-success flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Tôn trọng sự riêng tư</span>
                  </div>
                  <p>
                    Nhật ký tâm trạng và lời nguyện trong Góc cá nhân là bí mật
                    của riêng bạn. Không phân tích dữ liệu tâm tư để vụ lợi.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: CỬA HÀNG & KHO VẬT PHẨM */}
        {activeTab === "shop" && (
          <div className="space-y-6" role="tabpanel">
            <DigitalShop
              key={currentUserEmail || "guest"}
              email={currentUserEmail}
              onLogin={() => triggerLogin("monthly")}
              onOpenHistory={() => setActiveTab("library")}
            />
            <DigitalInventory
              key={currentUserEmail || "guest"}
              email={currentUserEmail}
            />
          </div>
        )}

        {/* TAB 3: THƯ VIỆN & LỊCH SỬ ĐƠN */}
        {activeTab === "library" && (
          <div className="space-y-6" role="tabpanel">
            <MemberLibrary
              key={currentUserEmail || "guest"}
              email={currentUserEmail}
              onLogin={() => triggerLogin("monthly")}
            />
            <PaymentHistory
              key={currentUserEmail || "guest"}
              email={currentUserEmail}
              onLogin={() => triggerLogin("monthly")}
            />
          </div>
        )}

        {/* TAB 4: HỘP QUÀ & HỢP TÁC */}
        {activeTab === "partners" && (
          <div className="space-y-6" role="tabpanel">
            <PartnerGifts />
            {currentUserEmail ? (
              <PartnershipPanel key={currentUserEmail} />
            ) : (
              <Card className="rounded-3xl border border-line bg-surface p-6 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-ink">
                    Hợp tác văn hóa &amp; quà tặng
                  </h2>
                  <p className="text-sm text-muted">
                    Đăng nhập để gửi đề xuất và theo dõi trạng thái phản hồi từ
                    nhóm quản trị.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() => triggerLogin("monthly")}
                  className="min-h-10 rounded-xl bg-action px-4 text-xs font-semibold text-on-action hover:bg-action-hover cursor-pointer"
                >
                  Đăng nhập để gửi đề xuất
                </Button>
              </Card>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
