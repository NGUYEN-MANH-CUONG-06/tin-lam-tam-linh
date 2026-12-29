import { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  Handshake,
  Mail,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { toast } from "../components/ui/Toast";
import {
  buildPartnershipReplyMailto,
  countPartnershipStatuses,
  filterPartnershipEntries,
  formatPartnershipResultRange,
  formatPartnershipStatusInfo,
  type PartnershipEntry,
  type PartnershipStatus,
  type PartnershipStatusFilter,
} from "./partnershipAdminHelpers";

interface PartnershipPageResponse {
  items: PartnershipEntry[];
  total: number;
  page: number;
  pageSize: number;
}

const STATUS_TABS: Array<{ value: PartnershipStatusFilter; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "NEW", label: "Đã tiếp nhận" },
  { value: "REVIEWING", label: "Đang xem xét" },
  { value: "CLOSED", label: "Đã đóng" },
];

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("vi-VN");
}

export function AdminPartnershipsPanel() {
  const [items, setItems] = useState<PartnershipEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loadedPage, setLoadedPage] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<PartnershipStatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);

  const versionRef = useRef(0);
  const mountedRef = useRef(false);
  const lockRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const version = ++versionRef.current;
    setLoading(true);
    setError("");

    void apiRequest<PartnershipPageResponse>(
      `/partnerships/admin?page=${page}`,
    )
      .then((result) => {
        if (!mountedRef.current || version !== versionRef.current) return;
        setItems(result.items);
        setTotal(result.total);
        setPageSize(result.pageSize || 20);
        setLoadedPage(result.page || page);
      })
      .catch((cause: unknown) => {
        if (!mountedRef.current || version !== versionRef.current) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Chưa tải được đề xuất hợp tác. Hãy thử tải lại.",
        );
      })
      .finally(() => {
        if (mountedRef.current && version === versionRef.current) {
          setLoading(false);
        }
      });

    return () => {
      versionRef.current += 1;
    };
  }, [page, reload]);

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

  const resetFilters = () => {
    setStatusFilter("ALL");
    setSearch("");
  };

  const changeStatus = async (
    item: PartnershipEntry,
    nextStatus: PartnershipStatus,
  ) => {
    if (item.status === nextStatus || lockRef.current) return;

    lockRef.current = true;
    setBusyId(item.id);
    setError("");
    setNotice("");

    try {
      await apiRequest(`/partnerships/admin/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });

      if (!mountedRef.current) return;

      const nextInfo = formatPartnershipStatusInfo(nextStatus);
      const updatedAt = new Date().toISOString();
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? { ...entry, status: nextStatus, updated_at: updatedAt }
            : entry,
        ),
      );
      const okMsg = `Đã chuyển "${item.organization}" sang "${nextInfo.label}".`;
      setNotice(okMsg);
      toast.success(okMsg, "Cập nhật thành công");
    } catch (cause: unknown) {
      if (mountedRef.current) {
        const errMsg =
          cause instanceof Error
            ? cause.message
            : "Chưa cập nhật được trạng thái đề xuất.";
        setError(errMsg);
        toast.error(errMsg, "Cập nhật chưa hoàn tất");
        setReload((value) => value + 1);
      }
    } finally {
      lockRef.current = false;
      if (mountedRef.current) {
        setBusyId("");
      }
    }
  };

  const statusCounts = useMemo(() => countPartnershipStatuses(items), [items]);
  const filteredItems = useMemo(
    () => filterPartnershipEntries(items, statusFilter, search),
    [items, statusFilter, search],
  );

  const isInitialLoading = loadedPage === null && loading;
  const isSwitchingPage =
    loading && loadedPage !== null && loadedPage !== page;
  const isRefreshingSamePage =
    loading && loadedPage !== null && loadedPage === page;
  const isMultiPage = total > pageSize;
  const hasLocalFilters = statusFilter !== "ALL" || Boolean(search.trim());
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const activeStatusLabel =
    STATUS_TABS.find((tab) => tab.value === statusFilter)?.label ??
    statusFilter;

  const denom = Math.max(1, items.length);
  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";

  return (
    <div className="admin-partnerships-panel">
      {/* 1. 4-card KPI Deck */}
      <div className="admin-content-deck admin-partnerships-deck">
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
        ) : (
          <>
            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${statusFilter === "ALL" ? "is-selected" : ""}`}
              onClick={() => setStatusFilter("ALL")}
              title="Hiển thị tất cả đề xuất trên trang"
            >
              <span className="deck-eyebrow">TỔNG ĐỀ XUẤT</span>
              <div className="deck-main-num">
                <strong>{total.toLocaleString("vi-VN")}</strong>
                <small>hồ sơ</small>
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
              <span className="deck-sub">Toàn bộ hồ sơ hợp tác</span>
            </button>

            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${statusFilter === "NEW" ? "is-selected" : ""}`}
              onClick={() =>
                setStatusFilter(statusFilter === "NEW" ? "ALL" : "NEW")
              }
              title="Lọc đề xuất đã tiếp nhận trên trang hiện tại"
            >
              <span className="deck-eyebrow">ĐÃ TIẾP NHẬN</span>
              <div className="deck-main-num">
                <strong>{statusCounts.NEW.toLocaleString("vi-VN")}</strong>
                <small>hồ sơ</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${items.length > 0 ? Math.round((statusCounts.NEW / denom) * 100) : 0}%`,
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {isMultiPage ? "Trên trang hiện tại" : "Chờ xem xét phản hồi"}
              </span>
            </button>

            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${statusFilter === "REVIEWING" ? "is-selected" : ""}`}
              onClick={() =>
                setStatusFilter(
                  statusFilter === "REVIEWING" ? "ALL" : "REVIEWING",
                )
              }
              title="Lọc đề xuất đang xem xét trên trang hiện tại"
            >
              <span className="deck-eyebrow">ĐANG XEM XÉT</span>
              <div className="deck-main-num">
                <strong>{statusCounts.REVIEWING.toLocaleString("vi-VN")}</strong>
                <small>hồ sơ</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${items.length > 0 ? Math.round((statusCounts.REVIEWING / denom) * 100) : 0}%`,
                    background: "var(--admin-emerald)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {isMultiPage ? "Trên trang hiện tại" : "Đang trao đổi với đối tác"}
              </span>
            </button>

            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${statusFilter === "CLOSED" ? "is-selected" : ""}`}
              onClick={() =>
                setStatusFilter(statusFilter === "CLOSED" ? "ALL" : "CLOSED")
              }
              title="Lọc đề xuất đã đóng trên trang hiện tại"
            >
              <span className="deck-eyebrow">ĐÃ ĐÓNG</span>
              <div className="deck-main-num">
                <strong>{statusCounts.CLOSED.toLocaleString("vi-VN")}</strong>
                <small>hồ sơ</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${items.length > 0 ? Math.round((statusCounts.CLOSED / denom) * 100) : 0}%`,
                    background: "var(--admin-muted)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {isMultiPage ? "Trên trang hiện tại" : "Đã hoàn tất hoặc lưu trữ"}
              </span>
            </button>
          </>
        )}
      </div>

      {/* 2. Main Partnerships List Section */}
      <section
        className={`admin-partnerships-section ${isRefreshingSamePage ? "is-refreshing" : ""}`}
        aria-label="Danh sách đề xuất hợp tác"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="admin-filter-tabs flex flex-wrap gap-2"
            role="tablist"
            aria-label="Lọc trạng thái đề xuất hợp tác"
          >
            {STATUS_TABS.map((tab) => {
              const count =
                tab.value === "ALL"
                  ? items.length
                  : statusCounts[tab.value];
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab.value}
                  className={`admin-filter-tab ${statusFilter === tab.value ? "is-active" : ""}`}
                  onClick={() => setStatusFilter(tab.value)}
                >
                  {tab.label}
                  {items.length > 0 ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm đơn vị, email, nội dung…"
                  aria-label="Tìm đề xuất hợp tác trên trang"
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

            <button
              type="button"
              disabled={loading || Boolean(busyId)}
              onClick={() => setReload((value) => value + 1)}
              className={`${controlClass} inline-flex items-center gap-1.5 font-semibold hover:border-amber-600/40`}
            >
              <RefreshCw
                size={14}
                className={loading ? "animate-spin" : ""}
                aria-hidden="true"
              />
              Làm mới
            </button>
          </div>
        </div>

        {!isInitialLoading && !isSwitchingPage && (
          <div className="admin-result-context-bar">
            <div className="admin-result-context-meta">
              <span>
                {formatPartnershipResultRange(
                  page,
                  pageSize,
                  total,
                  items.length,
                )}
              </span>
              {statusFilter !== "ALL" && (
                <span className="admin-context-pill">
                  Trạng thái: {activeStatusLabel}
                </span>
              )}
              {search.trim() && (
                <span className="admin-context-pill">
                  Từ khóa: &ldquo;{search.trim()}&rdquo; ({filteredItems.length})
                </span>
              )}
              {isMultiPage && hasLocalFilters && (
                <span className="admin-context-pill">
                  Lọc trên trang hiện tại
                </span>
              )}
            </div>
            {hasLocalFilters && (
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
              onClick={() => setReload((value) => value + 1)}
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

        {(isInitialLoading || isSwitchingPage) && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 text-sm text-muted"
          >
            <RefreshCw size={15} className="animate-spin" /> Đang tải đề xuất hợp tác…
          </p>
        )}

        {!isInitialLoading && !isSwitchingPage && !error && total === 0 && (
          <div className="admin-partnerships-empty">
            <span className="admin-partnerships-empty-icon" aria-hidden="true">
              <Handshake size={24} />
            </span>
            <h3>Chưa có đề xuất hợp tác nào</h3>
            <p>
              Các hồ sơ từ ban quản lý di tích, đơn vị văn hóa và đối tác gửi
              qua mục <strong>Hợp tác văn hóa &amp; quà tặng</strong> ở trang
              Gói hội viên sẽ hiển thị tại đây.
            </p>
            <div className="admin-partnerships-workflow-steps" aria-label="Quy trình xử lý đề xuất">
              <span className="admin-partnerships-step-pill">
                1. Đã tiếp nhận
              </span>
              <span aria-hidden="true">→</span>
              <span className="admin-partnerships-step-pill">
                2. Đang xem xét
              </span>
              <span aria-hidden="true">→</span>
              <span className="admin-partnerships-step-pill">
                3. Đã đóng (lưu Nhật ký quản trị)
              </span>
            </div>
          </div>
        )}

        {!isInitialLoading &&
          !isSwitchingPage &&
          total > 0 &&
          filteredItems.length === 0 && (
            <div className="admin-partnerships-empty">
              <p>
                Không tìm thấy đề xuất phù hợp với bộ lọc hiện tại trên trang này.
              </p>
              <button
                type="button"
                className="admin-inline-link-btn mt-2"
                onClick={resetFilters}
              >
                Đặt lại bộ lọc
              </button>
            </div>
          )}

        {!isInitialLoading && !isSwitchingPage && filteredItems.length > 0 && (
          <div className="mt-4 space-y-3">
            {filteredItems.map((item) => {
              const statusInfo = formatPartnershipStatusInfo(item.status);
              const mailtoHref = buildPartnershipReplyMailto(
                item.users?.email,
                item.organization,
              );
              const isRowBusy = busyId === item.id;
              const shortId = item.id.slice(0, 8);
              const showUpdatedAt =
                item.updated_at &&
                item.created_at &&
                item.updated_at !== item.created_at;

              return (
                <article key={item.id} className="admin-partnership-card">
                  <div className="admin-partnership-card-top">
                    <div className="admin-partnership-org">
                      <Building2
                        size={17}
                        className="shrink-0 text-amber-600 dark:text-amber-300"
                        aria-hidden="true"
                      />
                      <h3>{item.organization}</h3>
                      <span
                        className={`admin-partnership-status-pill is-${statusInfo.tone}`}
                      >
                        {statusInfo.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isRowBusy && (
                        <span className="inline-flex items-center gap-1 text-xs text-muted">
                          <RefreshCw size={12} className="animate-spin" />
                          Đang lưu…
                        </span>
                      )}
                      <select
                        aria-label={`Trạng thái đề xuất ${item.organization}`}
                        value={item.status}
                        disabled={isRowBusy || loading}
                        onChange={(event) =>
                          void changeStatus(
                            item,
                            event.target.value as PartnershipStatus,
                          )
                        }
                        className="admin-partnership-status-select"
                      >
                        <option value="NEW">Đã tiếp nhận</option>
                        <option value="REVIEWING">Đang xem xét</option>
                        <option value="CLOSED">Đã đóng</option>
                      </select>
                    </div>
                  </div>

                  <div className="admin-partnership-card-meta">
                    {item.users?.email && (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span className="break-all">{item.users.email}</span>
                        <button
                          type="button"
                          className="admin-membership-copy-btn"
                          title="Sao chép email đối tác"
                          aria-label={`Sao chép email ${item.users.email}`}
                          onClick={() =>
                            copyText(item.users!.email, "email đối tác")
                          }
                        >
                          <Copy size={11} />
                        </button>
                        {mailtoHref && (
                          <a
                            href={mailtoHref}
                            className="admin-partnership-mailto-link"
                          >
                            <Mail size={12} aria-hidden="true" />
                            Gửi email
                          </a>
                        )}
                      </span>
                    )}

                    {item.created_at && (
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} aria-hidden="true" />
                        Gửi lúc: {formatDate(item.created_at)}
                      </span>
                    )}

                    {showUpdatedAt && (
                      <span className="inline-flex items-center gap-1">
                        Cập nhật: {formatDate(item.updated_at)}
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1 font-mono text-xs">
                      <span title={item.id}>Mã hồ sơ: {shortId}</span>
                      <button
                        type="button"
                        className="admin-membership-copy-btn"
                        title="Sao chép mã hồ sơ đầy đủ"
                        aria-label={`Sao chép mã hồ sơ ${item.id}`}
                        onClick={() => copyText(item.id, "mã hồ sơ")}
                      >
                        <Copy size={11} />
                      </button>
                    </span>
                  </div>

                  <div className="admin-partnership-card-body">
                    {item.message}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {!isInitialLoading && !isSwitchingPage && total > 0 && (
          <nav
            aria-label="Phân trang đề xuất hợp tác"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
          >
            <span className="text-xs text-muted">
              Trang <strong className="text-ink">{page}</strong> /{" "}
              <strong className="text-ink">{totalPages}</strong> · Tổng{" "}
              {total.toLocaleString("vi-VN")} đề xuất
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                className={controlClass}
                disabled={loading || Boolean(busyId) || page <= 1}
                onClick={() => setPage((value) => value - 1)}
              >
                Trang trước
              </button>

              <button
                type="button"
                className={controlClass}
                disabled={loading || Boolean(busyId) || page >= totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                Trang sau
              </button>
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}
