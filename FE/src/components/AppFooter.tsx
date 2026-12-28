import React, { useEffect, useState } from "react";
import { NavScreen } from "./AppHeader";
import { DailyProverb, loadDailyProverb } from "../data/contentService";
import { ArrowUp } from "lucide-react";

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
    if (onNavigate) {
      onNavigate(screen);
      if (hash) {
        window.setTimeout(() => {
          document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 120);
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="site-footer border-t border-line bg-surface/50 py-10 px-4 mt-12" role="contentinfo">
      <div className="max-w-2xl mx-auto flex flex-col items-center text-center">
        <div className="flex items-center gap-2.5 mb-1.5">
          <span className="brand-mark w-7 h-8 shrink-0">
            <img src="/logo.png" alt="" className="w-full h-full object-contain" />
          </span>
          <div className="text-left">
            <span className="brand-name block text-base font-bold text-ink leading-tight">
              Tin Lắm Tâm Linh
            </span>
            <span className="brand-caption block text-[10px] font-semibold tracking-wider text-accent uppercase">
              Vạn Sự Tùy Duyên
            </span>
          </div>
        </div>

        <p className="text-xs text-muted mt-2 mb-4 max-w-md leading-relaxed">
          Nền tảng chiêm nghiệm và lưu truyền nét đẹp văn hóa tín ngưỡng truyền thống trong không gian số.
        </p>

        {dailyProverb && (
          <div className="mb-5 px-4 py-1.5 rounded-full bg-accent/5 border border-accent/20 inline-flex items-center gap-2">
            <span className="text-[12px] font-serif italic text-accent">
              “{dailyProverb.content}”
            </span>
          </div>
        )}

        <nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-muted mb-5" aria-label="Điều hướng chân trang">
          <button
            type="button"
            onClick={() => goTo("about")}
            className="hover:text-accent transition-colors"
          >
            Về chúng tôi &amp; Nguồn tư liệu
          </button>
          <span className="text-line select-none" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => goTo("about", "privacy-policy")}
            className="hover:text-accent transition-colors"
          >
            Quyền riêng tư
          </button>
          <span className="text-line select-none" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => goTo("about", "terms-of-use")}
            className="hover:text-accent transition-colors"
          >
            Điều khoản
          </button>
          <span className="text-line select-none" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => goTo("membership")}
            className="hover:text-accent transition-colors"
          >
            Gói hội viên
          </button>
          <span className="text-line select-none" aria-hidden="true">·</span>
          <a
            href="/sanh"
            className="hover:text-accent transition-colors"
          >
            Sảnh Chùa 3D
          </a>
          <span className="text-line select-none" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={scrollToTop}
            className="inline-flex items-center gap-1 hover:text-accent transition-colors group cursor-pointer"
            aria-label="Cuộn lên đầu trang"
          >
            <span>Lên đầu trang</span>
            <ArrowUp className="w-3 h-3 transition-transform group-hover:-translate-y-0.5" aria-hidden="true" />
          </button>
        </nav>

        <p className="text-[11px] text-muted/70 leading-normal">
          © {new Date().getFullYear()} Tin Lắm Tâm Linh. Thông tin chiêm nghiệm mang tính tham khảo &amp; bảo tồn di sản văn hóa dân gian.
        </p>
      </div>
    </footer>
  );
};
