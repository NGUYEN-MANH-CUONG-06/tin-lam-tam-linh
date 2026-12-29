import { FormEvent, useEffect, useRef, useState } from "react";
import {
  CalendarPlus,
  CheckCircle2,
  Copy,
  Crown,
  Filter,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { toast } from "../components/ui/Toast";
import {
  defaultDaysForPlan,
  formatMembershipPlanName,
  formatMembershipProvider,
  formatMembershipResultRange,
  getMembershipRemainingBadge,
  getMembershipStatusFilterLabel,
  shouldSyncDaysOnPlanChange,
  type MembershipPlanCode,
  type MembershipStatusCode,
} from "./membershipAdminHelpers";

interface MembershipRow {
  id: string;
  user_id: string;
  status: MembershipStatusCode;
  started_at: string;
  expires_at: string | null;
  cancelled_at: string | null;
  provider: string | null;
  provider_subscription_id: string | null;
  isCurrentlyActive: boolean;
  users: {
    id: string;
    full_name: string;
    email: string;
    status: string;
  };
  membership_plans: {
    id: string;
    code: string;
    name: string;
  };
}

interface MembershipsResponse {
  items: MembershipRow[];
  total: number;
  page: number;
  pageSize: number;
  stats: {
    activeCount: number;
    activeMonthlyCount: number;
    activeYearlyCount: number;
    expiringWithin7DaysCount: number;
    expiredCount: number;
    cancelledCount: number;
  };
}

const DAY_PRESETS = [7, 30, 90, 365];

const statusLabels: Record<string, string> = {
  ACTIVE: "Đang hiệu lực",
  EXPIRED: "Hết hạn",
  CANCELLED: "Đã hủy",
};

const statusBadges: Record<string, string> = {
  ACTIVE:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  EXPIRED: "border-stone-500/30 bg-stone-500/10 text-muted",
  CANCELLED:
    "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

function formatDateTime(value: string | null) {
  return value ? new Date(value).toLocaleString("vi-VN") : "—";
}

export function AdminMembershipsPanel() {
  const [data, setData] = useState<MembershipsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  // Manual grant form
  const [grantEmail, setGrantEmail] = useState("");
  const [grantPlan, setGrantPlan] =
    useState<MembershipPlanCode>("TAM_AN_MONTHLY");
  const [grantDays, setGrantDays] = useState("30");
  const [grantNote, setGrantNote] = useState("");
  const [granting, setGranting] = useState(false);

  // Cancel modal (isolated error state)
  const [cancelTarget, setCancelTarget] = useState<MembershipRow | null>(null);
  const [cancelNote, setCancelNote] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const versionRef = useRef(0);
  const grantCardRef = useRef<HTMLDivElement>(null);
  const grantNoteInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const version = ++versionRef.current;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      page: String(page),
      q: query,
      status: statusFilter,
    });
    void apiRequest<MembershipsResponse>(`/admin/memberships?${params}`)
      .then((result) => {
        if (version === versionRef.current) setData(result);
      })
      .catch((cause) => {
        if (version === versionRef.current) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Không thể tải danh sách hội viên.",
          );
        }
      })
      .finally(() => {
        if (version === versionRef.current) setLoading(false);
      });
    return () => {
      versionRef.current += 1;
    };
  }, [page, query, statusFilter, reload]);

  useEffect(() => {
    if (!cancelTarget) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !cancelling) {
        setCancelTarget(null);
        setCancelError("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cancelTarget, cancelling]);

  const handleSelectPlan = (nextPlan: MembershipPlanCode) => {
    if (shouldSyncDaysOnPlanChange(grantDays, grantPlan)) {
      setGrantDays(String(defaultDaysForPlan(nextPlan)));
    }
    setGrantPlan(nextPlan);
  };

  const handleQuickExtend = (row: MembershipRow) => {
    const resolvedPlan: MembershipPlanCode =
      row.membership_plans.code === "TAM_AN_YEARLY"
        ? "TAM_AN_YEARLY"
        : "TAM_AN_MONTHLY";
    setGrantEmail(row.users.email);
    setGrantPlan(resolvedPlan);
    setGrantDays(String(defaultDaysForPlan(resolvedPlan)));
    setError("");
    grantCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => grantNoteInputRef.current?.focus(), 200);
  };

  const resetFilters = () => {
    setSearchDraft("");
    setQuery("");
    setStatusFilter("ALL");
    setPage(1);
  };

  const applyStatusFilter = (nextStatus: string) => {
    setStatusFilter(nextStatus);
    setPage(1);
  };

  const copyText = (text: string, label: string) => {
    if (!text) return;
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        toast.success(`Đã sao chép ${label}.`, "Đã sao chép");
      })
      .catch(() => {
        toast.error(`Không thể sao chép ${label}.`, "Lỗi sao chép");
      });
  };

  const handleGrant = async (event: FormEvent) => {
    event.preventDefault();
    if (granting) return;
    if (grantNote.trim().length < 10) {
      setError("Ghi chú cấp/gia hạn thủ công cần ít nhất 10 ký tự.");
      return;
    }
    setGranting(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{
        user: { email: string };
        days: number;
        planCode: string;
      }>("/admin/memberships/grant", {
        method: "POST",
        body: JSON.stringify({
          email: grantEmail.trim(),
          planCode: grantPlan,
          days: Number(grantDays),
          note: grantNote.trim(),
        }),
      });
      const friendlyPlan = formatMembershipPlanName(result.planCode);
      const message = `Đã cộng ${result.days} ngày gói ${friendlyPlan} cho ${result.user.email}.`;
      setNotice(message);
      toast.success(message, "Cấp / gia hạn thành công");
      setGrantEmail("");
      setGrantNote("");
      setReload((v) => v + 1);
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Không thể cấp gói hội viên.";
      setError(message);
      toast.error(message, "Không thể cấp gói");
    } finally {
      setGranting(false);
    }
  };

  const handleCancel = async (event: FormEvent) => {
    event.preventDefault();
    if (!cancelTarget || cancelling) return;
    if (cancelNote.trim().length < 10) {
      setCancelError("Lý do hủy gói hội viên cần ít nhất 10 ký tự.");
      return;
    }
    setCancelling(true);
    setCancelError("");
    setNotice("");
    try {
      await apiRequest(
        `/admin/memberships/${encodeURIComponent(cancelTarget.id)}/cancel`,
        {
          method: "PATCH",
          body: JSON.stringify({ note: cancelNote.trim() }),
        },
      );
      const message = `Đã hủy gói hội viên của ${cancelTarget.users.email}.`;
      setNotice(message);
      toast.info(message, "Đã hủy gói hội viên");
      setCancelTarget(null);
      setCancelNote("");
      setReload((v) => v + 1);
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Không thể hủy gói hội viên.";
      setCancelError(message);
      toast.error(message, "Hủy gói không thành công");
    } finally {
      setCancelling(false);
    }
  };

  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";
  const grantNoteLen = grantNote.trim().length;
  const cancelNoteLen = cancelNote.trim().length;
  const hasFilters = statusFilter !== "ALL" || Boolean(query);
  const pageCount = data
    ? Math.max(1, Math.ceil(data.total / Math.max(1, data.pageSize)))
    : 1;
  const totalTracked = data
    ? Math.max(
        1,
        data.stats.activeCount +
          data.stats.expiredCount +
          data.stats.cancelledCount,
      )
    : 1;

  return (
    <section
      className="admin-memberships-panel"
      aria-label="Quản lý hội viên"
    >
      {/* 1. 5-CARD KPI DECK (with skeletons while first loading) */}
      <div className="admin-content-deck admin-memberships-deck">
        {!data && loading ? (
          Array.from({ length: 5 }).map((_, idx) => (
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
              className={`admin-deck-stat-card is-clickable ${statusFilter === "ACTIVE" ? "is-selected" : ""}`}
              onClick={() =>
                applyStatusFilter(statusFilter === "ACTIVE" ? "ALL" : "ACTIVE")
              }
              title="Nhấn để lọc danh sách hội viên đang hiệu lực"
            >
              <span className="deck-eyebrow">ĐANG HOẠT ĐỘNG</span>
              <div className="deck-main-num">
                <strong>{data.stats.activeCount.toLocaleString("vi-VN")}</strong>
                <small>hội viên</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${Math.min(100, Math.round((data.stats.activeCount / totalTracked) * 100))}%`,
                    background: "var(--admin-emerald)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {data.stats.activeMonthlyCount} tháng · {data.stats.activeYearlyCount} năm
              </span>
            </button>

            <div className="admin-deck-stat-card">
              <span className="deck-eyebrow">GÓI TÂM AN THÁNG</span>
              <div className="deck-main-num">
                <strong>
                  {data.stats.activeMonthlyCount.toLocaleString("vi-VN")}
                </strong>
                <small>đang dùng</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${data.stats.activeCount > 0 ? Math.round((data.stats.activeMonthlyCount / data.stats.activeCount) * 100) : 0}%`,
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">Hội viên hiệu lực chu kỳ tháng</span>
            </div>

            <div className="admin-deck-stat-card">
              <span className="deck-eyebrow">GÓI TÂM AN NĂM</span>
              <div className="deck-main-num">
                <strong>
                  {data.stats.activeYearlyCount.toLocaleString("vi-VN")}
                </strong>
                <small>đang dùng</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${data.stats.activeCount > 0 ? Math.round((data.stats.activeYearlyCount / data.stats.activeCount) * 100) : 0}%`,
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">Hội viên hiệu lực chu kỳ năm</span>
            </div>

            <button
              type="button"
              className="admin-deck-stat-card is-clickable"
              onClick={() => applyStatusFilter("ACTIVE")}
              title="Nhấn để xem các hội viên đang hiệu lực và rà soát ngày hết hạn"
            >
              <span className="deck-eyebrow">SẮP HẾT HẠN (≤ 7 NGÀY)</span>
              <div className="deck-main-num">
                <strong>
                  {data.stats.expiringWithin7DaysCount.toLocaleString("vi-VN")}
                </strong>
                <small>cần lưu ý</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${data.stats.activeCount > 0 ? Math.round((data.stats.expiringWithin7DaysCount / data.stats.activeCount) * 100) : 0}%`,
                    background:
                      data.stats.expiringWithin7DaysCount > 0
                        ? "var(--admin-crimson)"
                        : "var(--admin-emerald)",
                  }}
                />
              </div>
              <span className="deck-sub">Cần nhắc gia hạn hoặc chăm sóc</span>
            </button>

            <div className="admin-deck-stat-card">
              <span className="deck-eyebrow">HẾT HẠN / ĐÃ HỦY</span>
              <div className="deck-main-num">
                <strong>
                  {data.stats.expiredCount} / {data.stats.cancelledCount}
                </strong>
              </div>
              <div className="admin-membership-inline-links">
                <button
                  type="button"
                  className={`admin-inline-link-btn ${statusFilter === "EXPIRED" ? "is-selected" : ""}`}
                  onClick={() => applyStatusFilter("EXPIRED")}
                >
                  Hết hạn ({data.stats.expiredCount})
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className={`admin-inline-link-btn ${statusFilter === "CANCELLED" ? "is-selected" : ""}`}
                  onClick={() => applyStatusFilter("CANCELLED")}
                >
                  Đã hủy ({data.stats.cancelledCount})
                </button>
              </div>
            </div>
          </>
        ) : null}
      </div>

      {/* 2. MANUAL GRANT / EXTENSION FORM */}
      <div className="admin-membership-card" ref={grantCardRef}>
        <div className="flex items-start gap-2.5">
          <div className="admin-membership-icon-badge" aria-hidden="true">
            <Crown size={18} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-ink">
              Cấp hoặc gia hạn hội viên thủ công
            </h3>
            <p className="mt-1 text-xs text-muted">
              Dùng cho hỗ trợ khách hàng, đền bù sự cố hoặc đối soát chuyển khoản ngoài luồng. Mọi thao tác được lưu vào Nhật ký quản trị và gửi thông báo tới tài khoản nhận.
            </p>
          </div>
        </div>

        <form
          className="admin-membership-form-grid"
          onSubmit={(e) => void handleGrant(e)}
        >
          <label className="admin-membership-field md:col-span-5">
            <span className="admin-membership-label">
              Email thành viên <span aria-hidden="true">*</span>
            </span>
            <input
              type="email"
              required
              value={grantEmail}
              onChange={(e) => setGrantEmail(e.target.value)}
              placeholder="name@example.com"
              aria-label="Email thành viên được cấp gói"
              className="w-full"
            />
          </label>

          <label className="admin-membership-field md:col-span-4">
            <span className="admin-membership-label">
              Gói hội viên <span aria-hidden="true">*</span>
            </span>
            <select
              aria-label="Gói hội viên"
              value={grantPlan}
              onChange={(e) =>
                handleSelectPlan(e.target.value as MembershipPlanCode)
              }
              className="w-full"
            >
              <option value="TAM_AN_MONTHLY">Tâm An tháng (30 ngày)</option>
              <option value="TAM_AN_YEARLY">Tâm An năm (365 ngày)</option>
            </select>
          </label>

          <label className="admin-membership-field md:col-span-3">
            <span className="admin-membership-label">
              Số ngày cộng thêm <span aria-hidden="true">*</span>
            </span>
            <input
              type="number"
              min={1}
              max={366}
              required
              value={grantDays}
              onChange={(e) => setGrantDays(e.target.value)}
              placeholder="30"
              aria-label="Số ngày cộng thêm"
              className="w-full"
            />
          </label>

          <div className="admin-membership-presets md:col-span-12">
            <span className="text-xs text-muted">Chọn nhanh số ngày:</span>
            {DAY_PRESETS.map((days) => (
              <button
                key={days}
                type="button"
                className={`admin-membership-preset-chip ${Number(grantDays) === days ? "is-active" : ""}`}
                onClick={() => setGrantDays(String(days))}
              >
                +{days} ngày
              </button>
            ))}
          </div>

          <label className="admin-membership-field md:col-span-9">
            <span className="admin-membership-label-row">
              <span className="admin-membership-label">
                Lý do hỗ trợ / mã đối soát <span aria-hidden="true">*</span>
              </span>
              <span
                className={`admin-note-counter ${grantNoteLen >= 10 ? "is-valid" : ""}`}
              >
                {grantNoteLen < 10
                  ? `Còn ${10 - grantNoteLen} ký tự`
                  : "✓ Đạt yêu cầu"}
              </span>
            </span>
            <input
              ref={grantNoteInputRef}
              type="text"
              required
              minLength={10}
              maxLength={500}
              value={grantNote}
              onChange={(e) => setGrantNote(e.target.value)}
              placeholder="Ví dụ: Đối soát chuyển khoản thủ công #FT20261229…"
              aria-label="Ghi chú cấp hội viên"
              className="w-full"
            />
          </label>

          <div className="flex items-end md:col-span-3">
            <button
              type="submit"
              disabled={granting || !grantEmail.trim() || grantNoteLen < 10}
              className="admin-membership-submit-btn w-full"
            >
              <Plus size={15} /> {granting ? "Đang cấp…" : "Cấp / gia hạn"}
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div role="alert" className="admin-alert">
          <div className="admin-alert-content">
            <span>{error}</span>
          </div>
          <button
            type="button"
            aria-label="Đóng thông báo lỗi"
            onClick={() => setError("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="admin-signal-notice">
          <div className="notice-inner">
            <CheckCircle2 size={16} className="notice-check-icon" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => setNotice("")}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* 3. LIST & FILTERS CARD */}
      <div className="admin-membership-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="admin-filter-tabs" role="group" aria-label="Lọc trạng thái hội viên">
            {(["ALL", "ACTIVE", "EXPIRED", "CANCELLED"] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`admin-filter-tab ${statusFilter === st ? "is-active" : ""}`}
                onClick={() => applyStatusFilter(st)}
              >
                {st === "ALL" && <Filter size={13} aria-hidden="true" />}
                {getMembershipStatusFilterLabel(st)}
              </button>
            ))}
          </div>

          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setQuery(searchDraft.trim());
              setReload((v) => v + 1);
            }}
          >
            <div className="relative min-w-[230px]">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Tìm theo email hoặc tên…"
                aria-label="Tìm hội viên"
                className="w-full pl-9 pr-8"
              />
              {searchDraft && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa"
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
            <button type="submit" disabled={loading} className={controlClass}>
              Tìm
            </button>
            <button
              type="button"
              disabled={loading}
              aria-label="Tải lại danh sách hội viên"
              title="Tải lại danh sách"
              onClick={() => setReload((v) => v + 1)}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-line bg-surface px-3 text-sm text-ink hover:border-amber-600/40 disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
          </form>
        </div>

        {!loading && data && (
          <div className="admin-result-context-bar">
            <div className="admin-result-context-meta">
              <span>
                {formatMembershipResultRange(
                  data.page,
                  data.pageSize,
                  data.total,
                  data.items.length,
                )}
              </span>
              {statusFilter !== "ALL" && (
                <span className="admin-context-pill">
                  Trạng thái: {getMembershipStatusFilterLabel(statusFilter)}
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

        {loading ? (
          <p role="status" className="mt-5 flex items-center gap-2 text-sm text-muted">
            <RefreshCw size={16} className="animate-spin" /> Đang tải danh sách hội viên…
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wider text-muted">
                  <th className="px-3 py-2.5">Thành viên</th>
                  <th className="px-3 py-2.5">Gói</th>
                  <th className="px-3 py-2.5">Trạng thái</th>
                  <th className="px-3 py-2.5">Nguồn cấp</th>
                  <th className="px-3 py-2.5">Hạn sử dụng</th>
                  <th className="px-3 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data?.items.map((row) => {
                  const remaining = getMembershipRemainingBadge(
                    row.status,
                    row.expires_at,
                  );
                  return (
                    <tr
                      key={row.id}
                      className="align-top hover:bg-surface-soft/50"
                    >
                      <td className="px-3 py-3">
                        <div className="font-semibold">{row.users.full_name}</div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                          <span className="break-all">{row.users.email}</span>
                          <button
                            type="button"
                            className="admin-membership-copy-btn"
                            title="Sao chép email"
                            aria-label={`Sao chép email ${row.users.email}`}
                            onClick={() => copyText(row.users.email, "email")}
                          >
                            <Copy size={11} />
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <div className="font-semibold">
                          {formatMembershipPlanName(
                            row.membership_plans.code,
                            row.membership_plans.name,
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusBadges[row.status] ?? "border-line text-muted"}`}
                          >
                            {statusLabels[row.status] ?? row.status}
                          </span>
                          {remaining && (
                            <span
                              className={`admin-membership-remaining-pill is-${remaining.tone}`}
                            >
                              {remaining.label}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-muted">
                        <div className="font-medium text-ink">
                          {formatMembershipProvider(row.provider)}
                        </div>
                        {row.provider_subscription_id && (
                          <div className="mt-0.5 flex items-center gap-1 text-[11px]">
                            <span
                              className="max-w-[160px] truncate"
                              title={row.provider_subscription_id}
                            >
                              {row.provider_subscription_id}
                            </span>
                            <button
                              type="button"
                              className="admin-membership-copy-btn"
                              title="Sao chép mã tham chiếu"
                              aria-label="Sao chép mã tham chiếu"
                              onClick={() =>
                                copyText(
                                  row.provider_subscription_id || "",
                                  "mã tham chiếu",
                                )
                              }
                            >
                              <Copy size={10} />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-muted tabular-nums">
                        <div>Bắt đầu: {formatDateTime(row.started_at)}</div>
                        <div className="text-ink">
                          Hết hạn: {formatDateTime(row.expires_at)}
                        </div>
                        {row.cancelled_at && (
                          <div className="text-rose-700 dark:text-rose-300">
                            Hủy: {formatDateTime(row.cancelled_at)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="admin-membership-row-actions">
                          <button
                            type="button"
                            onClick={() => handleQuickExtend(row)}
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-amber-600/40 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-500/10 dark:text-amber-300"
                            title="Điền sẵn thông tin hội viên này lên form gia hạn"
                          >
                            <CalendarPlus size={12} /> Gia hạn
                          </button>
                          {row.status === "ACTIVE" && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelTarget(row);
                                setCancelNote("");
                                setCancelError("");
                              }}
                              className="min-h-9 rounded-lg border border-rose-500/40 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"
                            >
                              Hủy gói
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {data && data.items.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-8 text-center text-sm text-muted"
                    >
                      Chưa có bản ghi hội viên khớp bộ lọc.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {data && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
            <span className="tabular-nums">
              Tổng {data.total.toLocaleString("vi-VN")} hội viên · Trang{" "}
              <strong>{data.page}</strong> / {pageCount}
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

      {/* 4. CANCEL MODAL (isolated cancelError + Escape/backdrop close) */}
      {cancelTarget && (
        <div
          className="admin-review-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-membership-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !cancelling) {
              setCancelTarget(null);
              setCancelError("");
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 text-ink shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h3 id="cancel-membership-title" className="text-lg font-semibold">
                Xác nhận hủy gói hội viên
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCancelTarget(null);
                  setCancelError("");
                }}
                aria-label="Đóng hộp thoại"
                className="rounded-lg p-1 text-muted hover:bg-surface-soft"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-2 text-sm text-muted">
              Hội viên:{" "}
              <strong className="text-ink">{cancelTarget.users.email}</strong> (
              {formatMembershipPlanName(
                cancelTarget.membership_plans.code,
                cancelTarget.membership_plans.name,
              )}
              ).
            </p>
            <form
              className="mt-4 space-y-3"
              onSubmit={(e) => void handleCancel(e)}
            >
              {cancelError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
                >
                  {cancelError}
                </p>
              )}
              <label className="block text-sm">
                <span className="admin-membership-label-row mb-1">
                  <span className="font-medium">
                    Lý do hủy gói (ít nhất 10 ký tự)
                  </span>
                  <span
                    className={`admin-note-counter ${cancelNoteLen >= 10 ? "is-valid" : ""}`}
                  >
                    {cancelNoteLen < 10
                      ? `Còn ${10 - cancelNoteLen} ký tự`
                      : "✓ Đạt yêu cầu"}
                  </span>
                </span>
                <textarea
                  required
                  minLength={10}
                  maxLength={500}
                  rows={3}
                  value={cancelNote}
                  onChange={(e) => setCancelNote(e.target.value)}
                  placeholder="Ví dụ: Hoàn tiền theo yêu cầu khách hàng ngày…"
                  className={`${controlClass} w-full`}
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => {
                    setCancelTarget(null);
                    setCancelError("");
                  }}
                  className={controlClass}
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={cancelling || cancelNoteLen < 10}
                  className="min-h-10 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {cancelling ? "Đang hủy…" : "Xác nhận hủy"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
