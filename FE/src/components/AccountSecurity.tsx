import React, { useState, useRef } from "react";
import { apiRequest, ApiError, getSessionGeneration, isSessionCurrent } from "../lib/api";
import { validPassword } from "../lib/resetFeedback";

export function AccountSecurity({ onComplete }: { onComplete: (changed: boolean) => void }) {
  const [mode, setMode] = useState<"password" | "all" | null>(null);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const changing = mode === "password";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode || lock.current) return;
    const data = new FormData(event.currentTarget);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    if (changing) {
      if (!currentPassword) return setError("Hãy nhập mật khẩu hiện tại.");
      if (!validPassword(newPassword)) return setError("Mật khẩu cần ít nhất 8 ký tự, có chữ hoa, chữ thường và chữ số.");
      if (currentPassword === newPassword) return setError("Mật khẩu mới phải khác mật khẩu hiện tại.");
      if (newPassword !== data.get("confirmation")) return setError("Mật khẩu xác nhận chưa trùng khớp.");
    }
    const generation = getSessionGeneration();
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (changing) {
        await apiRequest("/auth/change-password", {method:"PATCH", body:JSON.stringify({currentPassword, newPassword})});
      } else {
        await apiRequest("/auth/logout-all", {method:"POST"});
      }
      if (isSessionCurrent(generation)) onComplete(changing);
    } catch (cause) {
      if (!isSessionCurrent(generation)) return;
      const status = cause instanceof ApiError ? cause.status : 0;
      if (changing && status === 400) setError("Kiểm tra lại mật khẩu hiện tại. Nếu đăng nhập bằng Google, bạn có thể dùng Quên mật khẩu để đặt mật khẩu.");
      else if ([401,403,409].includes(status)) setError("Phiên không còn hợp lệ hoặc tài khoản bị hạn chế. Vui lòng đăng nhập lại.");
      else if (status === 429) setError("Bạn đã thử quá nhiều lần. Hãy đợi rồi thử lại.");
      else setError("Chưa xác nhận được kết quả. Hãy kiểm tra kết nối và đăng nhập lại để kiểm tra phiên.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const button = "min-h-11 rounded-xl border border-line px-4 py-2 text-sm font-semibold text-accent disabled:opacity-60";
  return <section className="account-security rounded-card border border-line bg-surface p-6 sm:p-8 shadow-xs" aria-labelledby="security-title">
    <h3 id="security-title" className="font-display text-xl font-bold text-ink">Bảo mật tài khoản</h3>
    {!mode ? <div className="mt-4 flex flex-wrap gap-3">
      <button type="button" className={button} onClick={() => setMode("password")}>Đổi mật khẩu</button>
      <button type="button" className={button} onClick={() => setMode("all")}>Đăng xuất tất cả thiết bị</button>
    </div> : <form onSubmit={submit} className="mt-3 max-w-md space-y-4" aria-busy={busy}>
      <p className="text-sm text-muted">{changing ? "Sau khi đổi mật khẩu, bạn cần đăng nhập lại trên tất cả thiết bị." : "Đăng xuất khỏi mọi thiết bị, kể cả trình duyệt này?"}</p>
      {changing && <>
        <p className="text-xs text-muted">Mật khẩu mới cần ít nhất 8 ký tự, có chữ hoa, chữ thường và chữ số.</p>
        {["currentPassword","newPassword","confirmation"].map((name,i) =>
          <label key={name} className="block text-sm font-medium text-ink">
            {["Mật khẩu hiện tại","Mật khẩu mới","Xác nhận mật khẩu mới"][i]}
            <input type={visible ? "text" : "password"} autoFocus={i === 0} name={name} required disabled={busy} autoComplete={i ? "new-password" : "current-password"}
              className="mt-1 block w-full rounded-xl border border-line bg-surface px-3 py-3 text-base text-ink" />
          </label>)}
        <label className="flex min-h-10 items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)} /> Hiện mật khẩu
        </label>
      </>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button disabled={busy} type="submit" className="min-h-11 rounded-xl bg-[#8f202b] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Đang xử lý…" : changing ? "Lưu mật khẩu mới" : "Xác nhận đăng xuất"}</button>
        <button disabled={busy} type="button" className={button} onClick={() => { setMode(null); setVisible(false); setError(""); }}>Hủy</button>
      </div>
    </form>}
  </section>;
}
