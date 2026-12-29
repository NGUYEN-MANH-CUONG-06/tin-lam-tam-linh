import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Copy,
  Eye,
  History,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { toast } from "../components/ui/Toast";
import {
  NOTIFICATION_TEMPLATES,
  NOTIF_MESSAGE_MAX,
  NOTIF_MESSAGE_MIN,
  NOTIF_TITLE_MAX,
  NOTIF_TITLE_MIN,
  filterBroadcastHistory,
  formatBroadcastResultRange,
  formatNotificationAudienceInfo,
  summarizeBroadcastHistory,
  validateNotificationDraft,
  type BroadcastRow,
  type NotificationAudience,
  type NotificationAudienceFilter,
  type NotificationTemplate,
} from "./notificationAdminHelpers";

interface BroadcastPage {
  items: BroadcastRow[];
  total: number;
  page: number;
  pageSize: number;
}

const AUDIENCE_TABS: Array<{
  value: NotificationAudienceFilter;
  label: string;
}> = [
  { value: "ALL", label: "Tất cả" },
  { value: "TARGET_EMAIL", label: "Email cụ thể" },
  { value: "ACTIVE_MEMBERS", label: "Hội viên Tâm An" },
  { value: "ALL_ACTIVE", label: "Toàn hệ thống" },
];

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleString("vi-VN");
}

function formatDateShort(value: string | null | undefined) {
  if (!value) return "Chưa có";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "Chưa có"
    : parsed.toLocaleDateString("vi-VN");
}

export function AdminNotificationsPanel() {
  const [audience, setAudience] =
    useState<NotificationAudience>("TARGET_EMAIL");
  const [targetEmail, setTargetEmail] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sendError, setSendError] = useState("");
  const [notice, setNotice] = useState("");

  const [history, setHistory] = useState<BroadcastPage | null>(null);
  const [loadedPage, setLoadedPage] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [audienceFilter, setAudienceFilter] =
    useState<NotificationAudienceFilter>("ALL");
  const [search, setSearch] = useState("");

  const versionRef = useRef(0);
  const composerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const version = ++versionRef.current;
    setLoading(true);
    setHistoryError("");
    void apiRequest<BroadcastPage>(`/admin/notifications?page=${page}`)
      .then((result) => {
        if (version === versionRef.current) {
          setHistory(result);
          setLoadedPage(result.page || page);
        }
      })
      .catch((cause: unknown) => {
        if (version === versionRef.current) {
          setHistoryError(
            cause instanceof Error
              ? cause.message
              : "Không thể tải lịch sử thông báo.",
          );
        }
      })
      .finally(() => {
        if (version === versionRef.current) setLoading(false);
      });
    return () => {
      versionRef.current += 1;
    };
  }, [page, reload]);

  useEffect(() => {
    if (!confirmOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !sending) {
        setConfirmOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [confirmOpen, sending]);

  const draftState = useMemo(
    () => validateNotificationDraft({ audience, targetEmail, title, message }),
    [audience, targetEmail, title, message],
  );
  const audienceInfo = formatNotificationAudienceInfo(audience);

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

  const applyTemplate = (tpl: NotificationTemplate) => {
    setTitle(tpl.title);
    setMessage(tpl.message);
    setSendError("");
    toast.info(`Đã nạp mẫu "${tpl.label}".`, "Đã chọn mẫu");
  };

  const reuseBroadcast = (item: BroadcastRow) => {
    const itemAudience = item.details?.audience;
    if (
      itemAudience === "TARGET_EMAIL" ||
      itemAudience === "ACTIVE_MEMBERS" ||
      itemAudience === "ALL_ACTIVE"
    ) {
      setAudience(itemAudience);
    }
    setTargetEmail(item.details?.targetEmail ?? "");
    setTitle(item.details?.title ?? "");
    setMessage(item.details?.message ?? "");
    setSendError("");
    setNotice("");
    composerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    toast.info("Đã nạp lại nội dung vào khung soạn.", "Sẵn sàng chỉnh sửa");
  };

  const executeBroadcast = async () => {
    if (sending) return;
    setSending(true);
    setSendError("");
    setNotice("");
    try {
      const result = await apiRequest<{
        recipientCount: number;
        title: string;
      }>("/admin/notifications/broadcast", {
        method: "POST",
        body: JSON.stringify({
          audience,
          ...(audience === "TARGET_EMAIL"
            ? { targetEmail: targetEmail.trim() }
            : {}),
          title: title.trim(),
          message: message.trim(),
        }),
      });
      const okMsg = `Đã gửi "${result.title}" tới ${result.recipientCount.toLocaleString("vi-VN")} tài khoản.`;
      setNotice(okMsg);
      toast.success(okMsg, "Gửi thông báo thành công");
      setConfirmOpen(false);
      setTitle("");
      setMessage("");
      if (audience === "TARGET_EMAIL") setTargetEmail("");
      setPage(1);
      setReload((v) => v + 1);
    } catch (cause: unknown) {
      const errMsg =
        cause instanceof Error ? cause.message : "Không thể gửi thông báo.";
      setSendError(errMsg);
      toast.error(errMsg, "Gửi thông báo thất bại");
      setConfirmOpen(false);
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    if (!draftState.valid) {
      setSendError(draftState.error);
      toast.warning(draftState.error, "Nội dung chưa hợp lệ");
      return;
    }
    if (audienceInfo.requiresConfirm) {
      setConfirmOpen(true);
      return;
    }
    void executeBroadcast();
  };

  const items = history?.items ?? [];
  const total = history?.total ?? 0;
  const pageSize = history?.pageSize ?? 20;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const isInitialLoading = loadedPage === null && loading;
  const isSwitchingPage =
    loading && loadedPage !== null && loadedPage !== page;
  const isRefreshingSamePage =
    loading && loadedPage !== null && loadedPage === page;
  const isMultiPage = total > pageSize;
  const hasFilters = audienceFilter !== "ALL" || Boolean(search.trim());

  const historyStats = useMemo(() => summarizeBroadcastHistory(items), [items]);
  const filteredItems = useMemo(
    () => filterBroadcastHistory(items, audienceFilter, search),
    [items, audienceFilter, search],
  );
  const activeAudienceTabLabel =
    AUDIENCE_TABS.find((t) => t.value === audienceFilter)?.label ??
    audienceFilter;

  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";

  return (
    <section
      className="admin-notifications-panel"
      aria-label="Thông báo hệ thống"
    >
      {/* 1. 3-card KPI Deck */}
      <div className="admin-content-deck admin-notifications-deck">
        {isInitialLoading ? (
          Array.from({ length: 3 }).map((_, idx) => (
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
        ) : (
          <>
            <div className="admin-deck-stat-card">
              <span className="deck-eyebrow">TỔNG ĐỢT ĐÃ GỬI</span>
              <div className="deck-main-num">
                <strong>{total.toLocaleString("vi-VN")}</strong>
                <small>đợt gửi</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: total > 0 ? "100%" : "0%",
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">Lưu vết trong Nhật ký quản trị</span>
            </div>

            <div className="admin-deck-stat-card">
              <span className="deck-eyebrow">TỔNG LƯỢT NHẬN</span>
              <div className="deck-main-num">
                <strong>
                  {historyStats.totalRecipients.toLocaleString("vi-VN")}
                </strong>
                <small>lượt nhận</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: historyStats.totalRecipients > 0 ? "100%" : "0%",
                    background: "var(--admin-emerald)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {isMultiPage
                  ? "Tính trên trang hiện tại"
                  : "Tổng tài khoản đã tiếp nhận"}
              </span>
            </div>

            <div className="admin-deck-stat-card">
              <span className="deck-eyebrow">ĐỢT GỬI GẦN NHẤT</span>
              <div className="deck-main-num">
                <strong
                  title={
                    historyStats.latestSentAt
                      ? formatDateTime(historyStats.latestSentAt)
                      : undefined
                  }
                >
                  {formatDateShort(historyStats.latestSentAt)}
                </strong>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: historyStats.latestSentAt ? "100%" : "0%",
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {historyStats.massBroadcastCount} đợt phát nhóm trên trang
              </span>
            </div>
          </>
        )}
      </div>

      {/* 2. Composer Card */}
      <div ref={composerRef} className="admin-notifications-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="admin-payment-icon-badge" aria-hidden="true">
              <Bell size={18} />
            </span>
            <div>
              <h2>Soạn thông báo hệ thống</h2>
              <p className="mt-1 text-xs text-muted">
                Thông báo được gửi vào hộp thư trong ứng dụng với mã chống trùng
                theo chiến dịch và lưu vết trong Nhật ký quản trị.
              </p>
            </div>
          </div>
        </div>

        <div className="admin-notif-templates">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
            <Sparkles size={13} aria-hidden="true" />
            Mẫu soạn nhanh:
          </span>
          {NOTIFICATION_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              disabled={sending}
              className="admin-notif-template-chip"
              onClick={() => applyTemplate(tpl)}
            >
              {tpl.label}
            </button>
          ))}
        </div>

        <form className="mt-4 space-y-4" onSubmit={handleFormSubmit}>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold text-ink">
                Đối tượng nhận
              </span>
              <select
                value={audience}
                disabled={sending}
                onChange={(e) => {
                  setAudience(e.target.value as NotificationAudience);
                  setSendError("");
                }}
                className={`${controlClass} w-full`}
              >
                <option value="TARGET_EMAIL">Một email cụ thể</option>
                <option value="ACTIVE_MEMBERS">Hội viên Tâm An còn hạn</option>
                <option value="ALL_ACTIVE">Tất cả tài khoản hoạt động</option>
              </select>
            </label>

            {audience === "TARGET_EMAIL" ? (
              <label className="block text-sm">
                <span className="mb-1.5 block font-semibold text-ink">
                  Email người nhận *
                </span>
                <input
                  type="email"
                  required
                  disabled={sending}
                  value={targetEmail}
                  onChange={(e) => setTargetEmail(e.target.value)}
                  placeholder="nguoi-dung@example.com"
                  className="w-full"
                />
              </label>
            ) : (
              <div
                className={`admin-notif-scope-callout ${audience === "ALL_ACTIVE" ? "is-all" : "is-members"}`}
                role="note"
              >
                <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
                <div>
                  <strong>{audienceInfo.label}</strong>
                  <p>{audienceInfo.scopeNote}</p>
                </div>
              </div>
            )}
          </div>

          <label className="block text-sm">
            <span className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">Tiêu đề *</span>
              <span
                className={`text-xs font-medium ${
                  draftState.titleLength >= NOTIF_TITLE_MIN &&
                  draftState.titleLength <= NOTIF_TITLE_MAX
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-muted"
                }`}
              >
                {draftState.titleRemaining > 0
                  ? `Cần thêm ${draftState.titleRemaining} ký tự (${draftState.titleLength}/${NOTIF_TITLE_MAX})`
                  : `${draftState.titleLength}/${NOTIF_TITLE_MAX} ký tự`}
              </span>
            </span>
            <input
              type="text"
              required
              disabled={sending}
              minLength={NOTIF_TITLE_MIN}
              maxLength={NOTIF_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Lịch bảo trì hệ thống tối nay"
              className="w-full"
            />
          </label>

          <label className="block text-sm">
            <span className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">Nội dung *</span>
              <span
                className={`text-xs font-medium ${
                  draftState.messageLength >= NOTIF_MESSAGE_MIN &&
                  draftState.messageLength <= NOTIF_MESSAGE_MAX
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-muted"
                }`}
              >
                {draftState.messageRemaining > 0
                  ? `Cần thêm ${draftState.messageRemaining} ký tự (${draftState.messageLength}/${NOTIF_MESSAGE_MAX.toLocaleString("vi-VN")})`
                  : `${draftState.messageLength.toLocaleString("vi-VN")}/${NOTIF_MESSAGE_MAX.toLocaleString("vi-VN")} ký tự`}
              </span>
            </span>
            <textarea
              required
              disabled={sending}
              minLength={NOTIF_MESSAGE_MIN}
              maxLength={NOTIF_MESSAGE_MAX}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Nội dung rõ ràng, lịch sự, không gây hoang mang…"
              className="w-full"
            />
          </label>

          {(title.trim() || message.trim()) && (
            <div className="admin-notif-preview" aria-label="Xem trước thông báo">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Eye size={13} aria-hidden="true" />
                  Xem trước hộp thư người dùng · Vừa xong
                </span>
                <span
                  className={`admin-notif-audience-pill is-${audienceInfo.tone}`}
                >
                  {audienceInfo.shortLabel}
                </span>
              </div>
              <p className="mt-2 font-semibold text-ink">
                {title.trim() || "Tiêu đề thông báo"}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-xs text-muted leading-relaxed">
                {message.trim() || "Nội dung sẽ hiển thị tại đây…"}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="submit"
              disabled={sending || !draftState.valid}
              className="admin-primary-button inline-flex min-h-10 items-center gap-2"
            >
              <Send size={15} aria-hidden="true" />
              {sending
                ? "Đang gửi…"
                : audienceInfo.requiresConfirm
                  ? "Xem lại & gửi thông báo"
                  : "Gửi thông báo"}
            </button>
          </div>
        </form>

        {sendError && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-danger"
          >
            {sendError}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-200"
          >
            <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </p>
        )}
      </div>

      {/* 3. History Card */}
      <div
        className={`admin-notifications-card ${isRefreshingSamePage ? "is-refreshing" : ""}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History
              size={18}
              className="text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <h2>Lịch sử các đợt thông báo đã gửi</h2>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => setReload((v) => v + 1)}
            className={`${controlClass} inline-flex items-center gap-1.5 text-xs font-semibold`}
          >
            <RefreshCw
              size={13}
              className={loading ? "animate-spin" : ""}
              aria-hidden="true"
            />
            Làm mới
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div
            className="admin-filter-tabs flex flex-wrap gap-2"
            role="tablist"
            aria-label="Lọc lịch sử theo đối tượng"
          >
            {AUDIENCE_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={audienceFilter === tab.value}
                className={`admin-filter-tab ${audienceFilter === tab.value ? "is-active" : ""}`}
                onClick={() => setAudienceFilter(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {total > 0 && (
            <div className="relative min-w-[230px]">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tiêu đề, email, mã đợt…"
                aria-label="Tìm trong lịch sử thông báo trên trang"
                className="w-full pl-9 pr-8"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}
        </div>

        {!isInitialLoading && !isSwitchingPage && (
          <div className="admin-result-context-bar">
            <div className="admin-result-context-meta">
              <span>
                {formatBroadcastResultRange(
                  page,
                  pageSize,
                  total,
                  items.length,
                )}
              </span>
              {audienceFilter !== "ALL" && (
                <span className="admin-context-pill">
                  Nhóm: {activeAudienceTabLabel}
                </span>
              )}
              {search.trim() && (
                <span className="admin-context-pill">
                  Từ khóa: &ldquo;{search.trim()}&rdquo; ({filteredItems.length})
                </span>
              )}
              {isMultiPage && hasFilters && (
                <span className="admin-context-pill">
                  Lọc trên trang hiện tại
                </span>
              )}
            </div>
            {hasFilters && (
              <button
                type="button"
                className="admin-inline-link-btn"
                onClick={() => {
                  setAudienceFilter("ALL");
                  setSearch("");
                }}
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        )}

        {historyError && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-danger"
          >
            <span>{historyError}</span>
            <button
              type="button"
              className="admin-inline-link-btn"
              onClick={() => setReload((v) => v + 1)}
            >
              Thử lại
            </button>
          </div>
        )}

        {(isInitialLoading || isSwitchingPage) && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 text-sm text-muted"
          >
            <RefreshCw size={15} className="animate-spin" /> Đang tải lịch sử…
          </p>
        )}

        {!isInitialLoading && !isSwitchingPage && !historyError && total === 0 && (
          <div className="admin-partnerships-empty">
            <span className="admin-partnerships-empty-icon" aria-hidden="true">
              <Bell size={22} />
            </span>
            <h3>Chưa có đợt thông báo hệ thống nào</h3>
            <p>
              Hãy chọn mẫu soạn nhanh hoặc nhập nội dung phía trên để gửi thông
              báo đầu tiên vào hộp thư người dùng.
            </p>
          </div>
        )}

        {!isInitialLoading &&
          !isSwitchingPage &&
          total > 0 &&
          filteredItems.length === 0 && (
            <div className="admin-partnerships-empty">
              <p>Không tìm thấy đợt thông báo khớp bộ lọc trên trang này.</p>
              <button
                type="button"
                className="admin-inline-link-btn mt-2"
                onClick={() => {
                  setAudienceFilter("ALL");
                  setSearch("");
                }}
              >
                Đặt lại bộ lọc
              </button>
            </div>
          )}

        {!isInitialLoading &&
          !isSwitchingPage &&
          filteredItems.length > 0 && (
            <ul className="mt-4 space-y-3">
              {filteredItems.map((item) => {
                const itemAudInfo = formatNotificationAudienceInfo(
                  item.details.audience,
                );
                const campaignId = item.details.campaignId || item.target_id;
                return (
                  <li key={item.id} className="admin-notif-history-card">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <strong className="text-sm text-ink">
                          {item.details.title || "Thông báo hệ thống"}
                        </strong>
                        <span
                          className={`admin-notif-audience-pill is-${itemAudInfo.tone}`}
                        >
                          {itemAudInfo.shortLabel}
                        </span>
                        <span className="admin-user-activity-pill">
                          <Users size={11} className="mr-1" aria-hidden="true" />
                          {(item.details.recipientCount ?? 0).toLocaleString(
                            "vi-VN",
                          )}{" "}
                          người nhận
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted whitespace-nowrap">
                          {formatDateTime(item.created_at)}
                        </span>
                        <button
                          type="button"
                          className="admin-notif-reuse-btn"
                          onClick={() => reuseBroadcast(item)}
                        >
                          <RotateCcw size={12} aria-hidden="true" />
                          Dùng lại nội dung
                        </button>
                      </div>
                    </div>

                    <p className="mt-2 whitespace-pre-wrap text-xs text-muted leading-relaxed">
                      {item.details.message}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-2.5 text-[11px] text-muted">
                      {item.details.targetEmail && (
                        <span>
                          Email nhận:{" "}
                          <strong className="text-ink">
                            {item.details.targetEmail}
                          </strong>
                        </span>
                      )}
                      <span>
                        Người gửi:{" "}
                        <strong className="text-ink">
                          {item.users.full_name || item.users.email}
                        </strong>
                      </span>
                      {campaignId && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <span title={campaignId}>
                            Mã đợt: {campaignId.slice(0, 8)}
                          </span>
                          <button
                            type="button"
                            className="admin-membership-copy-btn"
                            title="Sao chép mã đợt thông báo"
                            aria-label={`Sao chép mã đợt ${campaignId}`}
                            onClick={() => copyText(campaignId, "mã đợt gửi")}
                          >
                            <Copy size={11} />
                          </button>
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

        {!isInitialLoading && !isSwitchingPage && total > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-muted">
            <span>
              Trang <strong className="text-ink">{page}</strong> /{" "}
              <strong className="text-ink">{totalPages}</strong> · Tổng{" "}
              {total.toLocaleString("vi-VN")} đợt gửi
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
                disabled={loading || page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Trang sau
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. In-App Broadcast Confirmation Modal */}
      {confirmOpen && (
        <div
          className="admin-review-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notif-confirm-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !sending) {
              setConfirmOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 text-ink shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  size={20}
                  className="text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <h3 id="notif-confirm-title" className="text-lg font-semibold">
                  Xác nhận gửi thông báo nhóm
                </h3>
              </div>
              <button
                type="button"
                disabled={sending}
                aria-label="Đóng hộp thoại"
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg p-1 text-muted hover:bg-surface-soft"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted">Nhóm nhận:</span>
              <span
                className={`admin-notif-audience-pill is-${audienceInfo.tone}`}
              >
                {audienceInfo.label}
              </span>
            </div>

            <div className="mt-3 admin-notif-preview">
              <p className="font-semibold text-sm text-ink">{title.trim()}</p>
              <p className="mt-1 whitespace-pre-wrap text-xs text-muted leading-relaxed">
                {message.trim()}
              </p>
            </div>

            <p className="mt-3 text-xs text-muted leading-relaxed">
              Thao tác này tạo thông báo ngay lập tức trong hộp thư của các tài
              khoản thuộc nhóm đã chọn và lưu vào Nhật ký quản trị.
            </p>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={sending}
                className={controlClass}
                onClick={() => setConfirmOpen(false)}
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={sending}
                className="admin-primary-button inline-flex items-center gap-1.5"
                onClick={() => void executeBroadcast()}
              >
                <Send size={14} aria-hidden="true" />
                {sending ? "Đang gửi…" : "Xác nhận gửi ngay"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
