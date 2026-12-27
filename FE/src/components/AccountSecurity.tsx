import React, { useState, useRef } from "react";
import { apiRequest, ApiError, getSessionGeneration, isSessionCurrent } from "../lib/api";
import { validPassword } from "../lib/resetFeedback";

export function AccountSecurity({ onComplete }: { onComplete: (changed: boolean) => void }) {
  const [mode, setMode] = useState<"password" | "all" | null>(null);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState("");
  const [invalidField, setInvalidField] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const changing = mode === "password";

  const openedSession = useRef<number | null>(null);
  function openAction(action: "password" | "all") {
    openedSession.current = getSessionGeneration();
    setMode(action);
  }
  function cancelAction() {
    if (lock.current) return;
    openedSession.current = null;
    setMode(null);
    setVisible("");
    setInvalidField("");
    setError("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode || lock.current) return;
    const generation = openedSession.current;
    if (generation === null || !isSessionCurrent(generation)) {
      setVisible("");
      setInvalidField("");
      setError("Phiên đăng nhập đã thay đổi. Hãy hủy thao tác và kiểm tra lại tài khoản.");
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    setVisible("");
    const rejectField = (field: string, message: string) => {
      setInvalidField(field);
      setError(message);
      const input = form.elements.namedItem(field);
      if (input instanceof HTMLInputElement) input.focus();
    };
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    if (changing) {
      if (!currentPassword) return rejectField("currentPassword", "Hãy nhập mật khẩu hiện tại.");
      if (!validPassword(newPassword)) return rejectField("newPassword", "Mật khẩu cần ít nhất 8 ký tự, có chữ hoa A–Z, chữ thường a–z và số 0–9.");
      if (currentPassword === newPassword) return rejectField("newPassword", "Mật khẩu mới phải khác mật khẩu hiện tại.");
      if (newPassword !== data.get("confirmation")) return rejectField("confirmation", "Mật khẩu xác nhận chưa trùng khớp.");
    }
    lock.current = true;
    setInvalidField("");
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
      if (changing && status === 400) setError("Hãy kiểm tra mật khẩu hiện tại và chọn mật khẩu mới khác mật khẩu cũ.");
      else if ([401,403,409].includes(status)) setError("Phiên không còn hợp lệ hoặc tài khoản bị hạn chế. Vui lòng đăng nhập lại.");
      else if (status === 429) setError("Bạn đã thử quá nhiều lần. Hãy đợi rồi thử lại.");
      else if (!changing) setError("Chưa xác nhận được việc đăng xuất trên tất cả thiết bị. Hãy kiểm tra kết nối và thử lại.");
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
      <button type="button" className={button} onClick={() => openAction("password")}>Đổi mật khẩu</button>
      <button type="button" className={button} onClick={() => openAction("all")}>Đăng xuất tất cả thiết bị</button>
    </div> : <form onSubmit={submit} aria-describedby="security-notice"
      onKeyDown={event => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing && !lock.current) {
          event.preventDefault();
          cancelAction();
        }
      }} className="mt-3 max-w-md space-y-4" aria-busy={busy}>
      <p id="security-notice" role="status" className="text-sm text-muted">{changing ? "Sau khi đổi mật khẩu, bạn cần đăng nhập lại trên tất cả thiết bị." : "Bạn sẽ đăng xuất trên tất cả thiết bị, kể cả trình duyệt này. Hãy lưu công việc đang làm trước khi xác nhận."}</p>
      {changing && <>
        <p id="password-rules" className="text-sm text-muted">Mật khẩu mới cần ít nhất 8 ký tự, gồm chữ hoa A–Z, chữ thường a–z và số 0–9.</p>
        {["currentPassword","newPassword","confirmation"].map((name,i) => {
          const label = ["Mật khẩu hiện tại","Mật khẩu mới","Xác nhận mật khẩu mới"][i];
          const shown = visible === name;
          const invalid = invalidField === name;
          return <div key={name}>
            <label htmlFor={name} className="block text-sm font-medium text-ink">{label}</label>
            <div className="mt-1 flex items-center gap-1">
              <input id={name} type={shown ? "text" : "password"} autoFocus={i === 0}
                name={name} required disabled={busy} autoComplete={i ? "new-password" : "current-password"}
                autoCapitalize="none" spellCheck={false} aria-invalid={invalid}
                aria-describedby={invalid ? "security-error" : i === 1 ? "password-rules" : undefined}
                onChange={() => {
                  if (!invalidField || invalid || (name === "newPassword" && invalidField === "confirmation")) {
                    setInvalidField("");
                    setError("");
                  }
                }}
                className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-3 text-base text-ink" />
              <button type="button" disabled={busy} aria-controls={name}
                aria-label={`${shown ? "Ẩn" : "Hiện"} ${label.toLowerCase()}`}
                className="min-h-11 min-w-12 px-1 text-sm font-semibold text-accent"
                onClick={() => setVisible(shown ? "" : name)}>
                {shown ? "Ẩn" : "Hiện"}
              </button>
            </div>
          </div>;
        })}
      </>}
      {error && <p id="security-error" role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button disabled={busy} type="submit" className="min-h-11 rounded-xl bg-[#8f202b] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Đang xử lý…" : changing ? "Lưu mật khẩu mới" : "Đăng xuất tất cả thiết bị"}</button>
        <button disabled={busy} type="button" className={button} autoFocus={!changing} onClick={cancelAction}>Hủy</button>
      </div>
    </form>}
  </section>;
}
