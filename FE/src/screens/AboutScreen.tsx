import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Compass,
  Flame,
  Flower2,
  Heart,
  Landmark,
  Leaf,
  MapPin,
  Quote,
  Scroll,
  ShieldCheck,
  Sparkles,
  SunMedium,
  CheckCircle2,
} from "lucide-react";
import type { NavScreen } from "../components/AppHeader";
import { AboutSourcesSection } from "../components/AboutSourcesSection";
import { LegalDocumentsSection } from "../components/LegalDocumentsSection";
import { UnverifiedImage } from "../components/UnverifiedImage";
import {
  loadCalendarEvents,
  loadCultureArticles,
  loadRituals,
} from "../data/contentService";
import "../styles/AboutScreen.css";

type AboutScreenProps = {
  onNavigate: (screen: NavScreen) => void;
};

interface ExplorationItem {
  title: string;
  badge: string;
  description: string;
  screen?: NavScreen;
  href?: string;
  icon: React.ElementType;
  tone: "accent" | "gold";
}

const EXPLORATIONS: ExplorationItem[] = [
  {
    title: "Sảnh Chùa 3D Tương Tác",
    badge: "Không gian chủ đạo",
    description:
      "Dạo bước trong chính điện 3D trang nghiêm, thắp nén hương mộc, lễ Phật và lắng nghe thanh âm chuông chùa thư thái.",
    href: "/sanh",
    icon: Sparkles,
    tone: "accent",
  },
  {
    title: "Bản đồ Di sản Ba Miền",
    badge: "Kiến trúc & Phong tục",
    description:
      "Khám phá đình chùa Bắc Bộ, gian thờ xứ Huế cổ kính và phong tục sông nước Nam Bộ qua tư liệu đã thẩm duyệt.",
    screen: "culture-map",
    icon: Landmark,
    tone: "gold",
  },
  {
    title: "Không gian Bàn thờ Gia Tiên 3D",
    badge: "Tâm thức hướng nguồn",
    description:
      "Không gian thờ tự tương tác trang nghiêm. Thắp nén tâm hương, dâng hoa quả và tưởng niệm tổ tiên ngay trên web.",
    screen: "ancestor-altar",
    icon: Flame,
    tone: "accent",
  },
  {
    title: "Cẩm nang Nghi lễ & Lịch Sóc Vọng",
    badge: "Lịch pháp UTC+7",
    description:
      "Tra cứu ngày mùng 1, ngày rằm, 24 tiết khí thiên văn và hướng dẫn chuẩn bị lễ tục theo thuần phong mỹ tục.",
    screen: "calendar",
    icon: CalendarDays,
    tone: "gold",
  },
  {
    title: "Thả Hoa Đăng & Lời Nguyện Cầu",
    badge: "Bình an & Thiện nguyện",
    description:
      "Thả trôi hoa đăng bên dòng sông tâm tưởng, gửi gắm ước nguyện bình an cho gia đình, người thương và chính mình.",
    screen: "wish",
    icon: Flower2,
    tone: "accent",
  },
  {
    title: "Xin Xăm & Xin Keo Âm Dương",
    badge: "Chiêm nghiệm cổ truyền",
    description:
      "Mô phỏng phép xin keo dân gian cùng góc chiêm nghiệm văn hóa qua thi kệ và điển cố được biên tập cẩn trọng.",
    screen: "xinxam",
    icon: Compass,
    tone: "gold",
  },
];

const CORE_PILLARS = [
  {
    title: "Chân Xác & Học Thuật",
    badge: "Khảo dị văn bản",
    icon: BookOpen,
    tone: "accent" as const,
    description:
      "Từng nét văn hóa, cẩm nang lễ tục và thuật toán lịch pháp đều được tham chiếu từ các tài liệu của Viện Văn hóa Nghệ thuật Quốc gia (VICAS), Cục Di sản văn hóa và các thư tịch cổ. Tuyệt đối bài trừ mê tín dị đoan và suy diễn sai lệch.",
  },
  {
    title: "Tâm Thành Làm Trọng",
    badge: "Lễ bạc lòng thành",
    icon: Heart,
    tone: "gold" as const,
    description:
      "Kế thừa triết lý ngàn đời của người Việt: sự hiếu kính tổ tiên và lòng hướng thiện quý giá hơn vạn mâm cao cỗ đầy. Dự án đề cao lối sống thanh tịnh, giản dị, tri ân nguồn cội và minh bạch về các gói dịch vụ tùy chọn.",
  },
  {
    title: "Nhịp Cầu Công Nghệ",
    badge: "Trải nghiệm số nhân văn",
    icon: Sparkles,
    tone: "accent" as const,
    description:
      "Ứng dụng mô phỏng 3D tương tác, âm hưởng nhạc cụ dân gian mộc mạc và ngôn ngữ thiết kế hiện đại nhằm giúp thế hệ trẻ cùng kiều bào muôn phương dễ dàng chạm vào di sản của cha ông.",
  },
];

const ANCHOR_LINKS = [
  { id: "about-pillars", label: "Triết lý" },
  { id: "about-explore", label: "Khám phá" },
  { id: "about-sources-heading", label: "Nguồn tư liệu" },
  { id: "privacy-policy", label: "Quyền riêng tư" },
  { id: "terms-of-use", label: "Điều khoản" },
];

export const AboutScreen: React.FC<AboutScreenProps> = ({ onNavigate }) => {
  const [publishedTotal, setPublishedTotal] = useState(0);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      loadCultureArticles(),
      loadRituals(),
      loadCalendarEvents(),
    ]).then((results) => {
      if (!active) return;
      const total = results.reduce(
        (sum, result) =>
          result.status === "fulfilled" && Array.isArray(result.value)
            ? sum + result.value.length
            : sum,
        0,
      );
      setPublishedTotal(total);
    });
    return () => {
      active = false;
    };
  }, []);

  const scrollToSection = (id: string) => {
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const valueStats = [
    {
      value: "3 Miền",
      label: "Kiến trúc thờ tự & phong tục Bắc – Trung – Nam",
      icon: MapPin,
    },
    {
      value: publishedTotal > 0 ? `${publishedTotal}+` : "Kho tư liệu",
      label: "Bài văn hóa, nghi lễ & lễ hội đã biên tập",
      icon: Scroll,
    },
    {
      value: "24 Tiết khí",
      label: "Thuật toán lịch âm Việt Nam chuẩn UTC+7",
      icon: SunMedium,
    },
    {
      value: "Minh bạch",
      label: "Rõ ràng quyền lợi miễn phí & hội viên",
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="screen-shell">
      <main className="page-container max-w-6xl space-y-10 pb-16 pt-4 sm:space-y-14 sm:pt-6">
        {/* Top Breadcrumb & Status Ribbon */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate("today")}
              className="hover:text-accent cursor-pointer transition-colors !min-h-0"
            >
              Trang chủ
            </button>
            <span>/</span>
            <span className="text-accent font-semibold">Về chúng tôi</span>
          </div>
          <span className="uppercase font-semibold tracking-wider text-muted">
            <span className="text-accent mr-1.5">✦</span>
            DỰ ÁN VĂN HÓA SỐ VIỆT NAM
          </span>
        </div>

        {/* 2-COLUMN EDITORIAL HERO */}
        <header className="about-hero p-6 sm:p-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Copy Column */}
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-gold/35 bg-gold-soft px-3.5 py-1 text-xs font-semibold text-gold shadow-2xs">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="tracking-wide uppercase">
                  Tin Lắm Tâm Linh • Văn hóa số
                </span>
              </div>

              <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl leading-[1.15]">
                Gìn Giữ Hồn Cốt Tiền Nhân{" "}
                <span className="about-hero-title-accent block sm:inline">
                  Trong Không Gian Số
                </span>
              </h1>

              <p className="font-display text-base italic text-accent sm:text-lg">
                “Vạn sự tùy duyên • Nếp nhà thanh tịnh • Tâm sáng an nhiên”
              </p>

              <p className="text-sm leading-relaxed text-ink/85 sm:text-base max-w-2xl">
                Trong dòng chảy gấp gáp của đời sống hiện đại, những nét đẹp tín
                ngưỡng cổ truyền của người Việt đôi khi trở nên xa lạ hoặc bị
                che mờ bởi ngộ nhận.{" "}
                <strong className="font-semibold text-ink">
                  Tin Lắm Tâm Linh
                </strong>{" "}
                ra đời như một không gian tĩnh tại, chân xác — nơi công nghệ bắc
                nhịp cầu đưa giá trị di sản, nếp thờ cúng gia tiên và triết lý
                sống hướng thiện trở về gần gũi với mỗi gia đình Việt.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="/sanh"
                  className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-action px-5 py-2.5 text-sm font-semibold text-on-action shadow-sm transition-colors hover:bg-action-hover"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Vào Sảnh Chùa 3D</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate("culture-map")}
                  className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-ink shadow-2xs transition-colors hover:border-accent/50 hover:text-accent cursor-pointer"
                >
                  <Landmark className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>Khám phá Bản đồ Di sản</span>
                </button>
              </div>
            </div>

            {/* Right Verified Heritage Image Column */}
            <div className="lg:col-span-5">
              <div className="about-hero-frame aspect-[4/3] w-full">
                <UnverifiedImage
                  src="/images/temple_bac_bo.jpg"
                  alt="Chùa Trấn Quốc cổ kính bên bờ hồ Tây Hà Nội"
                  loading="eager"
                  className="h-full w-full object-cover"
                />
                <div className="about-hero-caption">
                  <p className="font-display text-sm font-semibold leading-snug">
                    Chùa Trấn Quốc bên bờ Hồ Tây
                  </p>
                  <p className="text-[11px] text-white/80 mt-0.5">
                    Hà Nội · Tư liệu Wikimedia CC BY-SA 2.0
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Balanced Value Stats */}
          <div className="mt-8 grid grid-cols-2 gap-3 border-t border-line/80 pt-6 sm:grid-cols-4 sm:gap-4">
            {valueStats.map(({ value, label, icon: Icon }) => (
              <div
                key={label}
                className="rounded-2xl border border-line/70 bg-surface/85 p-4 transition-all hover:border-accent/40 shadow-2xs"
              >
                <div className="flex items-center gap-2 text-accent">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="font-display text-lg font-bold text-ink sm:text-xl tabular-nums">
                    {value}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted leading-snug">{label}</p>
              </div>
            ))}
          </div>
        </header>

        {/* Quick Section Anchor Jump Bar */}
        <nav
          aria-label="Mục lục trang giới thiệu"
          className="about-anchor-nav -mt-4 sm:-mt-6"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-muted mr-1">
            Đi nhanh tới:
          </span>
          {ANCHOR_LINKS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToSection(item.id)}
              className="about-anchor-pill"
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* CORE VALUE PILLARS */}
        <section
          id="about-pillars"
          aria-labelledby="about-pillars-heading"
          className="scroll-mt-24 space-y-6"
        >
          <div className="text-center sm:text-left">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
              Triết lý nền tảng
            </p>
            <h2
              id="about-pillars-heading"
              className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl"
            >
              Ba Trụ Cột Giá Trị Cốt Lõi
            </h2>
            <p className="mt-2 text-sm text-muted max-w-2xl">
              Định hướng mọi hoạt động nghiên cứu, số hóa và sáng tạo trải
              nghiệm tại Tin Lắm Tâm Linh.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {CORE_PILLARS.map(
              ({ title, badge, icon: Icon, tone, description }) => (
                <div
                  key={title}
                  className="flex flex-col justify-between rounded-3xl border border-line bg-surface p-6 transition-all hover:border-accent/40 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`grid h-12 w-12 place-items-center rounded-2xl border shadow-2xs ${
                          tone === "gold"
                            ? "border-gold/30 bg-gold-soft text-gold"
                            : "border-accent/25 bg-accent-soft text-accent"
                        }`}
                      >
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <span className="rounded-full border border-line bg-surface-soft px-3 py-1 text-[11px] font-semibold text-muted">
                        {badge}
                      </span>
                    </div>
                    <h3 className="mt-5 font-display text-lg font-bold text-ink">
                      {title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-muted">
                      {description}
                    </p>
                  </div>
                </div>
              ),
            )}
          </div>
        </section>

        {/* CULTURAL MANIFESTO CALLOUT */}
        <section
          aria-labelledby="about-manifesto"
          className="about-manifesto-card p-7 sm:p-10"
        >
          <Quote
            className="absolute right-6 top-6 h-20 w-20 text-accent/10 pointer-events-none"
            aria-hidden="true"
          />
          <div className="relative z-10 max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">
              Thông điệp từ trái tim
            </p>
            <blockquote
              id="about-manifesto"
              className="mt-3 font-display text-lg italic leading-relaxed text-ink sm:text-2xl"
            >
              “Tín ngưỡng dân gian của người Việt không phải là sự cầu xin mù
              quáng hay nỗi sợ hãi siêu hình. Đó là nếp nhớ ơn tổ tiên tiền
              nhân, là đạo lý ‘Uống nước nhớ nguồn’, và là điểm tựa an yên giúp
              mỗi người tìm lại sự cân bằng giữa nhịp đời hối hả.”
            </blockquote>
            <div className="mt-5 flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-accent-soft border border-accent/25 grid place-items-center text-accent">
                <Leaf className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">
                  Ban Biên Tập Dự Án
                </p>
                <p className="text-xs text-muted">
                  Tin Lắm Tâm Linh • Bảo Tồn &amp; Số Hóa Di Sản Văn Hóa Việt
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* EXPLORATION PATHWAYS (Unified Crimson & Gold Tokens) */}
        <section
          id="about-explore"
          aria-labelledby="about-explore-heading"
          className="scroll-mt-24 space-y-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                Không gian trải nghiệm
              </p>
              <h2
                id="about-explore-heading"
                className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl"
              >
                Những Gì Bạn Có Thể Khám Phá
              </h2>
            </div>
            <p className="text-sm text-muted">
              Chọn một phân hệ để bắt đầu trải nghiệm ngay
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {EXPLORATIONS.map(
              ({ title, badge, description, screen, href, icon: Icon, tone }) => {
                const iconBoxClass =
                  tone === "gold"
                    ? "border-gold/30 bg-gold-soft text-gold"
                    : "border-accent/25 bg-accent-soft text-accent";

                const cardInner = (
                  <>
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`grid h-11 w-11 place-items-center rounded-2xl border shadow-2xs transition-transform group-hover:scale-105 ${iconBoxClass}`}
                        >
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted rounded-md border border-line bg-surface-soft/70 px-2 py-0.5">
                          {badge}
                        </span>
                      </div>
                      <h3 className="mt-4 font-display font-bold text-ink group-hover:text-accent transition-colors">
                        {title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-muted line-clamp-3">
                        {description}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-line/60 pt-3 text-xs font-semibold text-accent">
                      <span>Trải nghiệm ngay</span>
                      <ArrowRight
                        className="h-4 w-4 transition-transform group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </div>
                  </>
                );

                if (href) {
                  return (
                    <a
                      key={title}
                      href={href}
                      className="about-explore-card group"
                    >
                      {cardInner}
                    </a>
                  );
                }

                return (
                  <button
                    key={title}
                    type="button"
                    onClick={() => screen && onNavigate(screen)}
                    className="about-explore-card group"
                  >
                    {cardInner}
                  </button>
                );
              },
            )}
          </div>
        </section>

        {/* CONTENT ETHICS & PRINCIPLES */}
        <section
          aria-labelledby="about-ethics"
          className="rounded-3xl border border-line bg-surface p-6 sm:p-8 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft border border-accent/25 text-accent">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
                Cam kết chuẩn mực
              </p>
              <h2
                id="about-ethics"
                className="font-display text-xl font-bold text-ink"
              >
                Nguyên Tắc Biên Soạn &amp; Đạo Đức Văn Hóa
              </h2>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-line/70 bg-surface-soft/45 p-4">
              <div className="flex items-center gap-2 text-ink font-semibold text-sm">
                <CheckCircle2
                  className="h-4 w-4 text-success shrink-0"
                  aria-hidden="true"
                />
                <span>Mục đích chiêm nghiệm</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Nội dung quẻ xăm và tử vi mô phỏng chỉ phục vụ chiêm nghiệm nhân
                sinh và tìm hiểu văn hóa; không quyết định hay bảo đảm vận mệnh
                tương lai.
              </p>
            </div>

            <div className="rounded-2xl border border-line/70 bg-surface-soft/45 p-4">
              <div className="flex items-center gap-2 text-ink font-semibold text-sm">
                <CheckCircle2
                  className="h-4 w-4 text-success shrink-0"
                  aria-hidden="true"
                />
                <span>Tôn trọng đa dạng</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Hòa hợp các tập tục địa phương Bắc - Trung - Nam, trân trọng nét
                đặc thù của từng cộng đồng cư dân và tín ngưỡng bản địa thuần
                Việt.
              </p>
            </div>

            <div className="rounded-2xl border border-line/70 bg-surface-soft/45 p-4">
              <div className="flex items-center gap-2 text-ink font-semibold text-sm">
                <CheckCircle2
                  className="h-4 w-4 text-success shrink-0"
                  aria-hidden="true"
                />
                <span>Bảo vệ nếp sống xanh</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Khuyến khích thực hành tâm linh văn minh, hạn chế đốt vàng mã,
                bảo vệ môi trường và giữ gìn sự thanh tịnh cho không gian sống.
              </p>
            </div>
          </div>
        </section>

        {/* ACADEMIC & CULTURAL CITATIONS */}
        <AboutSourcesSection />

        {/* PRIVACY POLICY & TERMS OF USE */}
        <LegalDocumentsSection onNavigate={onNavigate} />

        {/* OUTRO CALL TO ACTION BANNER */}
        <section className="about-outro-card p-8 sm:p-12 text-center">
          <div className="mx-auto max-w-2xl space-y-4">
            <span className="inline-block rounded-full border border-gold/35 bg-gold-soft px-3 py-1 text-xs font-semibold text-gold uppercase tracking-wider">
              Bắt đầu hành trình
            </span>
            <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              Sẵn Sàng Khám Phá Nét Đẹp Văn Hóa Cùng Chúng Tôi?
            </h2>
            <p className="text-sm leading-relaxed text-muted sm:text-base">
              Mỗi góc nhìn, nén hương hay trang tư liệu là một cơ hội để bạn
              chậm lại một nhịp, lắng nghe chính mình và thấu hiểu chiều sâu
              truyền thống ngàn đời.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate("culture-map")}
                className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-action px-5 py-3 text-sm font-semibold text-on-action shadow-sm transition-colors hover:bg-action-hover cursor-pointer"
              >
                <Landmark className="h-4 w-4" aria-hidden="true" />
                <span>Khám phá Bản đồ Di sản</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href="/sanh"
                className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-accent/30 bg-accent-soft px-5 py-3 text-sm font-semibold text-accent shadow-2xs transition-colors hover:border-accent"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Vào Sảnh Chùa 3D</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigate("ancestor-altar")}
                className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-line bg-surface px-5 py-3 text-sm font-semibold text-ink shadow-2xs transition-colors hover:border-accent/45 hover:text-accent cursor-pointer"
              >
                <Flame className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>Về Bàn thờ Gia Tiên 3D</span>
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
