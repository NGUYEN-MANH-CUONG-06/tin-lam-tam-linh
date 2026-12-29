import { useEffect, useMemo, useRef, useState } from "react";
import {
  Clock3,
  Copy,
  Download,
  ExternalLink,
  LayoutGrid,
  List,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  UsersRound,
  X,
} from "lucide-react";
import {
  loadAdminList,
  type AdminPage,
  type AdminRecord,
} from "../data/adminService";
import { toast } from "../components/ui/Toast";
import {
  buildInterestReplyMailto,
  escapeInterestCsvCell,
  formatInterestEmailsForCopy,
  formatInterestResultRange,
  summarizeMembershipInterests,
  type MembershipInterestRow,
} from "./membershipInterestAdminHelpers";

type InterestRecord = AdminRecord & MembershipInterestRow;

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

export function AdminMembershipInterestsPanel() {
  const [data, setData] = useState<AdminPage<InterestRecord> | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [searchDraft, setSearchDraft] = useState("");
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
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

  const currentKey = `${page}|${query}`;

  useEffect(() => {
    const version = ++versionRef.current;
    setLoading(true);
    setError("");

    void loadAdminList<InterestRecord>("membership-interests", page, query)
      .then((result) => {
        if (!mountedRef.current || version !== versionRef.current) return;
        setData(result);
        setLoadedKey(currentKey);
      })
      .catch((cause: unknown) => {
        if (!mountedRef.current || version !== versionRef.current) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Không tải được danh sách quan tâm hội viên.",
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
  }, [page, query, reload, currentKey]);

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

  const summary = useMemo(() => summarizeMembershipInterests(items), [items]);

  const copyVisibleEmails = () => {
    const formatted = formatInterestEmailsForCopy(items);
    if (!formatted) return;
    const count = formatted.split(", ").length;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(formatted)
        .then(() => {
          toast.success(
            `Đã sao chép ${count} email ở trang ${page}.`,
            "Đã sao chép danh sách",
          );
        })
        .catch(() => {
          toast.error(
            "Không thể sao chép danh sách email.",
            "Sao chép thất bại",
          );
        });
    } else {
      toast.info(formatted, "Sao chép thủ công");
    }
  };

  const exportCurrentPageCsv = () => {
    if (!items.length) return;
    const headers = ["Email", "ThoiGianDangKy", "MaBanGhi"];
    const rows = items.map((row) =>
      [row.email, row.created_at, row.id].map(escapeInterestCsvCell).join(","),
    );
    const csv = `\uFEFF${headers.map(escapeInterestCsvCell).join(",")}\n${rows.join("\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `quan-tam-hoi-vien-trang-${page}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(
      `Đã xuất ${items.length} lượt đăng ký ở trang ${page} sang CSV.`,
      "Xuất CSV thành công",
    );
  };

  const resetSearch = () => {
    setSearchDraft("");
    setQuery("");
    setPage(1);
    setReload((v) => v + 1);
  };

  const isInitialLoading = loadedKey === null && loading;
  const isSwitchingQuery =
    loading && loadedKey !== null && loadedKey !== currentKey;
  const isRefreshingSameKey =
    loading && loadedKey !== null && loadedKey === currentKey;
  const isMultiPage = total > pageSize;
  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";

  return (
    <div className="admin-interests-panel">
      {/* 1. 3-card KPI Deck */}
      <div className="admin-content-deck admin-interests-deck">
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
              <span className="deck-eyebrow">TỔNG ĐĂNG KÝ QUAN TÂM</span>
              <div className="deck-main-num">
                <strong>{total.toLocaleString("vi-VN")}</strong>
                <small>lượt</small>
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
                {query
                  ? `Khớp từ khóa "${query}"`
                  : "Toàn bộ email tự nguyện đăng ký"}
              </span>
            </div>

            <div className="admin-deck-stat-card">
              <span className="deck-eyebrow">ĐĂNG KÝ 7 NGÀY QUA</span>
              <div className="deck-main-num">
                <strong>
                  {summary.recent7dCount.toLocaleString("vi-VN")}
                </strong>
                <small>lượt mới</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${items.length > 0 ? Math.round((summary.recent7dCount / items.length) * 100) : 0}%`,
                    background: "var(--admin-emerald)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {isMultiPage
                  ? "Tính trên trang hiện tại"
                  : "Lượt đăng ký mới trong tuần"}
              </span>
            </div>

            <div className="admin-deck-stat-card">
              <span className="deck-eyebrow">ĐĂNG KÝ GẦN NHẤT</span>
              <div className="deck-main-num">
                <strong
                  title={
                    summary.latestCreatedAt
                      ? formatDateTime(summary.latestCreatedAt)
                      : undefined
                  }
                >
                  {formatDateShort(summary.latestCreatedAt)}
                </strong>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: summary.latestCreatedAt ? "100%" : "0%",
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {summary.uniqueDomains > 0
                  ? `${summary.uniqueDomains} tên miền email trên trang`
                  : "Cập nhật tự động theo thời gian thực"}
              </span>
            </div>
          </>
        )}
      </div>

      {/* 2. Privacy Callout */}
      <div className="admin-interests-privacy-bar" role="note">
        <ShieldCheck
          size={17}
          className="shrink-0 text-emerald-700 dark:text-emerald-300"
          aria-hidden="true"
        />
        <p>
          Danh sách chỉ gồm người dùng tự nguyện để lại email nhận tin về Gói
          hội viên, chưa kích hoạt thanh toán hay quyền lợi. Hệ thống tự động
          xóa email khỏi danh sách khi người dùng xóa tài khoản.
        </p>
      </div>

      {/* 3. Main List Section */}
      <section
        className={`admin-interests-section ${isRefreshingSameKey ? "is-refreshing" : ""}`}
        aria-label="Danh sách email quan tâm hội viên"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setQuery(searchDraft.trim());
              setReload((v) => v + 1);
            }}
          >
            <div className="relative min-w-[240px]">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                placeholder="Tìm theo email đăng ký…"
                aria-label="Tìm theo email đăng ký"
                className="w-full pl-9 pr-8"
              />
              {searchDraft && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={resetSearch}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <button type="submit" disabled={loading} className={controlClass}>
              Tìm
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="admin-interests-view-toggle"
              role="group"
              aria-label="Chế độ hiển thị danh sách"
            >
              <button
                type="button"
                aria-pressed={viewMode === "table"}
                className={`admin-interests-view-btn ${viewMode === "table" ? "is-active" : ""}`}
                onClick={() => setViewMode("table")}
              >
                <List size={14} aria-hidden="true" />
                Bảng
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "grid"}
                className={`admin-interests-view-btn ${viewMode === "grid" ? "is-active" : ""}`}
                onClick={() => setViewMode("grid")}
              >
                <LayoutGrid size={14} aria-hidden="true" />
                Thẻ
              </button>
            </div>

            <button
              type="button"
              disabled={loading || !items.length}
              onClick={copyVisibleEmails}
              className={`${controlClass} inline-flex items-center gap-1.5 font-medium`}
            >
              <Copy size={14} aria-hidden="true" />
              Sao chép email
            </button>

            <button
              type="button"
              disabled={loading || !items.length}
              onClick={exportCurrentPageCsv}
              className={`${controlClass} inline-flex items-center gap-1.5 font-medium`}
            >
              <Download size={14} aria-hidden="true" />
              Xuất CSV
            </button>

            <button
              type="button"
              disabled={loading}
              aria-label="Làm mới danh sách quan tâm hội viên"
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

        {!isInitialLoading && !isSwitchingQuery && (
          <div className="admin-result-context-bar">
            <div className="admin-result-context-meta">
              <span>
                {formatInterestResultRange(page, pageSize, total, items.length)}
              </span>
              {query && (
                <span className="admin-context-pill">
                  Từ khóa: &ldquo;{query}&rdquo;
                </span>
              )}
            </div>
            {query && (
              <button
                type="button"
                className="admin-inline-link-btn"
                onClick={resetSearch}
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

        {(isInitialLoading || isSwitchingQuery) && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 text-sm text-muted"
          >
            <RefreshCw size={15} className="animate-spin" /> Đang tải danh sách
            quan tâm hội viên…
          </p>
        )}

        {!isInitialLoading &&
          !isSwitchingQuery &&
          !error &&
          items.length === 0 &&
          (query ? (
            <div className="admin-interests-empty">
              <p>Không tìm thấy email khớp &ldquo;{query}&rdquo;.</p>
              <button
                type="button"
                className="admin-inline-link-btn mt-2"
                onClick={resetSearch}
              >
                Xóa tìm kiếm
              </button>
            </div>
          ) : (
            <div className="admin-interests-empty">
              <span className="admin-interests-empty-icon" aria-hidden="true">
                <UsersRound size={24} />
              </span>
              <h3>Chưa có lượt đăng ký quan tâm nào</h3>
              <p>
                Khi người dùng tự nguyện để lại email tại mục đăng ký nhận tin
                Gói hội viên, thông tin sẽ xuất hiện tại đây để bạn liên hệ cập
                nhật.
              </p>
            </div>
          ))}

        {!isInitialLoading &&
          !isSwitchingQuery &&
          items.length > 0 &&
          viewMode === "table" && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase tracking-wider text-muted">
                    <th className="px-3 py-2.5">Email người dùng</th>
                    <th className="px-3 py-2.5">Trạng thái đăng ký</th>
                    <th className="px-3 py-2.5">Thời gian đăng ký</th>
                    <th className="px-3 py-2.5 text-right">
                      Thao tác liên hệ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((row) => {
                    const mailtoHref = buildInterestReplyMailto(row.email);
                    return (
                      <tr key={row.id} className="hover:bg-surface-soft/50">
                        <td className="px-3 py-3">
                          <div className="inline-flex items-center gap-2 font-semibold break-all">
                            <Mail
                              size={15}
                              className="shrink-0 text-amber-600 dark:text-amber-300"
                              aria-hidden="true"
                            />
                            <span>{row.email}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span className="admin-interest-badge">
                            Đăng ký nhận cập nhật
                          </span>
                        </td>
                        <td className="px-3 py-3 text-xs text-muted">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock3 size={13} aria-hidden="true" />
                            {formatDateTime(row.created_at)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              className="admin-membership-copy-btn"
                              title="Sao chép email"
                              aria-label={`Sao chép email ${row.email}`}
                              onClick={() => copyText(row.email, "email")}
                            >
                              <Copy size={13} />
                            </button>
                            {mailtoHref && (
                              <a
                                href={mailtoHref}
                                className="admin-interest-mailto-link"
                              >
                                <ExternalLink size={12} aria-hidden="true" />
                                Gửi email
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

        {!isInitialLoading &&
          !isSwitchingQuery &&
          items.length > 0 &&
          viewMode === "grid" && (
            <div className="admin-interests-grid">
              {items.map((row) => {
                const mailtoHref = buildInterestReplyMailto(row.email);
                return (
                  <article key={row.id} className="admin-interest-card">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="admin-interest-badge">
                        Đăng ký nhận cập nhật
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                        <Clock3 size={12} aria-hidden="true" />
                        {formatDateTime(row.created_at)}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-2 font-semibold break-all text-ink">
                      <Mail
                        size={16}
                        className="shrink-0 text-amber-600 dark:text-amber-300"
                        aria-hidden="true"
                      />
                      <span>{row.email}</span>
                    </div>

                    <p className="mt-2 text-xs text-muted leading-relaxed">
                      Người dùng tự nguyện nhận cập nhật kế hoạch Gói hội viên.
                      Chưa có thanh toán hay kích hoạt quyền lợi.
                    </p>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
                        onClick={() => copyText(row.email, "email")}
                      >
                        <Copy size={13} aria-hidden="true" />
                        Sao chép email
                      </button>
                      {mailtoHref && (
                        <a
                          href={mailtoHref}
                          className="admin-interest-mailto-link"
                        >
                          <ExternalLink size={12} aria-hidden="true" />
                          Gửi email
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

        {!isInitialLoading && !isSwitchingQuery && total > 0 && (
          <nav
            aria-label="Phân trang quan tâm hội viên"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
          >
            <span className="text-xs text-muted">
              Trang <strong className="text-ink">{page}</strong> /{" "}
              <strong className="text-ink">{totalPages}</strong> · Tổng{" "}
              {total.toLocaleString("vi-VN")} lượt đăng ký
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
