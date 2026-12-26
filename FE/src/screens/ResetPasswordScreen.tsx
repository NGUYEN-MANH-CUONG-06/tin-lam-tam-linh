import { parseResetPaste, resetError, validPassword } from "../lib/resetFeedback";
import React, { useState } from "react";
import { KeyRound, ArrowLeft, CheckCircle2 } from "lucide-react";
import { resetPassword } from "../data/authService";
import { CelestialAuthLeft } from "../components/CelestialAuthLeft";
import "../styles/LoginScreen.css";

interface ResetPasswordScreenProps {
  onBackToLogin: () => void;
}

export const ResetPasswordScreen: React.FC<ResetPasswordScreenProps> = ({ onBackToLogin }) => {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const [complete, setComplete] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    if (!email.trim() || email.trim().length > 255 || !/^\d{6}$/.test(code.trim())) {
      setError("Vui lòng nhập email và mã xác minh gồm 6 chữ số.");
      return;
    }
    if (!validPassword(password)) {
      setError("Mật khẩu cần ít nhất 8 ký tự, gồm chữ hoa, chữ thường và chữ số.");
      return;
    }
    if (password !== confirmation) {
      setError("Hai mật khẩu chưa trùng khớp.");
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(email, code, password);
      setPassword("");
      setConfirmation("");
      setCode("");
      setComplete(true);
    } catch (cause) {
      setError(resetError(cause, "save").message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="split-login-viewport flex-col lg:flex-row h-screen min-h-screen lg:h-dvh lg:min-h-dvh">
      <CelestialAuthLeft onBack={onBackToLogin} />
      <div className="split-login-right relative flex flex-col justify-center items-center h-full px-4 sm:px-6 py-4 overflow-y-auto">
        <div className="w-full max-w-[430px] my-auto bg-white/90 dark:bg-[#1a1417]/90 backdrop-blur-xl rounded-3xl p-5 sm:p-6 shadow-[0_20px_50px_-10px_rgba(45,20,10,0.1),0_0_0_1px_rgba(212,175,55,0.22)] border border-amber-900/10 dark:border-amber-400/20 relative z-10 transition-all">
          {/* 4 Góc kim chi hoa văn cổ điển */}
          <div className="absolute top-2.5 left-2.5 w-3.5 h-3.5 border-t-2 border-l-2 border-amber-500/40 rounded-tl-sm pointer-events-none" />
          <div className="absolute top-2.5 right-2.5 w-3.5 h-3.5 border-t-2 border-r-2 border-amber-500/40 rounded-tr-sm pointer-events-none" />
          <div className="absolute bottom-2.5 left-2.5 w-3.5 h-3.5 border-b-2 border-l-2 border-amber-500/40 rounded-bl-sm pointer-events-none" />
          <div className="absolute bottom-2.5 right-2.5 w-3.5 h-3.5 border-b-2 border-r-2 border-amber-500/40 rounded-br-sm pointer-events-none" />

          {/* Tiêu đề trang nhã */}
          <div className="split-form-header mb-3.5">
            <div className="split-form-title-row flex items-center gap-2.5">
              <div 
                className="w-8.5 h-8.5 rounded-xl bg-gradient-to-br from-[#9e2431] via-[#851924] to-[#5a1017] border border-amber-400/80 ring-2 ring-amber-400/30 shadow-[0_3px_10px_rgba(158,36,49,0.38)] flex items-center justify-center shrink-0 select-none"
                title="Triện son Định"
              >
                <span className="font-serif font-black text-amber-100 text-sm tracking-tight leading-none">
                  定
                </span>
              </div>
              <h1 className="font-serif text-[1.45rem] sm:text-[1.65rem] font-bold text-ink tracking-tight leading-tight">
                Đặt mật khẩu mới
              </h1>
            </div>
            <p className="text-xs text-muted mt-1 leading-relaxed">
              Chọn mật khẩu mới để tiếp tục an tâm sử dụng tài khoản.
            </p>
            <div className="flex items-center gap-2 mt-2">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-500/30 to-amber-500/10" />
              <span className="text-amber-600/70 dark:text-amber-400/70 text-[9px]">✤</span>
              <span className="h-px flex-1 bg-gradient-to-l from-transparent via-amber-500/30 to-amber-500/10" />
            </div>
          </div>

          {error && (
            <div role="alert" className="mb-3 p-2.5 rounded-xl bg-danger-soft border border-danger/30 text-xs text-danger flex items-start gap-2 shadow-xs">
              <span className="font-bold leading-none mt-0.5">✕</span>
              <span className="leading-relaxed flex-1">{error}</span>
            </div>
          )}

          {complete ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center shadow-xs">
                <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2.5">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h3 className="font-serif font-bold text-base text-ink mb-1">
                  Mật khẩu đã được cập nhật
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  Đăng nhập lại bằng mật khẩu mới. Các phiên đăng nhập cũ đã được thu hồi an toàn.
                </p>
              </div>
              <button
                type="button"
                onClick={onBackToLogin}
                className="w-full h-11 relative overflow-hidden rounded-xl font-serif font-bold text-sm text-[#fffaf0] tracking-wider shadow-[0_4px_18px_rgba(143,32,43,0.32),0_0_10px_rgba(212,175,55,0.18)] hover:shadow-[0_6px_26px_rgba(143,32,43,0.46),0_0_16px_rgba(212,175,55,0.32)] transition-all duration-300 group cursor-pointer flex items-center justify-center gap-2 border border-amber-300/50 hover:border-amber-200/80 active:scale-[0.99] bg-gradient-to-r from-[#8f202b] via-[#a62432] to-[#781721] hover:from-[#7e1923] hover:via-[#95202c] hover:to-[#68131b]"
              >
                <KeyRound className="w-4 h-4 text-amber-200" />
                <span>ĐĂNG NHẬP NGAY</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label htmlFor="reset-email" className="block text-xs font-semibold text-ink mb-1 tracking-wide">
                  Email tài khoản
                </label>
                <input
                  id="reset-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  disabled={submitting}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email.cua.ban@domain.com"
                  className="w-full h-10.5 px-3.5 rounded-xl border border-stone-300/80 dark:border-stone-700/80 bg-stone-50/60 dark:bg-stone-900/60 text-sm text-ink placeholder:text-stone-400 focus:outline-none focus:ring-3 focus:ring-amber-500/20 focus:border-amber-600 dark:focus:border-amber-400 focus:bg-white dark:focus:bg-stone-900 transition-all shadow-xs"
                />
              </div>

              <div>
                <label htmlFor="reset-code" className="block text-xs font-semibold text-ink mb-1 tracking-wide">
                  Mã xác minh (6 số)
                </label>
                <input
                  id="reset-code"
                  name="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  disabled={submitting}
                  required
                  value={code}
                  onPaste={(event) => {
                    const parsed = parseResetPaste(event.clipboardData.getData("text"));
                    if (parsed === undefined) return;
                    event.preventDefault();
                    if (parsed === null) {
                      setError("Hãy dán một mã gồm 6 chữ số.");
                      return;
                    }
                    setCode(parsed);
                    setError("");
                  }}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                    setError("");
                  }}
                  placeholder="Nhập mã 6 chữ số"
                  className="w-full h-10.5 px-3.5 rounded-xl border border-stone-300/80 dark:border-stone-700/80 bg-stone-50/60 dark:bg-stone-900/60 text-sm text-ink text-center tracking-[0.3em] font-mono font-bold placeholder:text-stone-400 focus:outline-none focus:ring-3 focus:ring-amber-500/20 focus:border-amber-600 dark:focus:border-amber-400 focus:bg-white dark:focus:bg-stone-900 transition-all shadow-xs"
                />
              </div>

              <div>
                <label htmlFor="reset-password" className="block text-xs font-semibold text-ink mb-1 tracking-wide">
                  Mật khẩu mới
                </label>
                <input
                  id="reset-password"
                  name="new-password"
                  type={visible ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  disabled={submitting}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 8 ký tự"
                  className="w-full h-10.5 px-3.5 rounded-xl border border-stone-300/80 dark:border-stone-700/80 bg-stone-50/60 dark:bg-stone-900/60 text-sm text-ink placeholder:text-stone-400 focus:outline-none focus:ring-3 focus:ring-amber-500/20 focus:border-amber-600 dark:focus:border-amber-400 focus:bg-white dark:focus:bg-stone-900 transition-all shadow-xs"
                />
              </div>

              <div>
                <label htmlFor="reset-confirmation" className="block text-xs font-semibold text-ink mb-1 tracking-wide">
                  Nhập lại mật khẩu mới
                </label>
                <input
                  id="reset-confirmation"
                  name="new-password-confirmation"
                  type={visible ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  disabled={submitting}
                  required
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  className="w-full h-10.5 px-3.5 rounded-xl border border-stone-300/80 dark:border-stone-700/80 bg-stone-50/60 dark:bg-stone-900/60 text-sm text-ink placeholder:text-stone-400 focus:outline-none focus:ring-3 focus:ring-amber-500/20 focus:border-amber-600 dark:focus:border-amber-400 focus:bg-white dark:focus:bg-stone-900 transition-all shadow-xs"
                />
              </div>

              <p className="text-[11px] text-muted">
                Dùng ít nhất 8 ký tự, gồm chữ hoa, chữ thường và chữ số.
              </p>

              <label className="flex min-h-10 items-center gap-2 text-ink">
                <input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)} /> Hiện mật khẩu
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 relative overflow-hidden rounded-xl font-serif font-bold text-sm text-[#fffaf0] tracking-wider shadow-[0_4px_18px_rgba(143,32,43,0.32),0_0_10px_rgba(212,175,55,0.18)] hover:shadow-[0_6px_26px_rgba(143,32,43,0.46),0_0_16px_rgba(212,175,55,0.32)] transition-all duration-300 disabled:opacity-60 disabled:cursor-not-allowed group cursor-pointer flex items-center justify-center gap-2 border border-amber-300/50 hover:border-amber-200/80 active:scale-[0.99] bg-gradient-to-r from-[#8f202b] via-[#a62432] to-[#781721] hover:from-[#7e1923] hover:via-[#95202c] hover:to-[#68131b]"
              >
                <span>{submitting ? "Đang lưu…" : "Lưu mật khẩu mới"}</span>
              </button>
            </form>
          )}

          {!complete && (
            <div className="text-center text-xs text-muted mt-3 pt-2.5 border-t border-amber-900/10 dark:border-amber-400/15">
              <button
                type="button"
                onClick={onBackToLogin}
                className="text-[#8f202b] dark:text-[#f18a83] font-semibold hover:underline cursor-pointer inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Trở lại đăng nhập</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
