import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Coins,
  Crown,
  Heart,
  Landmark,
  PenLine,
  ScrollText,
  Sparkles,
  SunMoon,
  Wind,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { apiRequest, getSessionGeneration, isSessionCurrent } from "../lib/api";
import {
  loadXinXamAvailability,
  type XinXamAvailability,
} from "../data/reflectionService";
import {
  formatPersonalSavedHint,
  formatXamAvailabilityBadge,
  type XamStatusBadge,
} from "../data/experienceHomeData";
import type { Status as MembershipStatus } from "../components/MembershipCheckout";
import { UnverifiedImage } from "../components/UnverifiedImage";
import { Sanh3DGatewayBanner } from "../components/Sanh3DGatewayBanner";
import "../styles/ExperienceScreen.css";

interface ExperienceScreenProps {
  accountId?: string;
  savedWishCount?: number;
  savedXamCount?: number;
  onGoToXinXam: () => void;
  onGoToWish: () => void;
  onGoToZen: () => void;
  onGoToGratitude: () => void;
  onGoToXinKeo: () => void;
  onGoToHoroscope?: () => void;
  onGoToAstrology: () => void;
  onGoToAncestorAltar: () => void;
  onGoToMembership?: () => void;
  onGoToCulture: () => void;
}

interface ExperienceCardItem {
  id: string;
  title: string;
  description: string;
  buttonLabel: string;
  icon: LucideIcon;
  image: string;
  objectPosition: string;
  verifiedRegistry: boolean;
  aiSupported?: boolean;
  statusBadge?: XamStatusBadge | null;
  savedHint?: string | null;
  onClick: () => void;
}

interface ExperienceGroup {
  id: string;
  title: string;
  description: string;
  items: ExperienceCardItem[];
}

export const ExperienceScreen: React.FC<ExperienceScreenProps> = ({
  accountId,
  savedWishCount = 0,
  savedXamCount = 0,
  onGoToXinXam,
  onGoToWish,
  onGoToZen,
  onGoToGratitude,
  onGoToXinKeo,
  onGoToHoroscope,
  onGoToAstrology,
  onGoToAncestorAltar,
  onGoToMembership,
  onGoToCulture,
}) => {
  const [xamAvailability, setXamAvailability] = useState<XinXamAvailability | null>(null);
  const [membershipStatus, setMembershipStatus] = useState<MembershipStatus | null>(null);

  // Kiểm tra trạng thái kho Xin xăm thực tế từ BE
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void loadXinXamAvailability("Toàn quốc", "Bình an", { signal: controller.signal })
      .then((res) => {
        if (active) setXamAvailability(res);
      })
      .catch(() => {});
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  // Nạp trạng thái Hội viên & lượt AI còn lại cho thành viên đã đăng nhập
  useEffect(() => {
    setMembershipStatus(null);
    if (!accountId) return;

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
    window.addEventListener("tltl:commerce-updated", fetchStatus);
    return () => {
      active = false;
      window.removeEventListener("tltl:commerce-updated", fetchStatus);
    };
  }, [accountId]);

  const xamBadge = formatXamAvailabilityBadge(xamAvailability);
  const wishSavedHint = accountId ? formatPersonalSavedHint("wish", savedWishCount) : null;
  const xamSavedHint = accountId ? formatPersonalSavedHint("xam", savedXamCount) : null;

  const hasActiveMembership = Boolean(membershipStatus?.subscription);
  const aiRemaining = membershipStatus?.aiUsage?.successfulRemaining;
  const aiLimit = membershipStatus?.aiUsage?.successfulLimit;

  const groups: ExperienceGroup[] = [
    {
      id: "quiet-moments",
      title: "Tĩnh tâm & Nguyện ước",
      description:
        "Những khoảng dừng nhẹ nhàng để thở chậm, lắng nghe bản thân và gửi gắm điều lành.",
      items: [
        {
          id: "zen",
          title: "Thiền ngắn an tịnh",
          description:
            "Ngồi yên vài phút theo nhịp hơi thở và tiếng chuông xoay dịu nhẹ để thả lỏng thân tâm.",
          buttonLabel: "Mở phiên thiền",
          icon: Wind,
          image: "/images/zen_meditation.jpg",
          objectPosition: "50% 50%",
          verifiedRegistry: true,
          onClick: onGoToZen,
        },
        {
          id: "wish",
          title: "Lời nguyện hoa đăng",
          description:
            "Viết điều bạn gửi gắm lên giấy dó, thả hoa đăng nhẹ lòng và giữ lại trong nhật ký riêng.",
          buttonLabel: "Viết lời nguyện",
          icon: PenLine,
          image: "/images/experience-hoa-dang.jpg",
          objectPosition: "50% 50%",
          verifiedRegistry: false,
          savedHint: wishSavedHint,
          onClick: onGoToWish,
        },
        {
          id: "gratitude",
          title: "Một lời biết ơn",
          description:
            "Dành một khoảnh khắc tri ân gia đình, người đồng hành hoặc những điều bình dị hôm nay.",
          buttonLabel: "Gửi lời tri ân",
          icon: Heart,
          image: "/images/tea_bowl.jpg",
          objectPosition: "50% 55%",
          verifiedRegistry: true,
          onClick: onGoToGratitude,
        },
      ],
    },
    {
      id: "cultural-reflection",
      title: "Chiêm nghiệm dân gian & AI",
      description:
        "Tiếp cận phong tục gieo quẻ cổ truyền như một góc nhìn gợi mở để tự soi chiếu.",
      items: [
        {
          id: "xinxam",
          title: "Xin xăm văn hóa truyền thống",
          description:
            "Gieo một quẻ xăm theo chủ đề bạn quan tâm kèm góc nhìn chiêm nghiệm dễ hiểu.",
          buttonLabel: "Bắt đầu xin xăm",
          icon: ScrollText,
          image: "/images/temple_bac_bo.jpg",
          objectPosition: "50% 45%",
          verifiedRegistry: true,
          aiSupported: true,
          statusBadge: xamBadge,
          savedHint: xamSavedHint,
          onClick: onGoToXinXam,
        },
        {
          id: "xinkeo",
          title: "Xin keo âm dương",
          description:
            "Thử phong tục gieo đôi keo dân gian để đón nhận một gợi ý mới cho điều đang phân vân.",
          buttonLabel: "Trải nghiệm gieo keo",
          icon: Coins,
          image: "/images/experience-xin-keo.jpg",
          objectPosition: "50% 50%",
          verifiedRegistry: false,
          aiSupported: true,
          onClick: onGoToXinKeo,
        },
        {
          id: "horoscope",
          title: "Chiêm nghiệm theo năm",
          description:
            "Nhìn lại nhịp sống năm hiện tại qua lăng kính văn hóa và gợi ý thực hành cá nhân hóa.",
          buttonLabel: "Mở chiêm nghiệm năm",
          icon: SunMoon,
          image: "/images/hue_trung_bo.jpg",
          objectPosition: "50% 40%",
          verifiedRegistry: true,
          aiSupported: true,
          onClick: onGoToHoroscope || onGoToAstrology,
        },
      ],
    },
  ];

  return (
    <div className="screen-shell">
      <main className="page-container max-w-6xl py-6 sm:py-8 space-y-8 sm:space-y-10">
        {/* 1. HEADER GỌN SANG, ĐỒNG BỘ MÀN 1 */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
          <div className="max-w-2xl">
            <h1
              tabIndex={-1}
              className="font-display text-3xl sm:text-4xl font-semibold text-ink tracking-tight outline-none"
            >
              Không gian trải nghiệm
            </h1>
            <p className="mt-2 text-sm sm:text-base text-muted leading-relaxed">
              Chọn một khoảng lặng, một nghi thức quen thuộc hoặc góc chiêm nghiệm AI phù hợp với cảm xúc của bạn hôm nay.
            </p>
          </div>

          {membershipStatus && (
            <button
              type="button"
              onClick={onGoToMembership}
              className={`tltl-plan-pill shrink-0 ${hasActiveMembership ? "tltl-plan-pill--member" : ""}`}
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
        </header>

        {/* 2. BANNER SẢNH CHÙA 3D (CHIA 2 CỘT, KHÔNG CẮT NÓC MÁI ĐAO) */}
        <Sanh3DGatewayBanner />

        {/* 3. HAI NHÓM TRẢI NGHIỆM CÂN ĐỐI 3 CỘT */}
        <div className="space-y-10 sm:space-y-12">
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`${group.id}-title`}>
              <div className="mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <h2
                  id={`${group.id}-title`}
                  className="font-display text-xl sm:text-2xl font-semibold text-ink"
                >
                  {group.title}
                </h2>
                <p className="text-sm text-muted max-w-xl">
                  {group.description}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <article key={item.id} className="exp-card">
                      <div className="exp-card__media">
                        {item.verifiedRegistry ? (
                          <UnverifiedImage
                            src={item.image}
                            alt={item.title}
                            loading="lazy"
                            decoding="async"
                            className="exp-card__img"
                            style={{ objectPosition: item.objectPosition }}
                          />
                        ) : (
                          <img
                            src={item.image}
                            alt={item.title}
                            loading="lazy"
                            decoding="async"
                            className="exp-card__img"
                            style={{ objectPosition: item.objectPosition }}
                          />
                        )}

                        {item.statusBadge && (
                          <span
                            className={`exp-status-pill ${
                              item.statusBadge.tone === "ready"
                                ? "exp-status-pill--ready"
                                : "exp-status-pill--pending"
                            }`}
                          >
                            {item.statusBadge.label}
                          </span>
                        )}
                      </div>

                      <div className="exp-card__body">
                        <div className="exp-card__meta">
                          <span className="exp-card__icon" aria-hidden="true">
                            <Icon className="h-4 w-4" strokeWidth={1.8} />
                          </span>
                          {item.aiSupported && (
                            <span className="exp-ai-chip">
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                              <span>Có luận giải AI</span>
                            </span>
                          )}
                        </div>

                        <h3 className="exp-card__title">{item.title}</h3>
                        <p className="exp-card__desc">{item.description}</p>
                        {item.savedHint && (
                          <p className="exp-card__saved">{item.savedHint}</p>
                        )}

                        <div className="mt-auto pt-5">
                          <button
                            type="button"
                            onClick={item.onClick}
                            className="tltl-btn-secondary w-full justify-between"
                          >
                            <span>{item.buttonLabel}</span>
                            <ArrowRight className="h-4 w-4 text-accent" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}

          {/* 4. CỘI NGUỒN & TƯỞNG NHỚ — THẺ NỔI BẬT TOÀN CHIỀU RỘNG */}
          <section aria-labelledby="ancestors-group-title">
            <div className="mb-5">
              <h2
                id="ancestors-group-title"
                className="font-display text-xl sm:text-2xl font-semibold text-ink"
              >
                Cội nguồn &amp; Tưởng nhớ
              </h2>
            </div>

            <article className="exp-featured-card">
              <div className="exp-featured-card__media">
                <UnverifiedImage
                  src="/images/ritual_ram.jpg"
                  alt="Không gian bàn thờ gia tiên ấm cúng với hoa sen và khói trầm"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                  style={{ objectPosition: "50% 45%" }}
                />
              </div>

              <div className="flex flex-col justify-center p-6 sm:p-8">
                <span className="exp-card__icon mb-3" aria-hidden="true">
                  <Landmark className="h-4 w-4" strokeWidth={1.8} />
                </span>
                <h3 className="font-display text-2xl font-semibold text-ink leading-snug">
                  Không gian gia tiên &amp; Tưởng niệm
                </h3>
                <p className="mt-2.5 max-w-xl text-sm sm:text-base text-muted leading-relaxed">
                  Thắp nén nhang lòng, dâng trà nước và quản lý lịch giỗ gia tiên theo đúng
                  âm lịch Việt Nam trong một không gian trang nghiêm, riêng tư.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={onGoToAncestorAltar}
                    className="tltl-btn-primary"
                  >
                    <span>Vào không gian gia tiên</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onGoToAstrology}
                    className="tltl-btn-ghost"
                  >
                    <span>Nguyên tắc biểu tượng ngày sinh</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          </section>
        </div>

        {/* 5. CẦU NỐI SANG VĂN HÓA (THỐNG NHẤT .tltl-cta-band) */}
        <section aria-labelledby="experience-culture-title" className="tltl-cta-band">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent mb-1.5">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Kho tư liệu văn hóa</span>
              </p>
              <h2
                id="experience-culture-title"
                className="font-display text-xl sm:text-2xl font-semibold text-ink leading-snug"
              >
                Muốn hiểu sâu câu chuyện phía sau mỗi nghi thức?
              </h2>
              <p className="mt-1.5 text-sm sm:text-base text-muted leading-relaxed">
                Khám phá các bài viết về phong tục thờ cúng, lễ hội và di sản ba miền Bắc – Trung – Nam.
              </p>
            </div>

            <button
              type="button"
              onClick={onGoToCulture}
              className="tltl-btn-primary shrink-0"
            >
              <span>Đọc bài viết văn hóa</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>

        <p className="text-center text-xs sm:text-sm text-muted leading-relaxed">
          Mọi không gian thực hành hướng tới sự bình an và chiêm nghiệm văn hóa, không mê tín hay quyết định thay bạn.
        </p>
      </main>
    </div>
  );
};
