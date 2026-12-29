import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  Globe,
  Info,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { toast } from "../components/ui/Toast";
import {
  GIFT_DESC_MAX,
  GIFT_DESC_MIN,
  GIFT_NAME_MAX,
  GIFT_NAME_MIN,
  GIFT_PARTNER_MAX,
  GIFT_PARTNER_MIN,
  GIFT_URL_MAX,
  filterPartnerGifts,
  formatPartnerGiftResultRange,
  parsePartnerHttpsUrl,
  summarizePartnerGifts,
  validatePartnerGiftForm,
  type PartnerGiftFormValues,
  type PartnerGiftRow,
  type PartnerGiftVisibilityFilter,
} from "./partnerGiftAdminHelpers";

interface GiftPage {
  items: PartnerGiftRow[];
  total: number;
  page: number;
  pageSize: number;
}

const VISIBILITY_TABS: Array<{
  value: PartnerGiftVisibilityFilter;
  label: string;
}> = [
  { value: "ALL", label: "Tất cả" },
  { value: "ACTIVE", label: "Đang hiển thị" },
  { value: "HIDDEN", label: "Đang ẩn" },
];

function emptyForm(): PartnerGiftFormValues {
  return {
    name: "",
    description: "",
    partner_name: "",
    purchase_url: "",
    active: false,
  };
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleString("vi-VN");
}

export function AdminPartnerGiftsPanel() {
  const [data, setData] = useState<GiftPage | null>(null);
  const [loadedPage, setLoadedPage] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [togglingId, setTogglingId] = useState("");
  const [editing, setEditing] = useState<PartnerGiftRow | null>(null);
  const [form, setForm] = useState<PartnerGiftFormValues>(emptyForm);
  const [visibilityFilter, setVisibilityFilter] =
    useState<PartnerGiftVisibilityFilter>("ALL");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const lockRef = useRef(false);
  const versionRef = useRef(0);
  const mountedRef = useRef(false);
  const formSectionRef = useRef<HTMLElement | null>(null);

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

    void apiRequest<GiftPage>(`/partner-gifts/admin?page=${page}`)
      .then((result) => {
        if (mountedRef.current && version === versionRef.current) {
          setData(result);
          setLoadedPage(result.page || page);
        }
      })
      .catch((cause: unknown) => {
        if (mountedRef.current && version === versionRef.current) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Không tải được danh sách hộp quà.",
          );
        }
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

  function resetForm() {
    setEditing(null);
    setForm(emptyForm());
  }

  function editGift(gift: PartnerGiftRow) {
    if (lockRef.current) return;

    setEditing(gift);
    setForm({
      name: gift.name,
      description: gift.description,
      partner_name: gift.partner_name,
      purchase_url: gift.purchase_url,
      active: gift.active,
    });
    setError("");
    setMessage("");
    formSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  async function save() {
    if (lockRef.current || loading) return;

    const validation = validatePartnerGiftForm(form);
    if (!validation.valid) {
      setError(validation.error);
      toast.warning(validation.error, "Thiếu thông tin hợp lệ");
      return;
    }

    const values = {
      name: form.name.trim(),
      description: form.description.trim(),
      partner_name: form.partner_name.trim(),
      purchase_url: form.purchase_url.trim(),
    };

    lockRef.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      await apiRequest<PartnerGiftRow>(
        editing
          ? `/partner-gifts/admin/${encodeURIComponent(editing.id)}`
          : "/partner-gifts/admin",
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(
            editing
              ? {
                  ...values,
                  active: form.active,
                  version: editing.version,
                }
              : values,
          ),
        },
      );

      if (!mountedRef.current) return;

      const okMsg = editing
        ? "Đã cập nhật hộp quà."
        : "Đã tạo hộp quà ở trạng thái ẩn.";
      setMessage(okMsg);
      toast.success(okMsg, editing ? "Cập nhật thành công" : "Đã tạo bản ẩn");
      resetForm();
      setReload((current) => current + 1);
    } catch (cause: unknown) {
      if (mountedRef.current) {
        const errMsg =
          cause instanceof Error ? cause.message : "Không lưu được hộp quà.";
        setError(errMsg);
        toast.error(errMsg, "Lưu chưa thành công");
      }
    } finally {
      lockRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }

  async function toggleGiftVisibility(gift: PartnerGiftRow) {
    if (lockRef.current || loading) return;

    lockRef.current = true;
    setTogglingId(gift.id);
    setError("");
    setMessage("");

    const nextActive = !gift.active;

    try {
      const updated = await apiRequest<PartnerGiftRow>(
        `/partner-gifts/admin/${encodeURIComponent(gift.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            name: gift.name,
            description: gift.description,
            partner_name: gift.partner_name,
            purchase_url: gift.purchase_url,
            active: nextActive,
            version: gift.version,
          }),
        },
      );

      if (!mountedRef.current) return;

      if (editing && editing.id === gift.id) {
        setEditing(updated);
        setForm((current) => ({ ...current, active: updated.active }));
      }

      const okMsg = nextActive
        ? `Đã bật hiển thị "${gift.name}".`
        : `Đã tạm ẩn "${gift.name}".`;
      setMessage(okMsg);
      toast.success(okMsg, "Đã cập nhật trạng thái");
      setReload((current) => current + 1);
    } catch (cause: unknown) {
      if (mountedRef.current) {
        const errMsg =
          cause instanceof Error
            ? cause.message
            : "Không cập nhật được trạng thái hiển thị.";
        setError(errMsg);
        toast.error(errMsg, "Cập nhật thất bại");
        setReload((current) => current + 1);
      }
    } finally {
      lockRef.current = false;
      if (mountedRef.current) setTogglingId("");
    }
  }

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageSize = data?.pageSize ?? 20;
  const stats = useMemo(() => summarizePartnerGifts(items), [items]);
  const filteredItems = useMemo(
    () => filterPartnerGifts(items, visibilityFilter, search),
    [items, visibilityFilter, search],
  );

  const urlPreview = useMemo(
    () => parsePartnerHttpsUrl(form.purchase_url),
    [form.purchase_url],
  );
  const descLength = form.description.trim().length;
  const descRemaining = Math.max(0, GIFT_DESC_MIN - descLength);

  const disabled = loading || busy || togglingId !== "";
  const isInitialLoading = loadedPage === null && loading;
  const isSwitchingPage =
    loading && loadedPage !== null && loadedPage !== page;
  const isRefreshingSamePage =
    loading && loadedPage !== null && loadedPage === page;
  const isMultiPage = total > pageSize;
  const hasFilters = visibilityFilter !== "ALL" || Boolean(search.trim());
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const activeFilterLabel =
    VISIBILITY_TABS.find((tab) => tab.value === visibilityFilter)?.label ??
    visibilityFilter;
  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";
  const denom = Math.max(1, items.length);

  return (
    <div className="admin-partner-gifts-panel">
      {/* 1. 4-card KPI Deck */}
      <div className="admin-content-deck admin-partner-gifts-deck">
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
              className={`admin-deck-stat-card is-clickable ${visibilityFilter === "ALL" ? "is-selected" : ""}`}
              onClick={() => setVisibilityFilter("ALL")}
              title="Hiển thị tất cả hộp quà trên trang"
            >
              <span className="deck-eyebrow">TỔNG HỘP QUÀ</span>
              <div className="deck-main-num">
                <strong>{total.toLocaleString("vi-VN")}</strong>
                <small>sản phẩm</small>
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
              <span className="deck-sub">Toàn bộ danh mục đối tác</span>
            </button>

            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${visibilityFilter === "ACTIVE" ? "is-selected" : ""}`}
              onClick={() =>
                setVisibilityFilter(
                  visibilityFilter === "ACTIVE" ? "ALL" : "ACTIVE",
                )
              }
              title="Lọc hộp quà đang hiển thị trên trang hiện tại"
            >
              <span className="deck-eyebrow">ĐANG HIỂN THỊ</span>
              <div className="deck-main-num">
                <strong>{stats.activeCount.toLocaleString("vi-VN")}</strong>
                <small>sản phẩm</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${items.length > 0 ? Math.round((stats.activeCount / denom) * 100) : 0}%`,
                    background: "var(--admin-emerald)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {isMultiPage
                  ? "Trên trang hiện tại"
                  : "Hiển thị tại trang Gói hội viên"}
              </span>
            </button>

            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${visibilityFilter === "HIDDEN" ? "is-selected" : ""}`}
              onClick={() =>
                setVisibilityFilter(
                  visibilityFilter === "HIDDEN" ? "ALL" : "HIDDEN",
                )
              }
              title="Lọc hộp quà đang ẩn trên trang hiện tại"
            >
              <span className="deck-eyebrow">ĐANG ẨN</span>
              <div className="deck-main-num">
                <strong>{stats.hiddenCount.toLocaleString("vi-VN")}</strong>
                <small>sản phẩm</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: `${items.length > 0 ? Math.round((stats.hiddenCount / denom) * 100) : 0}%`,
                    background: "var(--admin-muted)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {isMultiPage
                  ? "Trên trang hiện tại"
                  : "Bản nháp / tạm ẩn với khách"}
              </span>
            </button>

            <div className="admin-deck-stat-card">
              <span className="deck-eyebrow">ĐỐI TÁC CUNG CẤP</span>
              <div className="deck-main-num">
                <strong>
                  {stats.uniquePartnerCount.toLocaleString("vi-VN")}
                </strong>
                <small>đối tác</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: stats.uniquePartnerCount > 0 ? "100%" : "0%",
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {isMultiPage
                  ? "Trên trang hiện tại"
                  : "Đơn vị cung cấp hộp quà"}
              </span>
            </div>
          </>
        )}
      </div>

      {/* 2. Create / Edit Form Section */}
      <section
        ref={formSectionRef}
        className="admin-partner-gifts-section"
        aria-label={editing ? "Chỉnh sửa hộp quà" : "Thêm hộp quà mới"}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="admin-payment-icon-badge" aria-hidden="true">
              {editing ? <Edit3 size={18} /> : <Gift size={18} />}
            </span>
            <div>
              <h2>{editing ? "Chỉnh sửa hộp quà" : "Thêm hộp quà mới"}</h2>
              <p className="mt-1 text-xs text-muted">
                {editing
                  ? `Đang cập nhật "${editing.name}" — nếu gặp lỗi phiên bản, hãy tải lại danh sách trước khi sửa.`
                  : "Hộp quà mới sẽ được tạo ở trạng thái ẩn để bạn rà soát trước khi công khai."}
              </p>
            </div>
          </div>

          {editing && (
            <div className="flex items-center gap-2">
              <span className="admin-partner-gift-version-pill">
                Phiên bản v{editing.version}
              </span>
              <button
                type="button"
                className="admin-secondary-button"
                disabled={disabled}
                onClick={resetForm}
              >
                Hủy chỉnh sửa
              </button>
            </div>
          )}
        </div>

        <div className="admin-partner-gifts-policy" role="note">
          <Info size={16} className="shrink-0" aria-hidden="true" />
          <p>
            Chỉ đăng sản phẩm của đối tác đã xác nhận và thuộc tên miền được hệ
            thống phê duyệt. Khách mua hàng trực tiếp tại website đối tác; giá,
            giao hàng và đổi trả do đối tác phụ trách. Phiên bản hiện tại chưa
            hỗ trợ tải ảnh.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-danger"
          >
            {error}
          </p>
        )}

        {message && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-200"
          >
            <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
            <span>{message}</span>
          </p>
        )}

        <form
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset disabled={disabled} className="admin-partner-gift-form-grid">
            <label className="admin-partner-gift-field span-6">
              <span>Tên hộp quà *</span>
              <input
                required
                minLength={GIFT_NAME_MIN}
                maxLength={GIFT_NAME_MAX}
                placeholder="Ví dụ: Hộp quà Trà Sen & Gốm Bát Tràng"
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
              />
            </label>

            <label className="admin-partner-gift-field span-6">
              <span>Tên đối tác cung cấp *</span>
              <input
                required
                minLength={GIFT_PARTNER_MIN}
                maxLength={GIFT_PARTNER_MAX}
                placeholder="Ví dụ: Hợp tác xã Trà Việt"
                value={form.partner_name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    partner_name: event.target.value,
                  }))
                }
              />
            </label>

            <div className="admin-partner-gift-field span-12">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="partner-gift-url">
                  Liên kết sản phẩm tại đối tác (HTTPS) *
                </label>
                {urlPreview.valid ? (
                  <span className="admin-partner-gift-domain-chip is-valid">
                    <Globe size={12} aria-hidden="true" />
                    {urlPreview.hostname}
                  </span>
                ) : form.purchase_url.trim() ? (
                  <span className="admin-partner-gift-domain-chip is-invalid">
                    Cần URL https:// hợp lệ (không port/user)
                  </span>
                ) : null}
              </div>
              <input
                id="partner-gift-url"
                required
                type="url"
                maxLength={GIFT_URL_MAX}
                placeholder="https://ten-mien-doi-tac.vn/san-pham"
                value={form.purchase_url}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    purchase_url: event.target.value,
                  }))
                }
              />
            </div>

            <div className="admin-partner-gift-field span-12">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="partner-gift-desc">Mô tả sản phẩm *</label>
                <span
                  className={`text-xs font-medium ${
                    descLength >= GIFT_DESC_MIN && descLength <= GIFT_DESC_MAX
                      ? "text-emerald-700 dark:text-emerald-300"
                      : "text-muted"
                  }`}
                >
                  {descRemaining > 0
                    ? `Cần thêm ${descRemaining} ký tự để đạt tối thiểu ${GIFT_DESC_MIN} (${descLength}/${GIFT_DESC_MAX.toLocaleString("vi-VN")})`
                    : `${descLength.toLocaleString("vi-VN")}/${GIFT_DESC_MAX.toLocaleString("vi-VN")} ký tự`}
                </span>
              </div>
              <textarea
                id="partner-gift-desc"
                required
                minLength={GIFT_DESC_MIN}
                maxLength={GIFT_DESC_MAX}
                rows={4}
                placeholder="Mô tả ý nghĩa văn hóa, thành phần bên trong hộp quà và lưu ý bảo quản…"
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
            </div>

            <div className="span-12 flex flex-wrap items-center justify-between gap-3 pt-1">
              {editing ? (
                <label className="inline-flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        active: event.target.checked,
                      }))
                    }
                  />
                  <span>Hiển thị cho khách hàng</span>
                </label>
              ) : (
                <span className="admin-context-pill">
                  Sản phẩm mới sẽ được tạo ở trạng thái ẩn
                </span>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {editing && (
                  <button
                    type="button"
                    className="admin-secondary-button"
                    onClick={resetForm}
                  >
                    Hủy chỉnh sửa
                  </button>
                )}
                <button
                  type="submit"
                  className="admin-primary-button inline-flex items-center gap-1.5"
                >
                  {busy ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      Đang lưu…
                    </>
                  ) : editing ? (
                    "Lưu thay đổi"
                  ) : (
                    <>
                      <Plus size={15} aria-hidden="true" />
                      Tạo bản ẩn
                    </>
                  )}
                </button>
              </div>
            </div>
          </fieldset>
        </form>
      </section>

      {/* 3. Gift List Section */}
      <section
        className={`admin-partner-gifts-section ${isRefreshingSamePage ? "is-refreshing" : ""}`}
        aria-label="Danh sách hộp quà đối tác"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="admin-filter-tabs flex flex-wrap gap-2"
            role="tablist"
            aria-label="Lọc trạng thái hộp quà"
          >
            {VISIBILITY_TABS.map((tab) => {
              const count =
                tab.value === "ALL"
                  ? items.length
                  : tab.value === "ACTIVE"
                    ? stats.activeCount
                    : stats.hiddenCount;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={visibilityFilter === tab.value}
                  className={`admin-filter-tab ${visibilityFilter === tab.value ? "is-active" : ""}`}
                  onClick={() => setVisibilityFilter(tab.value)}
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
                  placeholder="Tìm tên hộp quà, đối tác, tên miền…"
                  aria-label="Tìm hộp quà trên trang"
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
              className={`${controlClass} inline-flex items-center gap-1.5 font-semibold hover:border-amber-600/40`}
              disabled={disabled}
              onClick={() => setReload((current) => current + 1)}
            >
              <RefreshCw
                size={14}
                className={loading ? "animate-spin" : ""}
                aria-hidden="true"
              />
              Tải lại danh sách
            </button>
          </div>
        </div>

        {!isInitialLoading && !isSwitchingPage && (
          <div className="admin-result-context-bar">
            <div className="admin-result-context-meta">
              <span>
                {formatPartnerGiftResultRange(
                  page,
                  pageSize,
                  total,
                  items.length,
                )}
              </span>
              {visibilityFilter !== "ALL" && (
                <span className="admin-context-pill">
                  Trạng thái: {activeFilterLabel}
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
                  setVisibilityFilter("ALL");
                  setSearch("");
                }}
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        )}

        {(isInitialLoading || isSwitchingPage) && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 text-sm text-muted"
          >
            <RefreshCw size={15} className="animate-spin" /> Đang tải hộp quà…
          </p>
        )}

        {!isInitialLoading && !isSwitchingPage && total === 0 && (
          <div className="admin-partner-gifts-empty">
            <span className="admin-partnerships-empty-icon" aria-hidden="true">
              <Gift size={24} />
            </span>
            <h3>Chưa có hộp quà đối tác nào</h3>
            <p>
              Hãy điền thông tin ở biểu mẫu phía trên để tạo hộp quà đầu tiên ở
              trạng thái ẩn, sau đó bật hiển thị khi đã rà soát xong liên kết và
              mô tả.
            </p>
          </div>
        )}

        {!isInitialLoading &&
          !isSwitchingPage &&
          total > 0 &&
          filteredItems.length === 0 && (
            <div className="admin-partner-gifts-empty">
              <p>Không có hộp quà khớp bộ lọc hiện tại trên trang này.</p>
              <button
                type="button"
                className="admin-inline-link-btn mt-2"
                onClick={() => {
                  setVisibilityFilter("ALL");
                  setSearch("");
                }}
              >
                Đặt lại bộ lọc
              </button>
            </div>
          )}

        {!isInitialLoading && !isSwitchingPage && filteredItems.length > 0 && (
          <div className="mt-4 space-y-3">
            {filteredItems.map((gift) => {
              const isEditingThis = editing?.id === gift.id;
              const isTogglingThis = togglingId === gift.id;
              const urlInfo = parsePartnerHttpsUrl(gift.purchase_url);

              return (
                <article
                  key={gift.id}
                  className={`admin-partner-gift-card ${isEditingThis ? "is-editing" : ""}`}
                >
                  <div className="admin-partner-gift-card-top">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <h3>{gift.name}</h3>
                      <span
                        className={`admin-partner-gift-status-pill ${gift.active ? "is-active" : "is-hidden"}`}
                      >
                        {gift.active ? "Đang hiển thị" : "Đã ẩn"}
                      </span>
                      <span className="admin-partner-gift-version-pill">
                        v{gift.version}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className={`${controlClass} inline-flex items-center gap-1.5 text-xs font-semibold`}
                        disabled={disabled}
                        onClick={() => void toggleGiftVisibility(gift)}
                      >
                        {isTogglingThis ? (
                          <RefreshCw size={13} className="animate-spin" />
                        ) : gift.active ? (
                          <EyeOff size={13} aria-hidden="true" />
                        ) : (
                          <Eye size={13} aria-hidden="true" />
                        )}
                        {gift.active ? "Ẩn" : "Hiển thị"}
                      </button>

                      <button
                        type="button"
                        className={`${controlClass} inline-flex items-center gap-1.5 text-xs font-semibold`}
                        disabled={disabled}
                        onClick={() => editGift(gift)}
                      >
                        <Edit3 size={13} aria-hidden="true" />
                        Chỉnh sửa
                      </button>
                    </div>
                  </div>

                  <div className="admin-partner-gift-card-meta">
                    <span>
                      Đối tác:{" "}
                      <strong className="text-ink">{gift.partner_name}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <a
                        href={gift.purchase_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="admin-partner-gift-url-link"
                        title={gift.purchase_url}
                      >
                        <ExternalLink size={12} aria-hidden="true" />
                        {urlInfo.valid ? urlInfo.hostname : gift.purchase_url}
                      </a>
                      <button
                        type="button"
                        className="admin-membership-copy-btn"
                        title="Sao chép liên kết sản phẩm"
                        aria-label={`Sao chép liên kết ${gift.name}`}
                        onClick={() =>
                          copyText(gift.purchase_url, "liên kết sản phẩm")
                        }
                      >
                        <Copy size={11} />
                      </button>
                    </span>
                    {(gift.updated_at || gift.created_at) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {gift.updated_at ? "Cập nhật: " : "Tạo lúc: "}
                          {formatDate(gift.updated_at ?? gift.created_at)}
                        </span>
                      </>
                    )}
                  </div>

                  <p className="admin-partner-gift-desc">{gift.description}</p>
                </article>
              );
            })}
          </div>
        )}

        {!isInitialLoading && !isSwitchingPage && total > 0 && (
          <nav
            aria-label="Phân trang hộp quà"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
          >
            <span className="text-xs text-muted">
              Trang <strong className="text-ink">{page}</strong> /{" "}
              <strong className="text-ink">{totalPages}</strong> · Tổng{" "}
              {total.toLocaleString("vi-VN")} hộp quà
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                className={controlClass}
                disabled={disabled || page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Trang trước
              </button>
              <button
                type="button"
                className={controlClass}
                disabled={disabled || page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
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
