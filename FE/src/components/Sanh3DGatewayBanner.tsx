import React from "react";
import { ArrowRight, Compass, Sparkles } from "lucide-react";

interface Sanh3DGatewayBannerProps {
  className?: string;
}

export const Sanh3DGatewayBanner: React.FC<Sanh3DGatewayBannerProps> = ({
  className = "",
}) => {
  return (
    <section
      aria-label="Sảnh Chánh Điện 3D tương tác"
      className={`tltl-hero-banner grid grid-cols-1 lg:grid-cols-12 ${className}`}
    >
      <div className="relative z-10 flex flex-col justify-center p-6 sm:p-8 lg:col-span-7">
        <p className="inline-flex items-center gap-2 text-xs font-semibold text-amber-200/95 mb-2.5">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          <span>Không gian chùa Việt 3D tương tác</span>
        </p>

        <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#fff6e6] leading-snug">
          Bước vào Sảnh Chánh Điện 3D
        </h2>

        <p className="mt-2.5 max-w-xl text-sm sm:text-base leading-relaxed text-[#ece0cc]">
          Dạo bước qua Cổng Tam Quan giữa rừng trúc và hồ sen, thắp nén tâm hương,
          thỉnh đại hồng chung, gõ mõ tĩnh tâm và gieo quẻ xin xăm ngay trên trình duyệt.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <a href="/sanh" className="tltl-btn-primary">
            <span>Qua cổng tam quan</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>

          <a href="/sanh?spawn=hall" className="tltl-btn-secondary-dark">
            <Compass className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span>Vào thẳng chính điện</span>
          </a>
        </div>
      </div>

      <div className="relative aspect-[16/10] lg:aspect-auto lg:min-h-[260px] lg:col-span-5 order-first lg:order-last overflow-hidden">
        <img
          src="/images/sanh-home.jpg"
          alt="Toàn cảnh Cổng Tam Quan chùa Việt giữa rừng trúc"
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover object-[56%_22%]"
        />
        <div className="tltl-sanh-split-scrim" aria-hidden="true" />
      </div>
    </section>
  );
};
