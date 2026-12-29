import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { ApiError, apiRequest } from "../lib/api";
import { toast } from "../components/ui/Toast";
import {
  filterTeamMembers,
  formatTeamResultRange,
  summarizeTeamMembers,
  validateTeamInviteEmail,
  type TeamMemberRecord,
  type TeamRoleFilter,
} from "./teamAccessHelpers";

type TeamMember = TeamMemberRecord;

function getInitials(name: string) {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function renderStatus(status: string) {
  if (status === "ACTIVE") {
    return (
      <span className="admin-team-status-pill is-active">
        <span className="admin-live-dot" /> Đang hoạt động
      </span>
    );
  }
  if (status === "BANNED") {
    return (
      <span className="admin-team-status-pill is-locked">
        Bị cấm
      </span>
    );
  }
  if (status === "INACTIVE") {
    return (
      <span className="admin-team-status-pill is-locked">
        Tạm khóa
      </span>
    );
  }
  if (status === "PENDING_EMAIL_VERIFICATION") {
    return (
      <span className="admin-team-status-pill is-inactive">
        Chờ xác minh email
      </span>
    );
  }
  return (
    <span className="admin-team-status-pill is-inactive">
      Chưa kích hoạt
    </span>
  );
}

export function TeamAccessPanel() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [revokeError, setRevokeError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [adding, setAdding] = useState(false);
  const [confirmRevokeMember, setConfirmRevokeMember] =
    useState<TeamMember | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<TeamRoleFilter>("ALL");

  async function loadMembers() {
    setLoading(true);
    setError("");
    try {
      setMembers(await apiRequest<TeamMember[]>("/admin/team-members"));
      setLoadedOnce(true);
    } catch (loadError) {
      setError(
        loadError instanceof ApiError
          ? loadError.message
          : "Không thể tải danh sách tài khoản quản trị.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMembers();
  }, []);

  // Tự ẩn thông báo thành công sau 4 giây
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!confirmRevokeMember) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !savingId) {
        setConfirmRevokeMember(null);
        setRevokeError("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [confirmRevokeMember, savingId]);

  const stats = useMemo(() => summarizeTeamMembers(members), [members]);
  const filteredMembers = useMemo(
    () => filterTeamMembers(members, roleFilter, searchQuery),
    [members, roleFilter, searchQuery],
  );
  const inviteCheck = useMemo(
    () => validateTeamInviteEmail(inviteEmail, members),
    [inviteEmail, members],
  );

  const hasFilters = roleFilter !== "ALL" || Boolean(searchQuery.trim());
  const isInitialLoading = !loadedOnce && loading;
  const isRefreshing = loadedOnce && loading;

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
    setRoleFilter("ALL");
    setSearchQuery("");
  };

  async function revokeEditor(member: TeamMember) {
    setSavingId(member.id);
    setRevokeError("");
    setNotice("");
    try {
      await apiRequest<TeamMember>(
        `/admin/team-members/${encodeURIComponent(member.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ role: "USER" }),
        },
      );
      setMembers((current) => current.filter((item) => item.id !== member.id));
      const msg = `Đã thu hồi quyền Biên tập viên của ${member.full_name}.`;
      setNotice(msg);
      toast.success(msg, "Đã thu hồi quyền");
      setConfirmRevokeMember(null);
      setRevokeError("");
    } catch (saveError) {
      const errMsg =
        saveError instanceof ApiError
          ? saveError.message
          : "Không thể thu hồi quyền tài khoản. Hãy thử lại.";
      setRevokeError(errMsg);
      toast.error(errMsg, "Thu hồi quyền thất bại");
    } finally {
      setSavingId("");
    }
  }

  async function addEditor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const check = validateTeamInviteEmail(inviteEmail, members);
    if (!check.valid) {
      if (check.message) {
        setError(check.message);
        toast.warning(check.message, "Kiểm tra lại email");
      }
      return;
    }
    setAdding(true);
    setError("");
    setNotice("");
    try {
      const member = await apiRequest<TeamMember>("/admin/team-members", {
        method: "POST",
        body: JSON.stringify({ email: inviteEmail.trim() }),
      });
      setMembers((current) => [
        ...current.filter((item) => item.id !== member.id),
        member,
      ]);
      setInviteEmail("");
      const msg = `Đã cấp quyền Biên tập viên thành công cho ${member.full_name}.`;
      setNotice(msg);
      toast.success(msg, "Cấp quyền thành công");
    } catch (addError) {
      const errMsg =
        addError instanceof ApiError
          ? addError.message
          : "Không thể cấp quyền Biên tập viên. Vui lòng kiểm tra lại email.";
      setError(errMsg);
      toast.error(errMsg, "Cấp quyền thất bại");
    } finally {
      setAdding(false);
    }
  }

  return (
    <section className="admin-team-panel" aria-label="Quản lý tài khoản nhóm">
      {/* 1. Mini-Deck: Thống kê cơ cấu nhân sự nội bộ (bấm lọc nhanh) */}
      <div className="admin-team-stats-deck">
        <button
          type="button"
          className={`admin-team-stat-card is-clickable ${roleFilter === "ALL" ? "is-selected" : ""}`}
          onClick={() => setRoleFilter("ALL")}
          title="Hiển thị tất cả nhân sự nội bộ"
        >
          <div className="admin-team-stat-icon is-total">
            <UsersRound size={18} />
          </div>
          <div>
            <span className="admin-team-stat-label">Tổng nhân sự nội bộ</span>
            <strong className="admin-team-stat-val">{stats.total}</strong>
          </div>
        </button>

        <button
          type="button"
          className={`admin-team-stat-card is-clickable ${roleFilter === "ADMIN" ? "is-selected" : ""}`}
          onClick={() =>
            setRoleFilter(roleFilter === "ADMIN" ? "ALL" : "ADMIN")
          }
          title="Lọc danh sách Quản trị viên"
        >
          <div className="admin-team-stat-icon is-admin">
            <ShieldCheck size={18} />
          </div>
          <div>
            <span className="admin-team-stat-label">Quản trị viên (Admin)</span>
            <strong className="admin-team-stat-val">{stats.admins}</strong>
          </div>
        </button>

        <button
          type="button"
          className={`admin-team-stat-card is-clickable ${roleFilter === "EDITOR" ? "is-selected" : ""}`}
          onClick={() =>
            setRoleFilter(roleFilter === "EDITOR" ? "ALL" : "EDITOR")
          }
          title="Lọc danh sách Biên tập viên"
        >
          <div className="admin-team-stat-icon is-editor">
            <UserCheck size={18} />
          </div>
          <div>
            <span className="admin-team-stat-label">Biên tập viên (Editor)</span>
            <strong className="admin-team-stat-val">{stats.editors}</strong>
          </div>
        </button>
      </div>

      {/* 2. Khối Cấp quyền Biên tập viên */}
      <div className="admin-team-invite-card">
        <div className="admin-team-invite-header">
          <div className="admin-team-invite-icon">
            <UserRound size={20} />
          </div>
          <div className="admin-team-invite-info">
            <h3>Cấp quyền Biên tập viên cho thành viên</h3>
            <p>
              Thành viên cần đăng ký tài khoản trước trên ứng dụng. Biên tập viên có quyền tạo, biên soạn và gửi duyệt 6 kho nội dung văn hóa. Vai trò Quản trị viên (Admin) được cấu hình bảo mật trực tiếp từ hệ thống.
            </p>
          </div>
        </div>

        <form
          className="admin-team-invite-form"
          onSubmit={(event) => void addEditor(event)}
        >
          <div className="admin-team-input-wrapper">
            <Mail size={16} className="admin-team-input-icon" aria-hidden="true" />
            <input
              id="team-editor-email"
              type="email"
              required
              maxLength={255}
              value={inviteEmail}
              onChange={(event) => {
                setInviteEmail(event.target.value);
                if (error) setError("");
              }}
              placeholder="nhap-email-thanh-vien@gmail.com"
              aria-label="Email thành viên cần cấp quyền biên tập"
            />
          </div>
          <button
            className="admin-primary-button admin-team-submit-btn"
            type="submit"
            disabled={adding || !inviteCheck.valid}
          >
            {adding ? (
              <>
                <RefreshCw size={15} className="admin-spin-icon" /> Đang kiểm tra…
              </>
            ) : (
              <>
                <Plus size={16} /> Thêm biên tập viên
              </>
            )}
          </button>
        </form>

        {inviteEmail.trim() && !inviteCheck.valid && inviteCheck.message && (
          <p className="admin-team-invite-hint" role="status">
            <AlertCircle size={13} aria-hidden="true" />
            <span>{inviteCheck.message}</span>
          </p>
        )}
      </div>

      {/* 3. Băng thông báo trang nhã (Dismissable) */}
      {error && (
        <div className="admin-alert admin-team-banner is-error" role="alert">
          <div className="admin-team-banner-left">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            className="admin-team-banner-close"
            onClick={() => setError("")}
            aria-label="Đóng thông báo lỗi"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {notice && (
        <div className="admin-team-banner is-success" role="status">
          <div className="admin-team-banner-left">
            <CheckCircle2 size={16} />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            className="admin-team-banner-close"
            onClick={() => setNotice("")}
            aria-label="Đóng thông báo thành công"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* 4. Bộ điều khiển Bảng: Tìm kiếm, Lọc vai trò & Làm mới */}
      <div
        className={`admin-team-table-card ${isRefreshing ? "is-refreshing" : ""}`}
      >
        <div className="admin-team-table-controls">
          <div className="admin-team-search-bar">
            <Search size={15} className="admin-team-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên hoặc email…"
              aria-label="Tìm thành viên"
            />
            {searchQuery && (
              <button
                type="button"
                className="admin-search-clear"
                onClick={() => setSearchQuery("")}
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="admin-team-controls-right">
            <div className="admin-team-filter-tabs">
              <button
                type="button"
                className={`admin-team-filter-tab ${roleFilter === "ALL" ? "is-active" : ""}`}
                onClick={() => setRoleFilter("ALL")}
              >
                Tất cả ({stats.total})
              </button>
              <button
                type="button"
                className={`admin-team-filter-tab ${roleFilter === "ADMIN" ? "is-active" : ""}`}
                onClick={() => setRoleFilter("ADMIN")}
              >
                Quản trị viên ({stats.admins})
              </button>
              <button
                type="button"
                className={`admin-team-filter-tab ${roleFilter === "EDITOR" ? "is-active" : ""}`}
                onClick={() => setRoleFilter("EDITOR")}
              >
                Biên tập viên ({stats.editors})
              </button>
            </div>

            <button
              type="button"
              className="admin-team-refresh-btn"
              disabled={loading}
              aria-label="Làm mới danh sách tài khoản nhóm"
              title="Làm mới danh sách"
              onClick={() => void loadMembers()}
            >
              <RefreshCw
                size={14}
                className={loading ? "admin-spin-icon" : ""}
                aria-hidden="true"
              />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {!isInitialLoading && (
          <div className="admin-result-context-bar">
            <div className="admin-result-context-meta">
              <span>{formatTeamResultRange(stats.total, filteredMembers.length)}</span>
              {roleFilter !== "ALL" && (
                <span className="admin-context-pill">
                  Vai trò: {roleFilter === "ADMIN" ? "Quản trị viên" : "Biên tập viên"}
                </span>
              )}
              {searchQuery.trim() && (
                <span className="admin-context-pill">
                  Từ khóa: &ldquo;{searchQuery.trim()}&rdquo;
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

        {/* 5. Bảng dữ liệu thành viên */}
        {isInitialLoading ? (
          <div className="admin-loading-card" role="status">
            <RefreshCw size={20} className="admin-spin-icon" /> Đang tải danh sách tài khoản…
          </div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-data-table admin-team-table">
              <thead>
                <tr>
                  <th>Thành viên</th>
                  <th>Email</th>
                  <th>Trạng thái</th>
                  <th>Vai trò phân quyền</th>
                  <th>Hành động</th>
                </tr>
              </thead>
              <tbody>
                {filteredMembers.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <div className="admin-team-member-cell">
                        <span
                          className={`admin-team-avatar ${member.role === "ADMIN" ? "is-admin" : "is-editor"}`}
                        >
                          {getInitials(member.full_name)}
                        </span>
                        <div className="admin-team-member-meta">
                          <strong>{member.full_name}</strong>
                          <small className="inline-flex items-center gap-1 admin-team-member-id">
                            <span title={member.id}>{member.id.slice(0, 8)}…</span>
                            <button
                              type="button"
                              className="admin-membership-copy-btn"
                              title="Sao chép mã tài khoản"
                              aria-label={`Sao chép mã tài khoản ${member.full_name}`}
                              onClick={() => copyText(member.id, "mã tài khoản")}
                            >
                              <Copy size={11} />
                            </button>
                          </small>
                        </div>
                      </div>
                    </td>
                    <td className="admin-team-email-cell">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="break-all">{member.email}</span>
                        <button
                          type="button"
                          className="admin-membership-copy-btn"
                          title="Sao chép email"
                          aria-label={`Sao chép email ${member.email}`}
                          onClick={() => copyText(member.email, "email")}
                        >
                          <Copy size={11} />
                        </button>
                      </span>
                    </td>
                    <td>{renderStatus(member.status)}</td>
                    <td>
                      <span
                        className={`admin-role-badge is-${member.role.toLowerCase()}`}
                      >
                        {member.role === "ADMIN" ? (
                          <ShieldCheck size={14} />
                        ) : (
                          <UserRound size={14} />
                        )}
                        {member.role === "ADMIN"
                          ? "Quản trị viên"
                          : "Biên tập viên"}
                      </span>
                    </td>
                    <td>
                      {member.role === "ADMIN" ? (
                        <span className="admin-team-locked-note">
                          <Lock size={13} /> Quản trị tối cao (Bảo mật)
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="admin-team-revoke-btn"
                          onClick={() => {
                            setRevokeError("");
                            setConfirmRevokeMember(member);
                          }}
                          disabled={savingId === member.id}
                          title={`Thu hồi quyền biên tập của ${member.full_name}`}
                        >
                          <UserMinus size={14} /> Thu hồi quyền
                        </button>
                      )}
                    </td>
                  </tr>
                ))}

                {filteredMembers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="admin-team-empty-cell">
                      <div>
                        {hasFilters
                          ? "Không tìm thấy tài khoản nào khớp với bộ lọc."
                          : "Chưa có tài khoản nào được phân quyền."}
                      </div>
                      {hasFilters && (
                        <button
                          type="button"
                          className="admin-inline-link-btn mt-2"
                          onClick={resetFilters}
                        >
                          Đặt lại bộ lọc
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 6. Modal xác nhận Thu hồi quyền an toàn (Safety Confirmation Dialog) */}
      {confirmRevokeMember && (
        <div
          className="admin-review-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-revoke-title"
          onClick={(event) => {
            if (
              event.target === event.currentTarget &&
              savingId !== confirmRevokeMember.id
            ) {
              setConfirmRevokeMember(null);
              setRevokeError("");
            }
          }}
        >
          <div className="admin-team-modal-card">
            <div className="admin-team-modal-icon">
              <ShieldAlert size={28} />
            </div>
            <h3 id="modal-revoke-title">Xác nhận thu hồi quyền</h3>
            <p>
              Bạn có chắc chắn muốn thu hồi quyền Biên tập viên của{" "}
              <strong>{confirmRevokeMember.full_name}</strong> (
              <em>{confirmRevokeMember.email}</em>)?
            </p>
            <p className="admin-team-modal-sub">
              Sau khi thu hồi, tài khoản này sẽ trở về quyền người dùng tiêu chuẩn và không còn quyền tạo, chỉnh sửa hoặc gửi duyệt nội dung văn hóa nữa.
            </p>
            {revokeError && (
              <p role="alert" className="admin-alert admin-team-modal-error">
                {revokeError}
              </p>
            )}
            <div className="admin-team-modal-actions">
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => {
                  setConfirmRevokeMember(null);
                  setRevokeError("");
                }}
                disabled={savingId === confirmRevokeMember.id}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                className="admin-team-modal-confirm-btn"
                onClick={() => void revokeEditor(confirmRevokeMember)}
                disabled={savingId === confirmRevokeMember.id}
              >
                {savingId === confirmRevokeMember.id ? (
                  <>
                    <RefreshCw size={14} className="admin-spin-icon" /> Đang thu hồi…
                  </>
                ) : (
                  <>
                    <UserMinus size={15} /> Xác nhận thu hồi
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
