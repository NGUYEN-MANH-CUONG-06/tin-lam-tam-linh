import React from "react";
import { ArrowRight, FileText, Mail, Shield } from "lucide-react";
import type { NavScreen } from "./AppHeader";

interface LegalDocumentsSectionProps {
  onNavigate?: (screen: NavScreen) => void;
}

export const LegalDocumentsSection: React.FC<LegalDocumentsSectionProps> = ({
  onNavigate,
}) => (
  <section
    aria-label="Chính sách quyền riêng tư và điều khoản sử dụng"
    className="space-y-4"
  >
    <div className="grid gap-6 md:grid-cols-2">
      <article
        id="privacy-policy"
        className="scroll-mt-24 flex flex-col justify-between rounded-3xl border border-line bg-surface p-6 shadow-xs sm:p-7"
      >
        <div>
          <div className="flex items-center gap-2.5 text-accent">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-accent/25 bg-accent-soft">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider">
                Bảo vệ dữ liệu
              </p>
              <h2 className="font-display text-xl font-bold text-ink">
                Chính sách Quyền riêng tư
              </h2>
            </div>
          </div>

          <ul className="mt-4 list-disc space-y-2.5 pl-5 text-xs leading-relaxed text-muted sm:text-sm">
            <li>
              <strong className="text-ink">Dữ liệu thu thập:</strong> Thông tin
              tài khoản (tên, email), tùy chọn giao diện, nội dung bạn chủ động
              lưu (check-in cảm xúc, nhật ký, lời nguyện, lịch giỗ) và lịch sử
              đơn thanh toán.
            </li>
            <li>
              <strong className="text-ink">Bảo mật nội dung riêng tư:</strong>{" "}
              Nhật ký và lời nguyện nhạy cảm được mã hóa theo từng tài khoản
              bằng khóa máy chủ. Phiên đăng nhập sử dụng cookie{" "}
              <code>HttpOnly</code> an toàn.
            </li>
            <li>
              <strong className="text-ink">Không bán dữ liệu:</strong> Chúng tôi
              không bán hoặc trao đổi thông tin cá nhân cho bên thứ ba, và không
              đưa nội dung nhật ký/tâm nguyện của bạn vào sự kiện đo lường hoạt
              động.
            </li>
            <li>
              <strong className="text-ink">Quyền kiểm soát của bạn:</strong> Bạn
              có thể tắt đo lường sản phẩm, xóa toàn bộ nội dung cá nhân hoặc{" "}
              <strong>xóa vĩnh viễn tài khoản</strong> trực tiếp trong mục{" "}
              <em>Cài đặt → Dữ liệu cá nhân &amp; Quyền riêng tư</em>.
            </li>
          </ul>
        </div>

        {onNavigate && (
          <div className="mt-5 pt-4 border-t border-line/60">
            <button
              type="button"
              onClick={() => onNavigate("settings")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline cursor-pointer !min-h-0"
            >
              <span>Mở Cài đặt quyền riêng tư</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </article>

      <article
        id="terms-of-use"
        className="scroll-mt-24 flex flex-col justify-between rounded-3xl border border-line bg-surface p-6 shadow-xs sm:p-7"
      >
        <div>
          <div className="flex items-center gap-2.5 text-accent">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-accent/25 bg-accent-soft">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider">
                Quy ước sử dụng
              </p>
              <h2 className="font-display text-xl font-bold text-ink">
                Điều khoản Sử dụng
              </h2>
            </div>
          </div>

          <ul className="mt-4 list-disc space-y-2.5 pl-5 text-xs leading-relaxed text-muted sm:text-sm">
            <li>
              <strong className="text-ink">Phạm vi tham khảo:</strong> Mọi trải
              nghiệm xin xăm, xin keo, lịch âm, tử vi và luận giải AI chỉ nhằm
              mục đích chiêm nghiệm văn hóa và tự suy ngẫm; không thay thế tư
              vấn y tế, tâm lý, pháp lý hoặc tài chính.
            </li>
            <li>
              <strong className="text-ink">Hội viên &amp; Thanh toán:</strong>{" "}
              Các tính năng cơ bản miễn phí. Gói Hội viên Tâm An và vật phẩm số
              được gia hạn thủ công qua cổng SePay,{" "}
              <em>không tự động trừ tiền</em>. Quyền lợi chỉ kích hoạt sau khi
              máy chủ xác nhận thanh toán thành công.
            </li>
            <li>
              <strong className="text-ink">
                Đối soát &amp; Hỗ trợ hoàn tiền:
              </strong>{" "}
              Nếu phát sinh lỗi xác nhận, trùng giao dịch hoặc thanh toán nhầm,
              hãy giữ mã đơn và thời điểm giao dịch rồi gửi qua email{" "}
              <a
                className="font-semibold text-accent underline"
                href="mailto:hotro@tinlamtamlinh.vn"
              >
                hotro@tinlamtamlinh.vn
              </a>{" "}
              để được đối soát và hỗ trợ xử lý. Tuyệt đối không chia sẻ mật khẩu
              hoặc OTP ngân hàng.
            </li>
            <li>
              <strong className="text-ink">An toàn cộng đồng:</strong> Nghiêm
              cấm lạm dụng API, phát tán mã độc, hoặc sử dụng nền tảng cho hành
              vi vi phạm pháp luật/lừa đảo mê tín. Tài khoản vi phạm có thể bị
              tạm khóa hoặc chấm dứt truy cập có lưu vết kiểm toán.
            </li>
          </ul>
        </div>

        {onNavigate && (
          <div className="mt-5 pt-4 border-t border-line/60">
            <button
              type="button"
              onClick={() => onNavigate("membership")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline cursor-pointer !min-h-0"
            >
              <span>Xem Gói hội viên &amp; Quyền lợi</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </article>
    </div>

    {/* Dedicated Support & Reconciliation Bar */}
    <div className="about-support-bar">
      <div className="flex items-start gap-3 min-w-0">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/25 bg-surface text-accent">
          <Mail className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h3 className="font-display text-sm sm:text-base font-bold text-ink">
            Hỗ trợ &amp; Đối soát giao dịch minh bạch
          </h3>
          <p className="text-xs text-muted leading-relaxed">
            Gửi mã đơn hàng hoặc góp ý nội dung về email hỗ trợ chính thức —
            không bao giờ gửi mật khẩu hay mã OTP ngân hàng.
          </p>
        </div>
      </div>

      <a
        href="mailto:hotro@tinlamtamlinh.vn"
        className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-action px-4 py-2.5 text-xs font-semibold text-on-action hover:bg-action-hover transition-colors shadow-2xs self-start sm:self-center"
      >
        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
        <span>hotro@tinlamtamlinh.vn</span>
      </a>
    </div>
  </section>
);
