import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, Search, ShieldAlert, UsersRound, X } from "lucide-react";
import { apiRequest } from "../lib/api";

interface UserSubscription {
  id: string;
  expires_at: string;
  planCode: string | null;
  planName: string | null;
}

interface AdminUserRow {
  id: string;
  full_name: string;
  email: string;
  role: "USER" | "EDITOR" | "ADMIN";
  status: "ACTIVE" | "PENDING_EMAIL_VERIFICATION" | "INACTIVE" | "BANNED";
  email_verified_at: string | null;
  last_login_at: string | null;
  created_at: string;
  activeSubscription: UserSubscription | null;
  counts: {
    membershipOrders: number;
    digitalOrders: number;
    moodCheckins: number;
  };
}

interface UsersResponse {
  items: AdminUserRow[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    total: number;
    active: number;
    pendingVerification: number;
    inactive: number;
    banned: number;
  };
}

const statusLabel: Record<string, string> = {
  ACTIVE: "Hoạt động",
  PENDING_EMAIL_VERIFICATION: "Chờ xác minh email",
  INACTIVE: "Tạm khóa",
  BANNED: "Bị cấm",
};

const statusClass: Record<string, string> = {
  ACTIVE: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  PENDING_EMAIL_VERIFICATION: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  INACTIVE: "border-stone-500/30 bg-stone-500/10 text-muted",
  BANNED: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

const roleLabel: Record<string, string> = {
  USER: "Người dùng",
  EDITOR: "Biên tập viên",
  ADMIN: "Quản trị viên",
};

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString("vi-VN") : "—";
}

export function AdminUsersPanel() {
  const [data, setData] = useState<UsersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  const [targetUser, setTargetUser] = useState<AdminUserRow | null>(null);
  const [nextStatus, setNextStatus] = useState<"ACTIVE" | "INACTIVE" | "BANNED">("INACTIVE");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const versionRef = useRef(0);

  useEffect(() => {
    const version = ++versionRef.current;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      page: String(page),
      q: query,
      role,
      status: statusFilter,
    });
    void apiRequest<UsersResponse>(`/admin/users?${params}`)
      .then((result) => {
        if (version === versionRef.current) setData(result);
      })
      .catch((cause) => {
        if (version === versionRef.current) {
          setError(cause instanceof Error ? cause.message : "Không thể tải danh sách người dùng.");
        }
      })
      .finally(() => {
        if (version === versionRef.current) setLoading(false);
      });
    return () => {
      versionRef.current += 1;
    };
  }, [page, query, role, statusFilter, reload]);

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setQuery(searchDraft.trim());
    setReload((v) => v + 1);
  };

  const openStatusModal = (user: AdminUserRow) => {
    setTargetUser(user);
    setNextStatus(user.status === "ACTIVE" ? "INACTIVE" : "ACTIVE");
    setReason("");
    setError("");
    setNotice("");
  };

  const submitStatusChange = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!targetUser || saving) return;
      const trimmed = reason.trim();
      if (trimmed.length < 8) {
        setError("Vui lòng nhập lý do tối thiểu 8 ký tự.");
        return;
      }
      setSaving(true);
      setError("");
      setNotice("");
      try {
        await apiRequest(`/admin/users/${encodeURIComponent(targetUser.id)}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus, reason: trimmed }),
        });
        setNotice(`Đã cập nhật trạng thái tài khoản ${targetUser.email} sang "${statusLabel[nextStatus]}".`);
        setTargetUser(null);
        setReload((v) => v + 1);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Không thể cập nhật trạng thái tài khoản.");
      } finally {
        setSaving(false);
      }
    },
    [targetUser, saving, reason, nextStatus],
  );

  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";

  return (
    <section className="space-y-5 text-ink" aria-label="Quản lý người dùng">
      {data && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <span className="text-xs text-muted">Tổng tài khoản</span>
            <p className="mt-1 text-2xl font-bold">{data.summary.total.toLocaleString("vi-VN")}</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <span className="text-xs text-muted">Đang hoạt động</span>
            <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
              {data.summary.active.toLocaleString("vi-VN")}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <span className="text-xs text-muted">Chờ xác minh email</span>
            <p className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300">
              {data.summary.pendingVerification.toLocaleString("vi-VN")}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <span className="text-xs text-muted">Tạm khóa / Bị cấm</span>
            <p className="mt-1 text-2xl font-bold text-rose-700 dark:text-rose-300">
              {(data.summary.inactive + data.summary.banned).toLocaleString("vi-VN")}
            </p>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-line bg-surface p-4">
        <form className="flex flex-wrap items-center gap-3" onSubmit={handleSearch}>
          <div className="relative min-w-[220px] flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Tìm theo email hoặc họ tên…"
              aria-label="Tìm người dùng"
              className={`${controlClass} w-full pl-9`}
            />
          </div>
          <select
            aria-label="Lọc vai trò"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            className={controlClass}
          >
            <option value="ALL">Tất cả vai trò</option>
            <option value="USER">Người dùng</option>
            <option value="EDITOR">Biên tập viên</option>
            <option value="ADMIN">Quản trị viên</option>
          </select>
          <select
            aria-label="Lọc trạng thái"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className={controlClass}
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Hoạt động</option>
            <option value="PENDING_EMAIL_VERIFICATION">Chờ xác minh email</option>
            <option value="INACTIVE">Tạm khóa</option>
            <option value="BANNED">Bị cấm</option>
          </select>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-action px-4 py-2 text-sm font-semibold text-on-action hover:bg-action-hover disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Tìm / tải lại
          </button>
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

        {loading ? (
          <p role="status" className="mt-6 flex items-center gap-2 text-sm text-muted">
            <RefreshCw size={16} className="animate-spin" /> Đang tải danh sách người dùng…
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wider text-muted">
                  <th className="px-3 py-2.5">Thành viên</th>
                  <th className="px-3 py-2.5">Vai trò</th>
                  <th className="px-3 py-2.5">Trạng thái</th>
                  <th className="px-3 py-2.5">Hội viên</th>
                  <th className="px-3 py-2.5">Hoạt động</th>
                  <th className="px-3 py-2.5">Đăng nhập gần nhất</th>
                  <th className="px-3 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data?.items.map((user) => (
                  <tr key={user.id} className="align-top hover:bg-surface-soft/50">
                    <td className="px-3 py-3">
                      <div className="font-semibold text-ink">{user.full_name || "Chưa đặt tên"}</div>
                      <div className="break-all text-xs text-muted">{user.email}</div>
                      <div className="mt-0.5 text-[11px] text-muted">
                        Tạo: {formatDate(user.created_at)}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-0.5 text-xs font-medium">
                        <UsersRound size={12} /> {roleLabel[user.role] ?? user.role}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusClass[user.status] ?? "border-line text-muted"}`}>
                        {statusLabel[user.status] ?? user.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {user.activeSubscription ? (
                        <div>
                          <div className="font-semibold text-amber-700 dark:text-amber-300">
                            {user.activeSubscription.planName ?? user.activeSubscription.planCode}
                          </div>
                          <div className="text-muted">
                            Đến {new Date(user.activeSubscription.expires_at).toLocaleDateString("vi-VN")}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted">Miễn phí</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">
                      <div>Đơn HV: {user.counts.membershipOrders} · Vật phẩm: {user.counts.digitalOrders}</div>
                      <div>Check-in: {user.counts.moodCheckins}</div>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">
                      {formatDate(user.last_login_at)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {user.role === "ADMIN" ? (
                        <span className="text-xs text-muted">Được bảo vệ</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openStatusModal(user)}
                          className="min-h-9 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold hover:bg-surface-soft"
                        >
                          Đổi trạng thái
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {data && data.items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-sm text-muted">
                      Không có tài khoản nào khớp bộ lọc.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {data && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
            <span>
              Tổng {data.total.toLocaleString("vi-VN")} tài khoản · Trang {data.page}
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
                disabled={loading || page * data.pageSize >= data.total}
                onClick={() => setPage((p) => p + 1)}
              >
                Trang sau
              </button>
            </div>
          </div>
        )}
      </div>

      {targetUser && (
        <div className="admin-review-overlay" role="dialog" aria-modal="true" aria-labelledby="user-status-modal-title">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 text-ink shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert size={20} className="text-amber-600 dark:text-amber-400" />
                <h3 id="user-status-modal-title" className="text-lg font-semibold">
                  Cập nhật trạng thái tài khoản
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTargetUser(null)}
                aria-label="Đóng hộp thoại"
                className="rounded-lg p-1 text-muted hover:bg-surface-soft"
              >
                <X size={16} />
              </button>
            </div>

            <p className="mt-2 text-sm text-muted">
              Tài khoản: <strong className="text-ink">{targetUser.full_name}</strong> ({targetUser.email})
            </p>
            <p className="mt-1 text-xs text-muted">
              Khi đặt sang Tạm khóa hoặc Bị cấm, toàn bộ phiên đăng nhập hiện tại của tài khoản này sẽ bị thu hồi ngay và ghi vào Nhật ký quản trị.
            </p>

            <form className="mt-4 space-y-3" onSubmit={(e) => void submitStatusChange(e)}>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Trạng thái mới</span>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as "ACTIVE" | "INACTIVE" | "BANNED")}
                  className={`${controlClass} w-full`}
                >
                  <option value="ACTIVE">Hoạt động (mở khóa)</option>
                  <option value="INACTIVE">Tạm khóa</option>
                  <option value="BANNED">Bị cấm</option>
                </select>
              </label>

              <label className="block text-sm">
                <span className="mb-1 block font-medium">Lý do (tối thiểu 8 ký tự)</span>
                <textarea
                  required
                  minLength={8}
                  maxLength={500}
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ghi rõ lý do để lưu vết đối soát…"
                  className={`${controlClass} w-full`}
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setTargetUser(null)}
                  className={controlClass}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving || reason.trim().length < 8}
                  className="min-h-10 rounded-lg bg-action px-4 py-2 text-sm font-semibold text-on-action hover:bg-action-hover disabled:opacity-50"
                >
                  {saving ? "Đang lưu…" : "Xác nhận cập nhật"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
