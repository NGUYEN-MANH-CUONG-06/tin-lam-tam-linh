import { FormEvent, useEffect, useRef, useState } from "react";
import { Bell, RefreshCw, Send } from "lucide-react";
import { apiRequest } from "../lib/api";

interface BroadcastRow {
  id: string;
  target_id: string;
  created_at: string;
  details: {
    campaignId?: string;
    audience?: string;
    targetEmail?: string | null;
    recipientCount?: number;
    title?: string;
    message?: string;
  };
  users: {
    full_name: string;
    email: string;
  };
}

interface BroadcastPage {
  items: BroadcastRow[];
  total: number;
  page: number;
  pageSize: number;
}

const audienceLabel: Record<string, string> = {
  ALL_ACTIVE: "Tất cả tài khoản hoạt động",
  ACTIVE_MEMBERS: "Hội viên Tâm An còn hạn",
  TARGET_EMAIL: "Một email cụ thể",
};

export function AdminNotificationsPanel() {
  const [audience, setAudience] = useState<"ALL_ACTIVE" | "ACTIVE_MEMBERS" | "TARGET_EMAIL">("TARGET_EMAIL");
  const [targetEmail, setTargetEmail] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const [history, setHistory] = useState<BroadcastPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const versionRef = useRef(0);

  useEffect(() => {
    const version = ++versionRef.current;
    setLoading(true);
    setError("");
    void apiRequest<BroadcastPage>(`/admin/notifications?page=${page}`)
      .then((result) => {
        if (version === versionRef.current) setHistory(result);
      })
      .catch((cause) => {
        if (version === versionRef.current) {
          setError(cause instanceof Error ? cause.message : "Không thể tải lịch sử thông báo.");
        }
      })
      .finally(() => {
        if (version === versionRef.current) setLoading(false);
      });
    return () => {
      versionRef.current += 1;
    };
  }, [page, reload]);

  const handleSend = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    if (audience !== "TARGET_EMAIL") {
      const label = audienceLabel[audience] ?? audience;
      const confirmed = window.confirm(
        `Gửi thông báo "${title.trim()}" tới nhóm "${label}"? Thao tác này tạo thông báo ngay trong hộp thư người dùng.`,
      );
      if (!confirmed) return;
    }

    setSending(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ recipientCount: number; title: string }>(
        "/admin/notifications/broadcast",
        {
          method: "POST",
          body: JSON.stringify({
            audience,
            ...(audience === "TARGET_EMAIL" ? { targetEmail: targetEmail.trim() } : {}),
            title: title.trim(),
            message: message.trim(),
          }),
        },
      );
      setNotice(`Đã gửi "${result.title}" tới ${result.recipientCount.toLocaleString("vi-VN")} tài khoản.`);
      setTitle("");
      setMessage("");
      if (audience === "TARGET_EMAIL") setTargetEmail("");
      setPage(1);
      setReload((v) => v + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể gửi thông báo.");
    } finally {
      setSending(false);
    }
  };

  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";

  return (
    <section className="space-y-5 text-ink" aria-label="Thông báo hệ thống">
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="flex items-center gap-2">
          <Bell size={18} className="text-amber-600 dark:text-amber-400" />
          <h3 className="text-base font-semibold">Soạn thông báo hệ thống</h3>
        </div>
        <p className="mt-1 text-xs text-muted">
          Thông báo được gửi vào hộp thư trong ứng dụng với mã chống trùng theo chiến dịch và ghi lại trong Nhật ký quản trị.
        </p>

        <form className="mt-4 space-y-3" onSubmit={(e) => void handleSend(e)}>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Đối tượng nhận</span>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as "ALL_ACTIVE" | "ACTIVE_MEMBERS" | "TARGET_EMAIL")}
                className={`${controlClass} w-full`}
              >
                <option value="TARGET_EMAIL">Một email cụ thể</option>
                <option value="ACTIVE_MEMBERS">Hội viên Tâm An còn hạn</option>
                <option value="ALL_ACTIVE">Tất cả tài khoản hoạt động</option>
              </select>
            </label>

            {audience === "TARGET_EMAIL" && (
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Email người nhận</span>
                <input
                  type="email"
                  required
                  value={targetEmail}
                  onChange={(e) => setTargetEmail(e.target.value)}
                  placeholder="nguoi-dung@example.com"
                  className={`${controlClass} w-full`}
                />
              </label>
            )}
          </div>

          <label className="block text-sm">
            <span className="mb-1 block font-medium">Tiêu đề (3–150 ký tự)</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={150}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Lịch bảo trì hệ thống tối nay"
              className={`${controlClass} w-full`}
            />
          </label>

          <label className="block text-sm">
            <span className="mb-1 block font-medium">Nội dung (10–1500 ký tự)</span>
            <textarea
              required
              minLength={10}
              maxLength={1500}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Nội dung rõ ràng, lịch sự, không gây hoang mang…"
              className={`${controlClass} w-full`}
            />
          </label>

          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={sending || title.trim().length < 3 || message.trim().length < 10}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-action px-4 py-2 text-sm font-semibold text-on-action hover:bg-action-hover disabled:opacity-50"
            >
              <Send size={15} /> {sending ? "Đang gửi…" : "Gửi thông báo"}
            </button>
          </div>
        </form>

        {error && (
          <p role="alert" className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
            {notice}
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold">Lịch sử các đợt thông báo đã gửi</h3>
          <button
            type="button"
            disabled={loading}
            onClick={() => setReload((v) => v + 1)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold hover:bg-surface-soft disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Làm mới
          </button>
        </div>

        {loading ? (
          <p role="status" className="mt-4 flex items-center gap-2 text-sm text-muted">
            <RefreshCw size={15} className="animate-spin" /> Đang tải lịch sử…
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {history?.items.map((item) => (
              <li key={item.id} className="rounded-xl border border-line bg-surface-soft/30 p-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-ink">{item.details.title || "Thông báo hệ thống"}</strong>
                  <span className="text-xs text-muted">
                    {new Date(item.created_at).toLocaleString("vi-VN")}
                  </span>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-xs text-muted">
                  {item.details.message}
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">
                  <span>
                    Đối tượng: <strong className="text-ink">{audienceLabel[item.details.audience || ""] ?? item.details.audience}</strong>
                    {item.details.targetEmail ? ` (${item.details.targetEmail})` : ""}
                  </span>
                  <span>
                    Số người nhận: <strong className="text-ink">{item.details.recipientCount ?? 0}</strong>
                  </span>
                  <span>
                    Người gửi: <strong className="text-ink">{item.users.full_name || item.users.email}</strong>
                  </span>
                </div>
              </li>
            ))}
            {history && history.items.length === 0 && (
              <li className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
                Chưa có đợt thông báo hệ thống nào được gửi.
              </li>
            )}
          </ul>
        )}

        {history && history.total > history.pageSize && (
          <div className="mt-4 flex items-center justify-between text-xs text-muted">
            <span>
              Tổng {history.total} đợt · Trang {history.page}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className={controlClass}
                disabled={loading || page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Trang trước
              </button>
              <button
                type="button"
                className={controlClass}
                disabled={loading || page * history.pageSize >= history.total}
                onClick={() => setPage((p) => p + 1)}
              >
                Trang sau
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
