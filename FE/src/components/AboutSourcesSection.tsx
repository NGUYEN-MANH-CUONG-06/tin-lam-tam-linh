import {
  ShieldCheck,
  Landmark,
  Compass,
  BookOpen,
  ExternalLink,
  CheckCircle2,
  Box,
} from "lucide-react";

interface SourceItem {
  title: string;
  subtitle?: string;
  note: string;
  href?: string;
}

interface SourceCategory {
  category: string;
  icon: typeof Landmark;
  badge: string;
  items: SourceItem[];
}

const ACADEMIC_SOURCE_CATEGORIES: SourceCategory[] = [
  {
    category: "Di sản & Cơ quan quản lý văn hóa",
    icon: Landmark,
    badge: "Chính thống",
    items: [
      {
        title: "Cục Di sản văn hóa",
        subtitle: "Bộ Văn hóa, Thể thao và Du lịch",
        note: "Danh mục di sản văn hóa phi vật thể quốc gia · Chuẩn hóa tên gọi và xuất xứ lễ tục truyền thống.",
        href: "https://dsvh.gov.vn/danh-muc-di-san-van-hoa-phi-vat-the-quoc-gia-1789",
      },
      {
        title: "Viện Văn hóa Nghệ thuật Quốc gia (VICAS)",
        subtitle: "Nghiên cứu văn hóa dân gian Việt Nam",
        note: "Tư liệu khảo cứu về tín ngưỡng thờ Mẫu, nghi lễ nếp nhà và phong tục sóc vọng ba miền.",
        href: "https://vicas.org.vn/",
      },
      {
        title: "Hồ sơ Di sản UNESCO Việt Nam",
        subtitle: "Công ước Bảo vệ Di sản Phi vật thể",
        note: "Đối chiếu hồ sơ tín ngưỡng thờ cúng Hùng Vương, Hát Xoan, Đờn ca tài tử và Thực hành Then.",
        href: "https://dsvh.gov.vn/di-san-van-hoa-duoc-unesco-ghi-danh-1790",
      },
    ],
  },
  {
    category: "Lịch pháp & Tiết khí thiên văn",
    icon: Compass,
    badge: "Tính toán thiên văn",
    items: [
      {
        title: "Thuật toán Lịch âm Việt Nam UTC+7",
        subtitle: "Tác giả: Hồ Ngọc Đức",
        note: "Thuật toán quy đổi can chi, tháng nhuận và ngày sóc vọng chuẩn theo múi giờ Việt Nam.",
      },
      {
        title: "Đài Thiên văn Hong Kong (HKO)",
        subtitle: "24 Solar Terms Database",
        note: "Tọa độ kinh độ mặt trời đối chiếu 24 tiết khí trong năm.",
        href: "https://www.hko.gov.hk/en/gts/time/24solarterms.htm",
      },
      {
        title: "Quy tắc 12 sao Hoàng đạo & Hắc đạo",
        subtitle: "Lịch pháp dân gian tham khảo",
        note: "Đối chiếu quy tắc Thanh Long Hoàng Đạo và chu kỳ trực nhật 12 thần sát.",
        href: "https://amlichvn.net/kien-thuc/ngay-hoang-dao-hac-dao/",
      },
    ],
  },
  {
    category: "Thư tịch cổ & Thẻ xăm nguyên bản",
    icon: BookOpen,
    badge: "Khảo dị văn bản",
    items: [
      {
        title: "Chinese Temples Committee (Hồng Kông)",
        subtitle: "Tư liệu 100 thẻ Quan Âm linh cảm",
        note: "Đối chiếu văn bản nguyên tác chữ Hán, thơ quẻ và điển cố tích truyện.",
        href: "https://www.ctc.org.hk/chim/觀音籤-第一籤/",
      },
      {
        title: "Wikisource · Quan Thánh Đế Quân Linh Xăm",
        subtitle: "Bản khắc cổ đối chiếu",
        note: "Khảo dị câu từ quẻ Quan Thánh để giữ vẹn nguyên tinh thần hướng thiện nguyên bản.",
        href: "https://zh.wikisource.org/w/index.php?title=關聖帝君靈籤&oldid=2428837",
      },
      {
        title: "Kho tàng Văn học Dân gian Việt Nam",
        subtitle: "Ca dao, Tục ngữ & Điển tích nếp nhà",
        note: "Tuyển tập ca dao tục ngữ thuần Việt đối chiếu theo nguồn nghiên cứu văn học dân gian.",
        href: "https://cadao.me/",
      },
    ],
  },
];

const ASSET_CREDITS: SourceItem[] = [
  {
    title: "Mô hình đĩa xôi gấc hoa bốn cánh",
    subtitle: "Tạo bằng Meshy AI · Ghi công theo CC BY 4.0",
    note: "Mô hình do Tin Lắm Tâm Linh tạo từ ảnh tham chiếu với Meshy 6 Lite và điều chỉnh màu sắc, tối ưu hiển thị cho nền tảng web.",
    href: "https://creativecommons.org/licenses/by/4.0/",
  },
];

export function AboutSourcesSection() {
  return (
    <section
      aria-labelledby="about-sources-heading"
      className="about-sources-section rounded-3xl border border-line bg-surface p-6 sm:p-8 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-6">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-accent-soft border border-accent/25 flex items-center justify-center text-accent shrink-0 shadow-2xs">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <span className="text-[11px] font-bold tracking-widest uppercase text-accent">
              Tiêu chuẩn học thuật &amp; Trách nhiệm di sản
            </span>
            <h2
              id="about-sources-heading"
              className="scroll-mt-24 font-display text-xl sm:text-2xl font-bold text-ink mt-0.5"
            >
              Minh bạch nguồn tư liệu
            </h2>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 self-start sm:self-center px-3 py-1.5 rounded-full text-xs font-semibold text-success bg-success-soft border border-success/25 shadow-2xs">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Đã kiểm chứng nguồn gốc</span>
        </div>
      </div>

      <p className="mt-4 text-sm sm:text-base text-muted leading-relaxed max-w-3xl">
        Tin Lắm Tâm Linh tuyệt đối không thêu dệt, phóng đại hoặc đưa ra các suy
        diễn mê tín dị đoan. Mọi thuật toán lịch pháp, ý nghĩa can chi, phong
        tục sóc vọng và văn bản thơ quẻ đều được đối chiếu cẩn trọng với tư liệu
        di sản, cơ sở thiên văn học và văn bản học truyền thống.
      </p>

      {/* Balanced 3-Column Academic Sources Grid */}
      <div className="mt-7 grid gap-5 md:grid-cols-3 items-stretch">
        {ACADEMIC_SOURCE_CATEGORIES.map(
          ({ category, icon: Icon, badge, items }) => (
            <div
              key={category}
              className="flex flex-col rounded-2xl border border-line bg-surface-soft/45 p-5 transition-all hover:border-accent/40 hover:bg-surface-soft/75 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2 mb-4">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold text-ink leading-snug">
                    {category}
                  </h3>
                </div>
                <span className="shrink-0 text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-surface border border-line text-muted whitespace-nowrap">
                  {badge}
                </span>
              </div>

              <div className="flex flex-col gap-3 flex-1 justify-between">
                {items.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl bg-surface border border-line/70 p-3.5 text-xs leading-normal hover:border-accent/30 transition-colors shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-ink text-xs sm:text-[13px]">
                        {item.title}
                      </span>
                      {item.href && (
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-muted hover:text-accent shrink-0 p-0.5 transition-colors"
                          aria-label={`Mở liên kết tham khảo: ${item.title}`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                    {item.subtitle && (
                      <span className="block text-[11px] text-accent font-semibold mt-1">
                        {item.subtitle}
                      </span>
                    )}
                    <p className="text-muted text-[11px] mt-1.5 leading-relaxed">
                      {item.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ),
        )}
      </div>

      {/* Full-width 3D Asset Attribution Band (no orphan grid cell) */}
      <div className="about-credit-band">
        <div className="flex items-start gap-3 min-w-0">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-gold/30 bg-gold-soft text-gold">
            <Box className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-bold text-ink">
                Ghi công tài sản mô hình 3D
              </h3>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-surface border border-line text-muted">
                CC BY 4.0
              </span>
            </div>
            {ASSET_CREDITS.map((credit) => (
              <p key={credit.title} className="text-xs text-muted leading-relaxed">
                <strong className="font-semibold text-ink">{credit.title}:</strong>{" "}
                {credit.note}
              </p>
            ))}
          </div>
        </div>

        {ASSET_CREDITS[0]?.href && (
          <a
            href={ASSET_CREDITS[0].href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:border-accent hover:text-accent transition-colors self-start md:self-center"
          >
            <span>Giấy phép CC BY 4.0</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
      </div>

      <div className="mt-5 pt-4 border-t border-line/60 text-xs text-muted leading-relaxed">
        <p>
          * Mỗi tư liệu đều được thẩm định và đối chiếu cẩn trọng cho từng trải
          nghiệm trên nền tảng. Các dị bản văn hóa vùng miền luôn được ghi nhận
          với tinh thần tôn trọng sâu sắc tính đa dạng của di sản dân tộc.
        </p>
      </div>
    </section>
  );
}
