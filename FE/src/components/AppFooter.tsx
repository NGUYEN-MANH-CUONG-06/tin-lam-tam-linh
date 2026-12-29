import React, { useEffect, useState } from "react";
import { ArrowUp, CalendarClock } from "lucide-react";
import { NavScreen } from "./AppHeader";
import { DailyProverb, loadDailyProverb } from "../data/contentService";

interface AppFooterProps {
  onNavigate?: (screen: NavScreen) => void;
  showMembershipBanner?: boolean;
}

export const AppFooter: React.FC<AppFooterProps> = ({ onNavigate }) => {
  const [dailyProverb, setDailyProverb] = useState<DailyProverb | null>(null);

  useEffect(() => {
    let active = true;

    loadDailyProverb()
      .then((result) => {
        if (active) setDailyProverb(result);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const goTo = (screen: NavScreen, hash?: string) => {
    if (!onNavigate) return;
    onNavigate(screen);
    if (hash) {
      let attempts = 0;
      const scrollToTarget = () => {
        const el = document.getElementById(hash);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        attempts += 1;
        if (attempts < 10) {
          window.setTimeout(scrollToTarget, 150);
        }
      };
      window.setTimeout(scrollToTarget, 100);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const practiceLinks: Array<{ label: string; screen?: NavScreen; href?: string }> = [
    { label: "Sảnh Chùa 3D", href: "/sanh" },
    { label: "Xin xăm", screen: "xinxam" },
    { label: "Xin keo", screen: "xinkeo" },
    { label: "Không gian thiền", screen: "zen" },
    { label: "Bàn thờ gia tiên", screen: "ancestor-altar" },
    { label: "Tử vi & Hoàng đạo", screen: "astrology" },
  ];

  const exploreLinks: Array<{ label: string; screen: NavScreen }> = [
    { label: "Văn hóa ba miền", screen: "culture" },
    { label: "Cẩm nang nghi lễ", screen: "rituals" },
    { label: "Lịch văn hóa & Ngày tốt", screen: "calendar" },
    { label: "Gói hội viên & Vật phẩm", screen: "membership" },
  ];

  const legalLinks: Array<{ label: string; screen: NavScreen; hash?: string }> = [
    { label: "Về chúng tôi & Nguồn tư liệu", screen: "about" },
    { label: "Chính sách quyền riêng tư", screen: "about", hash: "privacy-policy" },
    { label: "Điều khoản sử dụng", screen: "about", hash: "terms-of-use" },
  ];

  return (
    <footer className="tltl-footer mt-16" role="contentinfo">
      <div className="tltl-footer__rim" aria-hidden="true" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-12 pb-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12">
          {/* Cột 1: Thương hiệu & Câu ca dao hôm nay */}
          <div className="lg:col-span-4 space-y-4">
            <button
              type="button"
              onClick={() => goTo("today")}
              className="inline-flex items-center gap-3 text-left group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent rounded-lg"
            >
              <span className="brand-mark w-8 h-9 shrink-0">
                <img src="/logo.png" alt="" className="w-full h-full object-contain" />
              </span>
              <span>
                <span className="brand-name block text-lg font-bold leading-tight">
                  Tin Lắm Tâm Linh
                </span>
                <span className="brand-caption block">
                  Vạn Sự Tùy Duyên
                </span>
              </span>
            </button>

            <p className="text-sm text-muted leading-relaxed max-w-sm">
              Không gian chiêm nghiệm, lưu giữ nếp nhà và nét đẹp văn hóa tín ngưỡng Việt Nam trong đời sống số.
            </p>

            {dailyProverb && (
              <blockquote className="tltl-footer__quote">
                <p className="font-serif italic text-sm text-ink leading-relaxed">
                  “{dailyProverb.content}”
                </p>
                <footer className="mt-1.5 text-xs text-muted">
                  Tục ngữ / ca dao hôm nay{dailyProverb.source?.name ? ` · ${dailyProverb.source.name}` : ""}
                </footer>
              </blockquote>
            )}
          </div>

          {/* Cột 2: Không gian thực hành */}
          <nav className="lg:col-span-3" aria-label="Không gian thực hành">
            <h3 className="tltl-footer__heading">Không gian thực hành</h3>
            <ul className="mt-3 space-y-1">
              {practiceLinks.map((item) => (
                <li key={item.label}>
                  {item.href ? (
                    <a href={item.href} className="tltl-footer__link">
                      {item.label}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => item.screen && goTo(item.screen)}
                      className="tltl-footer__link"
                    >
                      {item.label}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          {/* Cột 3: Văn hóa & Đời sống */}
          <nav className="lg:col-span-3" aria-label="Văn hóa và đời sống">
            <h3 className="tltl-footer__heading">Văn hóa &amp; Đời sống</h3>
            <ul className="mt-3 space-y-1">
              {exploreLinks.map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => goTo(item.screen)}
                    className="tltl-footer__link"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {/* Cột 4: Minh bạch & Hỗ trợ */}
          <nav className="lg:col-span-2" aria-label="Minh bạch và pháp lý">
            <h3 className="tltl-footer__heading">Minh bạch</h3>
            <ul className="mt-3 space-y-1">
              {legalLinks.map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => goTo(item.screen, item.hash)}
                    className="tltl-footer__link"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {/* Thanh đáy */}
        <div className="mt-10 pt-6 border-t border-line flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-muted leading-relaxed">
            <p className="font-medium text-ink/90">
              © {new Date().getFullYear()} Tin Lắm Tâm Linh.
            </p>
            <p className="mt-0.5 text-muted">
              Nội dung chiêm nghiệm mang tính tham khảo và gìn giữ di sản văn hóa dân gian, không thay thế tư vấn chuyên môn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-soft/70 px-3 py-1.5 text-xs font-medium text-muted">
              <CalendarClock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Lịch Việt Nam · UTC+7</span>
            </span>
            <button
              type="button"
              onClick={scrollToTop}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-accent/50 hover:text-accent cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              aria-label="Cuộn lên đầu trang"
            >
              <span>Lên đầu trang</span>
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
