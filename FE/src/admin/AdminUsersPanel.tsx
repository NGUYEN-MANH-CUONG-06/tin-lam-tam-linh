import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Copy,
  PenLine,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  User,
  X,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { toast } from "../components/ui/Toast";
import {
  USER_REASON_MAX,
  USER_REASON_MIN,
  formatUserPlanLabel,
  formatUserResultRange,
  formatUserRoleInfo,
  formatUserStatusInfo,
  validateUserStatusReason,
  type AdminUserRole,
  type AdminUserRoleFilter,
  type AdminUserStatus,
  type AdminUserStatusFilter,
} from "./userAdminHelpers";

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
  role: AdminUserRole;
  status: AdminUserStatus;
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

function formatDate(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleString("vi-VN");
}

function renderRoleIcon(role: AdminUserRole) {
  if (role === "ADMIN") return <Shield size={12} aria-hidden="true" />;
  if (role === "EDITOR") return <PenLine size={12} aria-hidden="true" />;
  return <User size={12} aria-hidden="true" />;
}

export function AdminUsersPanel() {
  const [data, setData] = useState<UsersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<AdminUserRoleFilter>("ALL");
  const [statusFilter, setStatusFilter] =
    useState<AdminUserStatusFilter>("ALL");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  const [targetUser, setTargetUser] = useState<AdminUserRow | null>(null);
  const [nextStatus, setNextStatus] = useState<
    "ACTIVE" | "INACTIVE" | "BANNED"
  >("INACTIVE");
  const [reason, setReason] = useState("");
  const [modalError, setModalError] = useState("");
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
      .catch((cause: unknown) => {
        if (version === versionRef.current) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Không thể tải danh sách người dùng.",
          );
        }
      })
      .finally(() => {
        if (version === versionRef.current) setLoading(false);
      });
    return () => {
      versionRef.current += 1;
    };
  }, [page, query, role, statusFilter, reload]);

  const closeStatusModal = useCallback(() => {
    if (saving) return;
    setTargetUser(null);
    setModalError("");
  }, [saving]);

  useEffect(() => {
    if (!targetUser) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        setTargetUser(null);
        setModalError("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [targetUser, saving]);

  const copyText = (value: string, label: string) => {
    if (!value) return;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(value)
        .then(() => {
          toast.success(`Đã sao chép ${label}.`, "Đã sao chép");
        })
        .catch(() => {
          toast.error(`Không thể sao chép ${label}.`, "Sao chép thất bại");
        });
    } else {
      toast.info(`${label}: ${value}`, "Sao chép thủ công");
    }
  };

  const applyStatusFilter = (next: AdminUserStatusFilter) => {
    setStatusFilter(next);
    setPage(1);
    setNotice("");
  };

  const resetFilters = () => {
    setSearchDraft("");
    setQuery("");
    setRole("ALL");
    setStatusFilter("ALL");
    setPage(1);
    setNotice("");
    setReload((v) => v + 1);
  };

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
    setModalError("");
    setNotice("");
  };

  const submitStatusChange = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!targetUser || saving) return;
      const reasonState = validateUserStatusReason(reason);
      if (!reasonState.valid) {
        setModalError(
          `Vui lòng nhập lý do từ ${USER_REASON_MIN} đến ${USER_REASON_MAX} ký tự.`,
        );
        return;
      }
      setSaving(true);
      setModalError("");
      setNotice("");
      try {
        await apiRequest(
          `/admin/users/${encodeURIComponent(targetUser.id)}/status`,
          {
            method: "PATCH",
            body: JSON.stringify({
              status: nextStatus,
              reason: reason.trim(),
            }),
          },
        );
        const nextInfo = formatUserStatusInfo(nextStatus);
        const msg = `Đã cập nhật trạng thái tài khoản ${targetUser.email} sang "${nextInfo.label}".`;
        setNotice(msg);
        toast.success(msg, "Cập nhật thành công");
        setTargetUser(null);
        setReload((v) => v + 1);
      } catch (cause: unknown) {
        const errMsg =
          cause instanceof Error
            ? cause.message
            : "Không thể cập nhật trạng thái tài khoản.";
        setModalError(errMsg);
        toast.error(errMsg, "Không thể cập nhật");
      } finally {
        setSaving(false);
      }
    },
    [targetUser, saving, reason, nextStatus],
  );

  const isInitialLoading = !data && loading;
  const isRefreshing = Boolean(data) && loading;
  const hasFilters =
    role !== "ALL" || statusFilter !== "ALL" || Boolean(query);
  const pageCount = data
    ? Math.max(1, Math.ceil(data.total / Math.max(1, data.pageSize)))
    : 1;
  const totalSummary = data?.summary.total ?? 0;
  const activePct =
    totalSummary > 0
      ? Math.round(((data?.summary.active ?? 0) / totalSummary) * 100)
      : 0;
  const pendingPct =
    totalSummary > 0
      ? Math.round(
          ((data?.summary.pendingVerification ?? 0) / totalSummary) * 100,
        )
      : 0;
  const restrictedTotal =
    (data?.summary.inactive ?? 0) + (data?.summary.banned ?? 0);
  const restrictedPct =
    totalSummary > 0 ? Math.round((restrictedTotal / totalSummary) * 100) : 0;

  const reasonState = validateUserStatusReason(reason);
  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";

  return (
    <section className="admin-users-panel" aria-label="Quản lý người dùng">
      {/* 1. 4-card KPI Deck */}
      <div className="admin-content-deck admin-users-deck">
        {isInitialLoading ? (
          Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="admin-deck-stat-card admin-membership-kpi-skeleton"
              aria-hidden="true"
            >
              <span className="skeleton-line is-sm" />
              <span className="skeleton-line is-lg" />
              <span className="skeleton-line is-bar" />
              <span className="skeleton-line is-sub" />
            </div>
          ))
        ) : data ? (
          <>
            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${statusFilter === "ALL" ? "is-selected" : ""}`}
              onClick={() => applyStatusFilter("ALL")}
              title="Hiển thị toàn bộ tài khoản"
            >
              <span className="deck-eyebrow">TỔNG TÀI KHOẢN</span>
              <div className="deck-main-num">
                <strong>{data.summary.total.toLocaleString("vi-VN")}</strong>
                <small>tài khoản</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: totalSummary > 0 ? "100%" : "0%",
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">Toàn bộ tài khoản hệ thống</span>
            </button>

            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${statusFilter === "ACTIVE" ? "is-selected" : ""}`}
              onClick={() =>
                applyStatusFilter(statusFilter === "ACTIVE" ? "ALL" : "ACTIVE")
              }
              title="Lọc tài khoản đang hoạt động"
            >
              <span className="deck-eyebrow">ĐANG HOẠT ĐỘNG</span>
              <div className="deck-main-num">
                <strong className="admin-alert-kpi-safe">
                  {data.summary.active.toLocaleString("vi-VN")}
                </strong>
                <small>{activePct}%</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${activePct}%`,
                    background: "var(--admin-emerald)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {activePct}% tổng số tài khoản
              </span>
            </button>

            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${statusFilter === "PENDING_EMAIL_VERIFICATION" ? "is-selected" : ""}`}
              onClick={() =>
                applyStatusFilter(
                  statusFilter === "PENDING_EMAIL_VERIFICATION"
                    ? "ALL"
                    : "PENDING_EMAIL_VERIFICATION",
                )
              }
              title="Lọc tài khoản chờ xác minh email"
            >
              <span className="deck-eyebrow">CHỜ XÁC MINH EMAIL</span>
              <div className="deck-main-num">
                <strong className="admin-payment-kpi-gold">
                  {data.summary.pendingVerification.toLocaleString("vi-VN")}
                </strong>
                <small>tài khoản</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${pendingPct}%`,
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">Chưa hoàn tất xác nhận email</span>
            </button>

            <div className="admin-deck-stat-card">
              <span className="deck-eyebrow">TẠM KHÓA / BỊ CẤM</span>
              <div className="deck-main-num">
                <strong
                  className={
                    restrictedTotal > 0 ? "admin-alert-kpi-danger" : ""
                  }
                >
                  {restrictedTotal.toLocaleString("vi-VN")}
                </strong>
                <small>tài khoản</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${restrictedPct}%`,
                    background: "var(--admin-crimson, #b91c1c)",
                  }}
                />
              </div>
              <div className="admin-membership-inline-links">
                <button
                  type="button"
                  className={`admin-inline-link-btn ${statusFilter === "INACTIVE" ? "is-selected" : ""}`}
                  onClick={() =>
                    applyStatusFilter(
                      statusFilter === "INACTIVE" ? "ALL" : "INACTIVE",
                    )
                  }
                >
                  {data.summary.inactive.toLocaleString("vi-VN")} tạm khóa
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className={`admin-inline-link-btn ${statusFilter === "BANNED" ? "is-selected" : ""}`}
                  onClick={() =>
                    applyStatusFilter(
                      statusFilter === "BANNED" ? "ALL" : "BANNED",
                    )
                  }
                >
                  {data.summary.banned.toLocaleString("vi-VN")} bị cấm
                </button>
              </div>
            </div>
          </>
        ) : null}
      </div>

      {/* 2. Main Table Card */}
      <div
        className={`admin-users-card ${isRefreshing ? "is-refreshing" : ""}`}
      >
        <form
          className="flex flex-wrap items-center gap-2.5"
          onSubmit={handleSearch}
        >
          <div className="relative min-w-[230px] flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Tìm theo email hoặc họ tên…"
              aria-label="Tìm người dùng"
              className="w-full pl-9 pr-8"
            />
            {searchDraft && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => {
                  setSearchDraft("");
                  setQuery("");
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            aria-label="Lọc vai trò"
            value={role}
            onChange={(e) => {
              setRole(e.target.value as AdminUserRoleFilter);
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
            onChange={(e) =>
              applyStatusFilter(e.target.value as AdminUserStatusFilter)
            }
            className={controlClass}
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Hoạt động</option>
            <option value="PENDING_EMAIL_VERIFICATION">
              Chờ xác minh email
            </option>
            <option value="INACTIVE">Tạm khóa</option>
            <option value="BANNED">Bị cấm</option>
          </select>

          <button
            type="submit"
            disabled={loading}
            className="admin-primary-button inline-flex min-h-10 items-center gap-1.5"
          >
            <Search size={14} aria-hidden="true" /> Tìm
          </button>

          <button
            type="button"
            disabled={loading}
            aria-label="Làm mới danh sách người dùng"
            title="Làm mới danh sách"
            onClick={() => setReload((v) => v + 1)}
            className={`${controlClass} inline-flex items-center justify-center`}
          >
            <RefreshCw
              size={14}
              className={loading ? "animate-spin" : ""}
              aria-hidden="true"
            />
          </button>
        </form>

        {!isInitialLoading && data && (
          <div className="admin-result-context-bar">
            <div className="admin-result-context-meta">
              <span>
                {formatUserResultRange(
                  data.page,
                  data.pageSize,
                  data.total,
                  data.items.length,
                )}
              </span>
              {role !== "ALL" && (
                <span className="admin-context-pill">
                  Vai trò: {formatUserRoleInfo(role).label}
                </span>
              )}
              {statusFilter !== "ALL" && (
                <span className="admin-context-pill">
                  Trạng thái: {formatUserStatusInfo(statusFilter).label}
                </span>
              )}
              {query && (
                <span className="admin-context-pill">
                  Từ khóa: &ldquo;{query}&rdquo;
                </span>
              )}
            </div>
            {hasFilters && (
              <button
                type="button"
                className="admin-inline-link-btn"
                onClick={resetFilters}
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-danger"
          >
            <span>{error}</span>
            <button
              type="button"
              className="admin-inline-link-btn"
              onClick={() => setReload((v) => v + 1)}
            >
              Thử lại
            </button>
          </div>
        )}

        {notice && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-200"
          >
            <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </p>
        )}

        {isInitialLoading ? (
          <p
            role="status"
            className="mt-6 flex items-center gap-2 text-sm text-muted"
          >
            <RefreshCw size={16} className="animate-spin" /> Đang tải danh sách
            người dùng…
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wider text-muted">
                  <th className="px-3 py-2.5">Thành viên</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Vai trò</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Trạng thái</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Hội viên</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Hoạt động</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">
                    Đăng nhập gần nhất
                  </th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data?.items.map((user) => {
                  const roleInfo = formatUserRoleInfo(user.role);
                  const statusInfo = formatUserStatusInfo(user.status);
                  return (
                    <tr
                      key={user.id}
                      className="align-top hover:bg-surface-soft/50"
                    >
                      <td className="px-3 py-3">
                        <div className="font-semibold text-ink">
                          {user.full_name || "Chưa đặt tên"}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                          <span className="break-all">{user.email}</span>
                          <button
                            type="button"
                            className="admin-membership-copy-btn"
                            title="Sao chép email"
                            aria-label={`Sao chép email ${user.email}`}
                            onClick={() => copyText(user.email, "email")}
                          >
                            <Copy size={11} />
                          </button>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                          <span>Tạo: {formatDate(user.created_at)}</span>
                          {user.email_verified_at ? (
                            <span
                              className="admin-user-verified-tag is-verified"
                              title={`Đã xác minh lúc ${formatDate(user.email_verified_at)}`}
                            >
                              <CheckCircle2 size={10} aria-hidden="true" />
                              Đã xác minh email
                            </span>
                          ) : (
                            <span className="admin-user-verified-tag is-unverified">
                              Chưa xác minh
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <span
                          className={`admin-user-role-pill is-${roleInfo.tone}`}
                        >
                          {renderRoleIcon(user.role)}
                          {roleInfo.label}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        <span
                          className={`admin-user-status-pill is-${statusInfo.tone}`}
                        >
                          {statusInfo.label}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-xs whitespace-nowrap">
                        {user.activeSubscription ? (
                          <div>
                            <div className="font-semibold text-amber-700 dark:text-amber-300">
                              {formatUserPlanLabel(
                                user.activeSubscription.planCode,
                                user.activeSubscription.planName,
                              )}
                            </div>
                            <div className="text-muted">
                              Đến{" "}
                              {new Date(
                                user.activeSubscription.expires_at,
                              ).toLocaleDateString("vi-VN")}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted">Miễn phí</span>
                        )}
                      </td>

                      <td className="px-3 py-3">
                        <div className="admin-user-activity-group">
                          <span
                            className="admin-user-activity-pill"
                            title="Số đơn gói hội viên"
                          >
                            HV: {user.counts.membershipOrders}
                          </span>
                          <span
                            className="admin-user-activity-pill"
                            title="Số đơn vật phẩm số"
                          >
                            VP: {user.counts.digitalOrders}
                          </span>
                          <span
                            className="admin-user-activity-pill"
                            title="Số lượt check-in cảm xúc"
                          >
                            Check-in: {user.counts.moodCheckins}
                          </span>
                        </div>
                      </td>

                      <td className="px-3 py-3 text-xs text-muted whitespace-nowrap">
                        {user.last_login_at
                          ? formatDate(user.last_login_at)
                          : "Chưa đăng nhập"}
                      </td>

                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        {user.role === "ADMIN" ? (
                          <span className="admin-user-protected-pill">
                            Được bảo vệ
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openStatusModal(user)}
                            className="admin-user-action-btn"
                          >
                            Đổi trạng thái
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {data && data.items.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-10 text-center text-sm text-muted"
                    >
                      Không có tài khoản nào khớp bộ lọc hiện tại.
                      {hasFilters && (
                        <div className="mt-2">
                          <button
                            type="button"
                            className="admin-inline-link-btn"
                            onClick={resetFilters}
                          >
                            Đặt lại bộ lọc
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {data && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-muted">
            <span>
              Trang <strong className="text-ink">{data.page}</strong> /{" "}
              <strong className="text-ink">{pageCount}</strong> · Tổng{" "}
              {data.total.toLocaleString("vi-VN")} tài khoản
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
                disabled={loading || page >= pageCount}
                onClick={() => setPage((p) => p + 1)}
              >
                Trang sau
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 3. Status Change Modal */}
      {targetUser && (
        <div
          className="admin-review-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-status-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeStatusModal();
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 text-ink shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  size={20}
                  className="text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <h3
                  id="user-status-modal-title"
                  className="text-lg font-semibold"
                >
                  Cập nhật trạng thái tài khoản
                </h3>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={closeStatusModal}
                aria-label="Đóng hộp thoại"
                className="rounded-lg p-1 text-muted hover:bg-surface-soft"
              >
                <X size={16} />
              </button>
            </div>

            <p className="mt-2 text-sm text-muted">
              Tài khoản:{" "}
              <strong className="text-ink">{targetUser.full_name}</strong> (
              {targetUser.email})
            </p>

            {(nextStatus === "INACTIVE" || nextStatus === "BANNED") && (
              <p className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                Khi đặt sang <strong>Tạm khóa</strong> hoặc{" "}
                <strong>Bị cấm</strong>, toàn bộ phiên đăng nhập hiện tại của
                tài khoản này sẽ bị thu hồi ngay và ghi vào Nhật ký quản trị.
              </p>
            )}

            <form
              className="mt-4 space-y-3"
              onSubmit={(e) => void submitStatusChange(e)}
            >
              {modalError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-sm text-danger"
                >
                  {modalError}
                </p>
              )}

              <label className="block text-sm">
                <span className="mb-1 block font-medium">Trạng thái mới</span>
                <select
                  value={nextStatus}
                  disabled={saving}
                  onChange={(e) =>
                    setNextStatus(
                      e.target.value as "ACTIVE" | "INACTIVE" | "BANNED",
                    )
                  }
                  className={`${controlClass} w-full`}
                >
                  <option value="ACTIVE">Hoạt động (mở khóa)</option>
                  <option value="INACTIVE">Tạm khóa</option>
                  <option value="BANNED">Bị cấm</option>
                </select>
              </label>

              <label className="block text-sm">
                <span className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">Lý do cập nhật</span>
                  <span
                    className={`text-xs font-medium ${
                      reasonState.tooLong
                        ? "text-danger"
                        : reasonState.valid
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-muted"
                    }`}
                  >
                    {reasonState.helperText}
                  </span>
                </span>
                <textarea
                  required
                  minLength={USER_REASON_MIN}
                  maxLength={USER_REASON_MAX}
                  rows={3}
                  disabled={saving}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ghi rõ lý do để lưu vết đối soát…"
                  className="w-full"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeStatusModal}
                  className={controlClass}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving || !reasonState.valid}
                  className="admin-primary-button"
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
