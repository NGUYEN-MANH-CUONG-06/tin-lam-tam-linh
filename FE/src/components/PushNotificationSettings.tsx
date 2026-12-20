import { useEffect, useState } from "react";
import { loadPushKey, enableDevicePush, disableDevicePush } from "../data/pushService";
export function PushNotificationSettings({ enabled }: { enabled: boolean }) {
  const [config, setConfig] = useState<Awaited<ReturnType<typeof loadPushKey>> | null>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setConfig(undefined);
    if (enabled) void loadPushKey().then(
      value => { if (active) setConfig(value); },
      () => { if (active) setConfig(null); }
    );
    return () => { active = false; };
  }, [enabled, retry]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const change = async (enabled: boolean) => {
    if (busy || (enabled && !config?.publicKey)) return;

    setBusy(true);
    setMessage("");

    try {
      
      if (enabled) {
        await enableDevicePush(config!);

        setMessage(
          "Đã đăng ký trình duyệt với máy chủ. Bạn có thể ngừng nhận trên thiết bị này bất cứ lúc nào."
        );
      } else {
        await disableDevicePush();

        setMessage(
          "Đã hoàn tất thao tác ngừng nhận thông báo trên trình duyệt này cho tài khoản hiện tại."
        );
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Chưa hoàn tất thay đổi thông báo. Bạn hãy kiểm tra kết nối rồi thử lại."
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mt-5 border-t border-line pt-5" aria-labelledby="device-reminders-title">
      <h3 id="device-reminders-title" className="font-semibold">Thông báo trên trình duyệt này</h3>
      <p role="status" className="my-2 text-sm text-muted">
        {!enabled ? "Bật Thông báo trên thiết bị ở trên để đăng ký trình duyệt."
          : config === undefined ? "Đang kiểm tra cấu hình thông báo…"
          : config === null ? "Chưa kiểm tra được cấu hình. Hãy thử lại khi có kết nối."
          : !config.publicKey ? "Máy chủ chưa bật tính năng gửi thông báo. Bạn vẫn có thể xem lịch trong ứng dụng."
          : !config.delivery ? "Chưa xác định được trạng thái gửi tự động."
          : !config.delivery.push ? "Bạn có thể đăng ký trình duyệt trước. Máy chủ đang tắt gửi thông báo đẩy tự động."
          : !config.delivery.lunar && !config.delivery.memorial ? "Máy chủ đã bật gửi thông báo đẩy. Lịch nhắc tự động đang tắt."
          : "Chỉ đăng ký trên thiết bị riêng. Bạn có thể ngừng nhận bất cứ lúc nào."}
      </p>
      {enabled && config === null && <button type="button" className="min-h-11 text-accent" onClick={() => setRetry(v => v + 1)}>Kiểm tra lại</button>}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy || !enabled || !config?.publicKey}
          className="min-h-11 rounded-lg border border-line px-4 py-2 disabled:opacity-60"
          onClick={() => void change(true)}
        >
          {busy ? "Đang cập nhật…" : "Đăng ký trình duyệt này"}
        </button>
        <button
          type="button"
          disabled={busy}
          className="min-h-11 rounded-lg border border-line px-4 py-2 disabled:cursor-wait disabled:opacity-60"
          onClick={() => void change(false)}
        >
          {busy ? "Đang cập nhật…" : "Ngừng nhận trên thiết bị"}
        </button>
      </div>
      {message && <p role="status" aria-live="polite" className="mt-3 text-sm">{message}</p>}
    </section>
  );
}
