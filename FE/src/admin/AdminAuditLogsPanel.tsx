import { useEffect, useMemo, useRef, useState } from "react";
import {
  Clock3,
  Code2,
  Copy,
  Download,
  FileText,
  RefreshCw,
  Search,
  Shield,
  User,
  X,
} from "lucide-react";
import {
  loadAdminList,
  type AdminPage,
  type AdminRecord,
} from "../data/adminService";
import { toast } from "../components/ui/Toast";
import {
  countAuditCategories,
  describeAuditAction,
  escapeAuditCsvCell,
  filterAuditEntries,
  formatAuditResultRange,
  formatAuditTargetType,
  summarizeAuditDetails,
  type AuditCategoryFilter,
  type AuditLogEntry,
} from "./auditLogAdminHelpers";

type AuditRecord = AdminRecord & AuditLogEntry;

const CATEGORY_TABS: Array<{ value: AuditCategoryFilter; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "content", label: "Nội dung" },
  { value: "commerce", label: "Tài chính & Đối tác" },
  { value: "system", label: "Tài khoản & Hệ thống" },
];

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleString("vi-VN");
}

export function AdminAuditLogsPanel() {
  const [data, setData] = useState<AdminPage<AuditRecord> | null>(null);
  const [loadedPage, setLoadedPage] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [categoryFilter, setCategoryFilter] =
    useState<AuditCategoryFilter>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  const versionRef = useRef(0);
  const mountedRef = useRef(false);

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

    void loadAdminList<AuditRecord>("audit-logs", page, "")
      .then((result) => {
        if (!mountedRef.current || version !== versionRef.current) return;
        setData(result);
        setLoadedPage(result.pagination.page || page);
      })
      .catch((cause: unknown) => {
        if (!mountedRef.current || version !== versionRef.current) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Không tải được nhật ký quản trị.",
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

  const items = data?.items ?? [];
  const total = data?.pagination.total ?? 0;
  const pageSize = data?.pagination.pageSize ?? 25;
  const totalPages = Math.max(
    1,
    data?.pagination.pageCount ?? Math.ceil(total / Math.max(1, pageSize)),
  );

  const counts = useMemo(() => countAuditCategories(items), [items]);
  const filteredItems = useMemo(
    () => filterAuditEntries(items, categoryFilter, search),
    [items, categoryFilter, search],
  );

  const exportCurrentPageCsv = () => {
    if (!filteredItems.length) return;
    const headers = [
      "ThoiGian",
      "NguoiThucHien",
      "HanhDong",
      "PhanMuc",
      "MaMucTieu",
      "TomTat",
      "GhiChu",
    ];
    const rows = filteredItems.map((item) => {
      const actionInfo = describeAuditAction(item.action);
      const summary = summarizeAuditDetails(item.details);
      return [
        item.created_at,
        item.users?.full_name || "Quản trị viên",
        actionInfo.label,
        formatAuditTargetType(item.target_type),
        item.target_id,
        summary.lines.join(" | "),
        summary.note ?? "",
      ]
        .map(escapeAuditCsvCell)
        .join(",");
    });
    const csv = `\uFEFF${headers.map(escapeAuditCsvCell).join(",")}\n${rows.join("\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `nhat-ky-quan-tri-trang-${page}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(
      `Đã xuất ${filteredItems.length} bản ghi nhật ký ở trang ${page} sang CSV.`,
      "Xuất CSV thành công",
    );
  };

  const resetFilters = () => {
    setCategoryFilter("ALL");
    setSearch("");
  };

  const isInitialLoading = loadedPage === null && loading;
  const isSwitchingPage =
    loading && loadedPage !== null && loadedPage !== page;
  const isRefreshingSamePage =
    loading && loadedPage !== null && loadedPage === page;
  const isMultiPage = total > pageSize;
  const hasFilters = categoryFilter !== "ALL" || Boolean(search.trim());
  const activeCategoryLabel =
    CATEGORY_TABS.find((t) => t.value === categoryFilter)?.label ??
    categoryFilter;
  const denom = Math.max(1, items.length);
  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";

  return (
    <div className="admin-audit-panel">
      {/* 1. 4-card KPI Deck */}
      <div className="admin-content-deck admin-audit-deck">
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
              className={`admin-deck-stat-card is-clickable ${categoryFilter === "ALL" ? "is-selected" : ""}`}
              onClick={() => setCategoryFilter("ALL")}
            >
              <span className="deck-eyebrow">TỔNG BẢN GHI NHẬT KÝ</span>
              <div className="deck-main-num">
                <strong>{total.toLocaleString("vi-VN")}</strong>
                <small>bản ghi</small>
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
              <span className="deck-sub">
                Lưu vết toàn bộ thao tác quản trị
              </span>
            </button>

            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${categoryFilter === "content" ? "is-selected" : ""}`}
              onClick={() =>
                setCategoryFilter(
                  categoryFilter === "content" ? "ALL" : "content",
                )
              }
            >
              <span className="deck-eyebrow">KIỂM DUYỆT NỘI DUNG</span>
              <div className="deck-main-num">
                <strong>{counts.content.toLocaleString("vi-VN")}</strong>
                <small>bản ghi</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${items.length > 0 ? Math.round((counts.content / denom) * 100) : 0}%`,
                    background: "var(--admin-emerald)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {isMultiPage
                  ? "Trên trang hiện tại"
                  : "Biên tập, duyệt, thu hồi"}
              </span>
            </button>

            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${categoryFilter === "commerce" ? "is-selected" : ""}`}
              onClick={() =>
                setCategoryFilter(
                  categoryFilter === "commerce" ? "ALL" : "commerce",
                )
              }
            >
              <span className="deck-eyebrow">VẬN HÀNH &amp; TÀI CHÍNH</span>
              <div className="deck-main-num">
                <strong>{counts.commerce.toLocaleString("vi-VN")}</strong>
                <small>bản ghi</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${items.length > 0 ? Math.round((counts.commerce / denom) * 100) : 0}%`,
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {isMultiPage
                  ? "Trên trang hiện tại"
                  : "Đơn hàng, hội viên, đối tác"}
              </span>
            </button>

            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${categoryFilter === "system" ? "is-selected" : ""}`}
              onClick={() =>
                setCategoryFilter(
                  categoryFilter === "system" ? "ALL" : "system",
                )
              }
            >
              <span className="deck-eyebrow">TÀI KHOẢN &amp; HỆ THỐNG</span>
              <div className="deck-main-num">
                <strong>{counts.system.toLocaleString("vi-VN")}</strong>
                <small>bản ghi</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${items.length > 0 ? Math.round((counts.system / denom) * 100) : 0}%`,
                    background: "var(--admin-muted)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {isMultiPage
                  ? "Trên trang hiện tại"
                  : "Tài khoản, phân quyền, thông báo"}
              </span>
            </button>
          </>
        )}
      </div>

      {/* 2. Single-column Timeline Section */}
      <section
        className={`admin-audit-section ${isRefreshingSamePage ? "is-refreshing" : ""}`}
        aria-label="Dòng thời gian nhật ký quản trị"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="admin-filter-tabs flex flex-wrap gap-2"
            role="tablist"
            aria-label="Lọc nhóm nghiệp vụ nhật ký"
          >
            {CATEGORY_TABS.map((tab) => {
              const tabCount =
                tab.value === "ALL" ? items.length : counts[tab.value];
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={categoryFilter === tab.value}
                  className={`admin-filter-tab ${categoryFilter === tab.value ? "is-active" : ""}`}
                  onClick={() => setCategoryFilter(tab.value)}
                >
                  {tab.label}
                  {items.length > 0 ? ` (${tabCount})` : ""}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {total > 0 && (
              <div className="relative min-w-[240px]">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm người thực hiện, hành động, mã…"
                  aria-label="Tìm trong nhật ký quản trị trên trang"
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
              disabled={loading || !filteredItems.length}
              onClick={exportCurrentPageCsv}
              className={`${controlClass} inline-flex items-center gap-1.5 font-medium`}
            >
              <Download size={14} aria-hidden="true" />
              Xuất CSV
            </button>

            <button
              type="button"
              disabled={loading}
              aria-label="Làm mới nhật ký quản trị"
              title="Làm mới"
              onClick={() => setReload((v) => v + 1)}
              className={`${controlClass} inline-flex items-center justify-center`}
            >
              <RefreshCw
                size={14}
                className={loading ? "animate-spin" : ""}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {!isInitialLoading && !isSwitchingPage && (
          <div className="admin-result-context-bar">
            <div className="admin-result-context-meta">
              <span>
                {formatAuditResultRange(page, pageSize, total, items.length)}
              </span>
              {categoryFilter !== "ALL" && (
                <span className="admin-context-pill">
                  Nhóm: {activeCategoryLabel}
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

        {(isInitialLoading || isSwitchingPage) && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 text-sm text-muted"
          >
            <RefreshCw size={15} className="animate-spin" /> Đang tải nhật ký
            quản trị…
          </p>
        )}

        {!isInitialLoading && !isSwitchingPage && !error && total === 0 && (
          <div className="admin-partnerships-empty">
            <span className="admin-partnerships-empty-icon" aria-hidden="true">
              <Shield size={22} />
            </span>
            <h3>Chưa có bản ghi nhật ký nào</h3>
            <p>
              Mọi thao tác kiểm duyệt nội dung, đối soát thanh toán và phân
              quyền tài khoản sẽ tự động được ghi nhận tại đây.
            </p>
          </div>
        )}

        {!isInitialLoading &&
          !isSwitchingPage &&
          total > 0 &&
          filteredItems.length === 0 && (
            <div className="admin-partnerships-empty">
              <p>Không tìm thấy bản ghi khớp bộ lọc trên trang hiện tại.</p>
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
          <div className="admin-audit-feed">
            {filteredItems.map((item) => {
              const actionInfo = describeAuditAction(item.action);
              const targetLabel = formatAuditTargetType(item.target_type);
              const summary = summarizeAuditDetails(item.details);
              const actorName = item.users?.full_name || "Quản trị viên";
              const shortTargetId = item.target_id
                ? item.target_id.slice(0, 8)
                : "—";
              const rawJson = JSON.stringify(item.details, null, 2);

              return (
                <article key={item.id} className="admin-audit-item">
                  <div className="admin-audit-item-top">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`admin-audit-action-pill is-${actionInfo.tone}`}
                      >
                        <Shield size={12} aria-hidden="true" />
                        {actionInfo.label}
                      </span>
                      <span className="admin-audit-target-pill">
                        {targetLabel}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-xs text-muted whitespace-nowrap">
                      <Clock3 size={12} aria-hidden="true" />
                      {formatDateTime(item.created_at)}
                    </span>
                  </div>

                  <div className="admin-audit-item-meta">
                    <span className="inline-flex items-center gap-1.5">
                      <User size={12} aria-hidden="true" />
                      Người thực hiện:{" "}
                      <strong className="text-ink">{actorName}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono text-xs">
                      <span title={item.target_id}>
                        Mã mục tiêu: #{shortTargetId}
                      </span>
                      {item.target_id && (
                        <button
                          type="button"
                          className="admin-membership-copy-btn"
                          title="Sao chép mã mục tiêu đầy đủ"
                          aria-label={`Sao chép mã mục tiêu ${item.target_id}`}
                          onClick={() =>
                            copyText(item.target_id, "mã mục tiêu")
                          }
                        >
                          <Copy size={11} />
                        </button>
                      )}
                    </span>
                  </div>

                  <div className="admin-audit-summary">
                    {summary.lines.map((line, idx) => (
                      <p key={idx} className="admin-audit-summary-line">
                        {line}
                      </p>
                    ))}

                    {summary.fieldLabels.length > 0 && (
                      <div className="admin-audit-field-chips">
                        {summary.fieldLabels.slice(0, 10).map((label) => (
                          <span key={label} className="admin-audit-field-chip">
                            {label}
                          </span>
                        ))}
                        {summary.fieldLabels.length > 10 && (
                          <span className="admin-audit-field-chip">
                            +{summary.fieldLabels.length - 10} trường khác
                          </span>
                        )}
                      </div>
                    )}

                    {summary.note && (
                      <div className="admin-audit-note-box">
                        <FileText size={13} className="shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong>Ghi chú:</strong> {summary.note}
                        </span>
                      </div>
                    )}
                  </div>

                  <details className="admin-audit-json-details">
                    <summary>
                      <span className="inline-flex items-center gap-1.5">
                        <Code2 size={13} aria-hidden="true" />
                        Xem dữ liệu kỹ thuật (JSON)
                      </span>
                      <code className="text-[11px] opacity-75">
                        {item.action}
                      </code>
                    </summary>
                    <div className="mt-2">
                      <div className="mb-1.5 flex justify-end">
                        <button
                          type="button"
                          className="admin-notif-reuse-btn"
                          onClick={() => copyText(rawJson, "dữ liệu JSON")}
                        >
                          <Copy size={11} aria-hidden="true" />
                          Sao chép JSON
                        </button>
                      </div>
                      <pre className="admin-audit-json-pre">{rawJson}</pre>
                    </div>
                  </details>
                </article>
              );
            })}
          </div>
        )}

        {!isInitialLoading && !isSwitchingPage && total > 0 && (
          <nav
            aria-label="Phân trang nhật ký quản trị"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
          >
            <span className="text-xs text-muted">
              Trang <strong className="text-ink">{page}</strong> /{" "}
              <strong className="text-ink">{totalPages}</strong> · Tổng{" "}
              {total.toLocaleString("vi-VN")} bản ghi
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                className={controlClass}
                disabled={loading || page <= 1}
                onClick={() => setPage((value) => value - 1)}
              >
                Trang trước
              </button>
              <button
                type="button"
                className={controlClass}
                disabled={loading || page >= totalPages}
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
