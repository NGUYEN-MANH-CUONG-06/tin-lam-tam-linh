import { FormEvent, useEffect, useRef, useState } from "react";
import { Crown, Plus, RefreshCw, Search, X } from "lucide-react";
import { apiRequest } from "../lib/api";

interface MembershipRow {
  id: string;
  user_id: string;
  status: "ACTIVE" | "EXPIRED" | "CANCELLED";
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

const statusLabels: Record<string, string> = {
  ACTIVE: "Đang hiệu lực",
  EXPIRED: "Hết hạn",
  CANCELLED: "Đã hủy",
};

const statusBadges: Record<string, string> = {
  ACTIVE: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  EXPIRED: "border-stone-500/30 bg-stone-500/10 text-muted",
  CANCELLED: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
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
  const [grantPlan, setGrantPlan] = useState<"TAM_AN_MONTHLY" | "TAM_AN_YEARLY">("TAM_AN_MONTHLY");
  const [grantDays, setGrantDays] = useState("30");
  const [grantNote, setGrantNote] = useState("");
  const [granting, setGranting] = useState(false);

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState<MembershipRow | null>(null);
  const [cancelNote, setCancelNote] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const versionRef = useRef(0);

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
          setError(cause instanceof Error ? cause.message : "Không thể tải danh sách hội viên.");
        }
      })
      .finally(() => {
        if (version === versionRef.current) setLoading(false);
      });
    return () => {
      versionRef.current += 1;
    };
  }, [page, query, statusFilter, reload]);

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
      const result = await apiRequest<{ user: { email: string }; days: number; planCode: string }>(
        "/admin/memberships/grant",
        {
          method: "POST",
          body: JSON.stringify({
            email: grantEmail.trim(),
            planCode: grantPlan,
            days: Number(grantDays),
            note: grantNote.trim(),
          }),
        },
      );
      setNotice(`Đã cộng ${result.days} ngày gói ${result.planCode} cho ${result.user.email}.`);
      setGrantEmail("");
      setGrantNote("");
      setReload((v) => v + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể cấp gói hội viên.");
    } finally {
      setGranting(false);
    }
  };

  const handleCancel = async (event: FormEvent) => {
    event.preventDefault();
    if (!cancelTarget || cancelling) return;
    if (cancelNote.trim().length < 10) {
      setError("Lý do hủy gói hội viên cần ít nhất 10 ký tự.");
      return;
    }
    setCancelling(true);
    setError("");
    setNotice("");
    try {
      await apiRequest(`/admin/memberships/${encodeURIComponent(cancelTarget.id)}/cancel`, {
        method: "PATCH",
        body: JSON.stringify({ note: cancelNote.trim() }),
      });
      setNotice(`Đã hủy gói hội viên của ${cancelTarget.users.email}.`);
      setCancelTarget(null);
      setCancelNote("");
      setReload((v) => v + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể hủy gói hội viên.");
    } finally {
      setCancelling(false);
    }
  };

  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";

  return (
    <section className="space-y-5 text-ink" aria-label="Quản lý hội viên">
      {data && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <span className="text-xs text-muted">Đang hoạt động</span>
            <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
              {data.stats.activeCount}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <span className="text-xs text-muted">Gói tháng</span>
            <p className="mt-1 text-2xl font-bold">{data.stats.activeMonthlyCount}</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <span className="text-xs text-muted">Gói năm</span>
            <p className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300">
              {data.stats.activeYearlyCount}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <span className="text-xs text-muted">Sắp hết hạn (≤ 7 ngày)</span>
            <p className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300">
              {data.stats.expiringWithin7DaysCount}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <span className="text-xs text-muted">Hết hạn / Đã hủy</span>
            <p className="mt-1 text-2xl font-bold text-muted">
              {data.stats.expiredCount} / {data.stats.cancelledCount}
            </p>
          </div>
        </div>
      )}

      {/* Manual grant / extension form */}
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="flex items-center gap-2">
          <Crown size={18} className="text-amber-600 dark:text-amber-400" />
          <h3 className="text-base font-semibold">Cấp hoặc gia hạn hội viên thủ công</h3>
        </div>
        <p className="mt-1 text-xs text-muted">
          Dùng cho hỗ trợ khách hàng, đền bù sự cố hoặc đối soát chuyển khoản ngoài luồng. Mọi thao tác được lưu vào Nhật ký quản trị và gửi thông báo tới tài khoản nhận.
        </p>

        <form className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12" onSubmit={(e) => void handleGrant(e)}>
          <input
            type="email"
            required
            value={grantEmail}
            onChange={(e) => setGrantEmail(e.target.value)}
            placeholder="Email thành viên"
            aria-label="Email thành viên được cấp gói"
            className={`${controlClass} md:col-span-4`}
          />
          <select
            aria-label="Gói hội viên"
            value={grantPlan}
            onChange={(e) => setGrantPlan(e.target.value as "TAM_AN_MONTHLY" | "TAM_AN_YEARLY")}
            className={`${controlClass} md:col-span-3`}
          >
            <option value="TAM_AN_MONTHLY">Tâm An tháng</option>
            <option value="TAM_AN_YEARLY">Tâm An năm</option>
          </select>
          <input
            type="number"
            min={1}
            max={366}
            required
            value={grantDays}
            onChange={(e) => setGrantDays(e.target.value)}
            placeholder="Số ngày"
            aria-label="Số ngày cộng thêm"
            className={`${controlClass} md:col-span-2`}
          />
          <button
            type="submit"
            disabled={granting || !grantEmail.trim() || grantNote.trim().length < 10}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-action px-4 py-2 text-sm font-semibold text-on-action hover:bg-action-hover disabled:opacity-50 md:col-span-3"
          >
            <Plus size={15} /> {granting ? "Đang cấp…" : "Cấp / gia hạn"}
          </button>
          <input
            type="text"
            required
            minLength={10}
            maxLength={500}
            value={grantNote}
            onChange={(e) => setGrantNote(e.target.value)}
            placeholder="Ghi chú lý do hỗ trợ / mã đối soát (ít nhất 10 ký tự)"
            aria-label="Ghi chú cấp hội viên"
            className={`${controlClass} md:col-span-12`}
          />
        </form>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}

      {/* List */}
      <div className="rounded-2xl border border-line bg-surface p-4">
        <form
          className="flex flex-wrap items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQuery(searchDraft.trim());
            setReload((v) => v + 1);
          }}
        >
          <div className="relative min-w-[220px] flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Tìm theo email hoặc tên hội viên…"
              aria-label="Tìm hội viên"
              className={`${controlClass} w-full pl-9`}
            />
          </div>
          <select
            aria-label="Lọc trạng thái hội viên"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className={controlClass}
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hiệu lực</option>
            <option value="EXPIRED">Hết hạn</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>
          <button type="submit" disabled={loading} className={controlClass}>
            Tìm / tải lại
          </button>
        </form>

        {loading ? (
          <p role="status" className="mt-6 flex items-center gap-2 text-sm text-muted">
            <RefreshCw size={16} className="animate-spin" /> Đang tải danh sách hội viên…
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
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
                {data?.items.map((row) => (
                  <tr key={row.id} className="align-top hover:bg-surface-soft/50">
                    <td className="px-3 py-3">
                      <div className="font-semibold">{row.users.full_name}</div>
                      <div className="break-all text-xs text-muted">{row.users.email}</div>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <div className="font-semibold">{row.membership_plans.name}</div>
                      <div className="text-muted">{row.membership_plans.code}</div>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusBadges[row.status] ?? "border-line text-muted"}`}>
                        {statusLabels[row.status] ?? row.status}
                      </span>
                      {row.status === "ACTIVE" && !row.isCurrentlyActive && (
                        <div className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                          Đã quá hạn, chờ job dọn
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">
                      <div>{row.provider ?? "—"}</div>
                      {row.provider_subscription_id && (
                        <div className="break-all text-[11px]">{row.provider_subscription_id}</div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">
                      <div>Bắt đầu: {formatDateTime(row.started_at)}</div>
                      <div className="text-ink">Hết hạn: {formatDateTime(row.expires_at)}</div>
                      {row.cancelled_at && (
                        <div className="text-rose-700 dark:text-rose-300">
                          Hủy: {formatDateTime(row.cancelled_at)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {row.status === "ACTIVE" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTarget(row);
                            setCancelNote("");
                          }}
                          className="min-h-9 rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"
                        >
                          Hủy gói
                        </button>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
                {data && data.items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-sm text-muted">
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
            <span>
              Tổng {data.total.toLocaleString("vi-VN")} bản ghi · Trang {data.page}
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

      {cancelTarget && (
        <div className="admin-review-overlay" role="dialog" aria-modal="true" aria-labelledby="cancel-membership-title">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 text-ink shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h3 id="cancel-membership-title" className="text-lg font-semibold">
                Xác nhận hủy gói hội viên
              </h3>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                aria-label="Đóng hộp thoại"
                className="rounded-lg p-1 text-muted hover:bg-surface-soft"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-2 text-sm text-muted">
              Hội viên: <strong className="text-ink">{cancelTarget.users.email}</strong> ({cancelTarget.membership_plans.name}).
            </p>
            <form className="mt-4 space-y-3" onSubmit={(e) => void handleCancel(e)}>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Lý do hủy gói (ít nhất 10 ký tự)</span>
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
                <button type="button" disabled={cancelling} onClick={() => setCancelTarget(null)} className={controlClass}>
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={cancelling || cancelNote.trim().length < 10}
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
