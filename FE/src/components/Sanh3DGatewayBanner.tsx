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
      className={`relative overflow-hidden rounded-2xl border border-amber-500/35 bg-[#1b110c] text-[#f7eedc] shadow-[0_16px_42px_rgba(24,14,9,0.22)] ${className}`}
    >
      <img
        src="/images/temple_bac_bo.jpg"
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28 mix-blend-luminosity"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#170e0a] via-[#22150f]/92 to-[#170e0a]/80"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/60 to-transparent"
      />

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 p-6 sm:p-8">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-xs font-semibold tracking-wide text-amber-200 mb-3">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>Không gian chùa Việt 3D tương tác</span>
          </div>

          <div className="flex items-center gap-3 mb-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-300/45 bg-[#8f2629] font-serif text-base font-bold text-amber-100 shadow-sm"
            >
              殿
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#fff5e2]">
              Bước vào Sảnh Chánh Điện 3D
            </h2>
          </div>

          <p className="text-sm sm:text-base leading-relaxed text-[#dfd0b8]">
            Thong thả bước qua Cổng Tam Quan giữa rừng trúc và hồ sen cá Koi, tự tay
            thắp nén tâm hương, thỉnh đại hồng chung, gõ mõ tụng kinh và gieo quẻ
            xin xăm ngay trên trình duyệt.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <a
            href="/sanh"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-amber-300/70 bg-gradient-to-r from-[#8f2629] via-[#a52d31] to-[#7a1e21] px-5 py-2.5 text-sm font-semibold text-[#fff8ec] shadow-[0_6px_20px_rgba(143,38,41,0.45)] transition-all hover:brightness-110"
          >
            <span>Bước qua Cổng Tam Quan</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>

          <a
            href="/sanh?spawn=hall"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-amber-300/35 bg-white/6 px-4 py-2.5 text-sm font-medium text-[#f4e6ce] transition-colors hover:border-amber-300/65 hover:bg-white/12"
          >
            <Compass className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span>Vào thẳng Chính Điện</span>
          </a>
        </div>
      </div>
    </section>
  );
};
