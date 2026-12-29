import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../lib/api";

type Status = "NEW" | "REVIEWING" | "CLOSED";

interface Entry {
  id: string;
  organization: string;
  message: string;
  status: Status;
  users?: { email: string };
}

const labels: Record<Status, string> = {
  NEW: "Đã tiếp nhận",
  REVIEWING: "Đang xem xét",
  CLOSED: "Đã đóng",
};

const statusBadgeTone: Record<Status, string> = {
  NEW: "membership-badge--gold",
  REVIEWING: "membership-badge--success",
  CLOSED: "membership-badge--muted",
};

export function PartnershipPanel({ admin = false }: { admin?: boolean }) {
  const [organization, setOrganization] = useState("");
  const [message, setMessage] = useState("");
  const [items, setItems] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageSize = 20;

  const lock = useRef(false);
  const mounted = useRef(false);
  const attempt = useRef<{
    id: string;
    organization: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setItems([]);
    setNotice("");

    const path = admin ? "/partnerships/admin" : "/partnerships";

    void apiRequest<{
      items: Entry[];
      total: number;
      page: number;
      pageSize: number;
    }>(`${path}?page=${page}`)
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        setTotal(result.total);
      })
      .catch(() => {
        if (!active) return;
        setTotal(0);
        setNotice("Chưa tải được đề xuất. Hãy thử tải lại.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [admin, reload, page]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (lock.current) return;

    const cleanOrganization = organization.trim();
    const cleanMessage = message.trim();

    if (!cleanOrganization || cleanMessage.length < 20) {
      setNotice("Điền tên đơn vị và nhu cầu ít nhất 20 ký tự.");
      return;
    }

    if (
      !attempt.current ||
      attempt.current.organization !== cleanOrganization ||
      attempt.current.message !== cleanMessage
    ) {
      attempt.current = {
        id: crypto.randomUUID(),
        organization: cleanOrganization,
        message: cleanMessage,
      };
    }

    lock.current = true;
    setBusy(true);
    setNotice("");

    try {
      await apiRequest("/partnerships", {
        method: "POST",
        body: JSON.stringify({
          requestId: attempt.current.id,
          organization: cleanOrganization,
          message: cleanMessage,
        }),
      });

      if (!mounted.current) return;

      attempt.current = null;
      setMessage("");
      setNotice(
        "Đã tiếp nhận đề xuất. Đây chưa phải xác nhận báo giá hoặc hợp đồng.",
      );
      setPage(1);
      setReload((value) => value + 1);
    } catch (error) {
      if (mounted.current) {
        setNotice(
          error instanceof Error
            ? error.message
            : "Chưa xác nhận được việc gửi.",
        );
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const changeStatus = async (id: string, status: Status) => {
    if (lock.current) return;

    lock.current = true;
    setBusy(true);
    setNotice("");

    try {
      await apiRequest(`/partnerships/admin/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });

      if (mounted.current) {
        setItems((current) =>
          current.map((item) => (item.id === id ? { ...item, status } : item)),
        );
      }
    } catch (error) {
      if (mounted.current) {
        setNotice(
          error instanceof Error
            ? error.message
            : "Chưa cập nhật được trạng thái.",
        );
        setReload((value) => value + 1);
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const inputClass =
    "mt-1.5 block w-full rounded-xl border border-line bg-surface-soft/50 p-3 text-sm text-ink focus:outline-none focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15";

  return (
    <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-ink">
          {admin ? "Đề xuất hợp tác" : "Hợp tác văn hóa và quà tặng"}
        </h2>

        <button
          type="button"
          disabled={loading || busy}
          onClick={() => setReload((value) => value + 1)}
          className="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:border-accent hover:text-accent transition-colors disabled:opacity-50 cursor-pointer !min-h-0 h-9"
        >
          Tải lại danh sách
        </button>
      </div>

      {!admin && (
        <form onSubmit={(event) => void send(event)}>
          <fieldset disabled={busy} className="space-y-4">
            <label className="block text-sm font-semibold text-ink">
              Tên đơn vị
              <input
                required
                maxLength={200}
                value={organization}
                onChange={(event) => setOrganization(event.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block text-sm font-semibold text-ink">
              Nhu cầu hợp tác
              <textarea
                required
                minLength={20}
                maxLength={3000}
                rows={4}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                className={inputClass}
              />
            </label>

            <p className="text-xs text-muted leading-relaxed">
              Nội dung được gửi lên máy chủ để nhóm quản trị xem xét. Nhóm có
              thể dùng email tài khoản để liên hệ nếu cần. Không nhập thông tin
              bí mật hoặc dữ liệu nhạy cảm.
            </p>

            <button
              type="submit"
              className="min-h-11 rounded-xl bg-action px-5 py-2.5 text-sm font-semibold text-on-action hover:bg-action-hover transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
            >
              {busy ? "Đang gửi…" : "Gửi đề xuất"}
            </button>
          </fieldset>
        </form>
      )}

      {notice && (
        <p
          role="status"
          className="rounded-xl border border-line bg-surface-soft/60 px-3.5 py-2.5 text-sm text-ink"
        >
          {notice}
        </p>
      )}

      {loading && (
        <div
          role="status"
          aria-label="Đang tải đề xuất"
          className="space-y-2.5 animate-pulse"
        >
          <div className="h-16 rounded-2xl bg-surface-soft/75" />
          <div className="h-16 rounded-2xl bg-surface-soft/60" />
        </div>
      )}

      {!loading && (
        <p className="text-xs font-medium text-muted">
          {total} đề xuất · Trang {page}
        </p>
      )}

      {!loading && total === 0 && (
        <div className="rounded-2xl border border-dashed border-line bg-surface-soft/40 p-5 text-center text-sm text-muted">
          Chưa có đề xuất để hiển thị.
        </div>
      )}

      {items.length > 0 && (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-2xl border border-line bg-surface-soft/40 p-4 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-ink">
                  {item.organization}
                </h3>
                <span
                  className={`membership-badge ${statusBadgeTone[item.status]}`}
                >
                  {labels[item.status]}
                </span>
              </div>
              {admin && item.users?.email && (
                <p className="text-xs text-muted">{item.users.email}</p>
              )}
              <p className="whitespace-pre-wrap text-sm text-ink/90 leading-relaxed">
                {item.message}
              </p>

              {admin && (
                <select
                  aria-label={`Trạng thái đề xuất ${item.organization}`}
                  value={item.status}
                  disabled={busy || loading}
                  onChange={(event) =>
                    void changeStatus(item.id, event.target.value as Status)
                  }
                  className={inputClass}
                >
                  <option value="NEW">Đã tiếp nhận</option>
                  <option value="REVIEWING">Đang xem xét</option>
                  <option value="CLOSED">Đã đóng</option>
                </select>
              )}
            </li>
          ))}
        </ul>
      )}

      {(page > 1 || page * pageSize < total) && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={loading || busy || page <= 1}
            onClick={() => setPage((value) => value - 1)}
            className="min-h-10 rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink hover:border-accent disabled:opacity-50 cursor-pointer"
          >
            Trang trước
          </button>

          <button
            type="button"
            disabled={loading || busy || page * pageSize >= total}
            onClick={() => setPage((value) => value + 1)}
            className="min-h-10 rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink hover:border-accent disabled:opacity-50 cursor-pointer"
          >
            Trang sau
          </button>
        </div>
      )}
    </section>
  );
}
