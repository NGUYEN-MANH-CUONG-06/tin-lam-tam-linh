import { getSessionGeneration, isSessionCurrent } from "../lib/api";
import { AccountSecurity } from "../components/AccountSecurity";
import { createClearTask, type ClearResult } from "../lib/clearTask";
import React, { useState, useEffect } from "react";
import {
  User,
  Sun,
  Moon,
  Monitor,
  Bell,
  Trash2,
  LogOut,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Edit2,
  Check,
  AlertTriangle,
  Lock,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Badge } from "@/src/components/ui/badge";
import { Card } from "@/src/components/ui/card";
import type { ThemePreference } from "../hooks/useTheme";
import { CULTURAL_TOPICS } from "../data/culturalTopics";
import { AppDialog } from "../components/AppDialog";
import type { UserSettings } from "../data/userService";
import { subscribeAnalytics, hasProductAnalyticsConsent, setProductAnalyticsConsent, trackProductEvent } from "../data/productAnalytics";

import { PushNotificationSettings } from "../components/PushNotificationSettings";

interface SettingsScreenProps {
  onBackToAccount: () => void;
  onGoToHome: () => void;
  themePreference: ThemePreference;
  savingTheme: boolean;
  onChangeTheme: (theme: ThemePreference) => Promise<boolean>;
  selectedTopics: string[];
  onChangeTopics: (topics: string[]) => Promise<boolean>;
  userSettings: UserSettings;
  onChangeNotifications: (
    key: "emailNotifications" | "pushNotifications", enabled: boolean
  ) => Promise<boolean>;
  user?: { name: string; email: string } | null;
  onUpdateProfile?: (
    updated: { name: string; email?: string }
  ) => Promise<boolean>;
  onSecurityComplete: (changed: boolean) => void;
  onLogout?: () => void;
  onClearPersonalContent: (localOnly: boolean) => Promise<ClearResult>;
  onDeleteAccount?: (payload: {
    confirmEmail: string;
    confirmText: "XOA TAI KHOAN";
    password?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onBackToAccount,
  onGoToHome,
  themePreference,
  savingTheme,
  onChangeTheme,
  selectedTopics,
  onChangeTopics,
  userSettings,
  onChangeNotifications,
  user,
  onUpdateProfile,
  onSecurityComplete,
  onLogout,
  onClearPersonalContent,
  onDeleteAccount,
}) => {
  const analyticsConsent = React.useSyncExternalStore(subscribeAnalytics, hasProductAnalyticsConsent, () => false);
  const [analyticsError, setAnalyticsError] = useState("");

  // Profile Edit State
  const displayName = user?.name?.trim() || "";
  const nameLock = React.useRef(false);
  const [nameSaved, setNameSaved] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(displayName);
  const [nameSaveError, setNameSaveError] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);

  useEffect(() => {
    setNameSaved(false);
    setNameSaveError("");
    setIsEditingName(false);
  }, [user?.email]);

  const [topicsSaveStatus, setTopicsSaveStatus] = useState<
    "idle" | "saving" | "success" | "error"
  >("idle");
  type Channel = "emailNotifications" | "pushNotifications";
  type ChannelStatus = "saving" | "success" | "error";
  const [channelStatus, setChannelStatus] = useState<Partial<Record<Channel, ChannelStatus>>>({});
  const channelLocks = React.useRef(new Set<Channel>());
  useEffect(() => {
    channelLocks.current = new Set<Channel>();
    setChannelStatus({});
    return () => { channelLocks.current = new Set<Channel>(); };
  }, [user?.email]);

  useEffect(() => {
    setTopicsSaveStatus("idle");
  }, [user?.email]);

  // Modal confirm clear data
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [dataClearedNotice, setDataClearedNotice] = useState(false);
  const [clearDataError, setClearDataError] = useState("");

  // Modal confirm permanent account deletion
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState("");

  const closeDeleteAccountDialog = () => {
    if (deletingAccount) return;
    setShowDeleteAccount(false);
    setDeleteAccountError("");
  };

  const handleConfirmDeleteAccount = async () => {
    if (deletingAccount || !onDeleteAccount) return;
    if (!deleteAcknowledged || deleteConfirmText.trim() !== "XOA TAI KHOAN") {
      setDeleteAccountError("Vui lòng nhập đúng “XOA TAI KHOAN” và xác nhận đồng ý.");
      return;
    }
    setDeletingAccount(true);
    setDeleteAccountError("");
    try {
      const result = await onDeleteAccount({
        confirmEmail: deleteEmail.trim(),
        confirmText: "XOA TAI KHOAN",
        ...(deletePassword ? { password: deletePassword } : {}),
      });
      if (!result.ok) {
        setDeleteAccountError(result.error || "Không thể xóa tài khoản. Vui lòng thử lại.");
        return;
      }
      setShowDeleteAccount(false);
    } catch (err) {
      setDeleteAccountError(
        err instanceof Error ? err.message : "Không thể xóa tài khoản. Vui lòng thử lại.",
      );
    } finally {
      setDeletingAccount(false);
    }
  };



  const handleSaveName = async () => {
    if (isSavingName || nameLock.current) return;
    setNameSaveError("");

    const cleanName = tempName.trim();

    if (!cleanName) {
      setNameSaveError("Vui lòng nhập tên hiển thị.");
      return;
    }

    if (cleanName.length > 120) {
      setNameSaveError("Tên hiển thị tối đa 120 ký tự.");
      return;
    }

    if (cleanName === displayName) return;
    nameLock.current = true;
    setIsSavingName(true);
    let saved = false;

    try {
      saved = (await onUpdateProfile?.({ name: cleanName })) === true;
    } catch {
      saved = false;
    } finally {
      nameLock.current = false;
      setIsSavingName(false);
    }

    if (!saved) {
      setNameSaveError(
        "Chưa lưu được tên. Bạn có thể kiểm tra kết nối và thử lại."
      );
      return;
    }

    setNameSaved(true);
    setIsEditingName(false);
  };



  const [clearTask] = useState(createClearTask);
  const clearOwner = React.useRef<{ generation: number; email: string } | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [localOnly, setLocalOnly] = useState(false);
  const closeClearDialog = () => {
    if (!clearTask.busy()) setShowClearConfirm(false);
  };
  const handleConfirmClearData = async () => {
    if (clearTask.busy() || (!clearTask.localOnly() && !acknowledged)) return;
    const owner = clearOwner.current;
    if (!owner || !user?.email || owner.email !== user.email || !isSessionCurrent(owner.generation)) {
      setClearDataError("Phiên đã thay đổi. Hãy đóng hộp thoại và kiểm tra lại tài khoản.");
      return;
    }
    setClearing(true);
    setClearDataError("");
    const result = await clearTask.run(onClearPersonalContent);
    setClearing(false);
    setLocalOnly(clearTask.localOnly());
    if (result === "done") {
      setShowClearConfirm(false);
      setDataClearedNotice(true);
    } else {
      setClearDataError(clearTask.localOnly()
        ? "Máy chủ đã xóa nội dung. Chưa thể dọn bộ nhớ trình duyệt. Hãy kiểm tra quyền lưu trữ rồi thử lại trên thiết bị này."
        : "Chưa xác nhận được kết quả xóa. Hãy kiểm tra lại nội dung trước khi gửi yêu cầu mới.");
    }
  };

  const handleToggleTopic = async (topicId: string) => {
    if (topicsSaveStatus === "saving") return;
    const nextTopics = selectedTopics.includes(topicId)
      ? selectedTopics.filter((id) => id !== topicId)
      : [...selectedTopics, topicId];

    setTopicsSaveStatus("saving");
    const saved = await onChangeTopics(nextTopics);

    setTopicsSaveStatus(saved ? "success" : "error");
  };

  const handleNotificationChange = async (key: Channel) => {
    const locks = channelLocks.current;
    if (locks.has(key)) return;
    locks.add(key);
    setChannelStatus(prev => ({ ...prev, [key]: "saving" }));
    let saved = false;
    try {
      saved = await onChangeNotifications(key, !userSettings[key]);
    } catch {
      saved = false;
    } finally {
      locks.delete(key);
      if (locks === channelLocks.current) {
        setChannelStatus(prev => ({ ...prev, [key]: saved ? "success" : "error" }));
      }
    }
  };

  return (
    <div className="screen-shell">
      <main className="page-container max-w-6xl">
        {/* Top Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 text-xs text-muted">
          <div className="flex items-center gap-2">
            <button
              onClick={onGoToHome}
              className="hover:text-accent cursor-pointer transition-colors"
            >
              Hôm nay
            </button>
            <span>/</span>
            <button
              onClick={onBackToAccount}
              className="hover:text-accent cursor-pointer transition-colors"
            >
              Góc của tôi
            </button>
            <span>/</span>
            <span className="text-accent font-semibold">Cài đặt & Tùy chọn</span>
          </div>

        </div>

        {/* Header Title Section */}
        <div className="mb-8">
          <span className="text-xs font-bold uppercase tracking-wider text-accent mb-1 block">
            TÙY BIẾN KHÔNG GIAN
          </span>
          <h1 className="page-title mb-2">
            Cài đặt & Tùy chọn cá nhân
          </h1>
          <p className="text-sm sm:text-base text-ink leading-relaxed max-w-3xl">
            Điều chỉnh không gian tĩnh tại, nhịp trải nghiệm văn hóa và quản lý dữ liệu lưu trữ trên
            thiết bị của bạn.
          </p>
        </div>

        <div className={'space-y-6'}>
            {/* Block 1: Hồ sơ cá nhân */}
            <Card id="settings-profile" className="p-6 sm:p-8 rounded-card bg-surface border border-line shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent mb-1">
                <User className="w-3.5 h-3.5" />
                <span>HỒ SƠ CÁ NHÂN</span>
              </div>
              <h3 className="font-display font-bold text-xl text-ink mb-2">
                Thông tin người dùng
              </h3>
              <p className="text-sm text-muted mb-6">
                Tên hiển thị được dùng trong lời chào và Góc của tôi.
              </p>

              <div className="mb-5 flex items-center gap-3 rounded-xl bg-accent-soft px-4 py-3">
                <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface font-display text-xl font-bold text-accent">
                  {Array.from(displayName || "?")[0]?.toLocaleUpperCase("vi-VN")}
                </span>
                <div className="min-w-0">
                  <p className="text-xs text-muted">Tài khoản đang dùng</p>
                  <p className="[overflow-wrap:anywhere] font-semibold text-ink">{displayName || "Chưa đặt tên"}</p>
                </div>
              </div>

              {/* Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <label htmlFor="settings-display-name" className="block text-xs font-semibold text-ink mb-1.5">
                    Tên hiển thị:
                  </label>
                  {isEditingName ? (
                    <div className="grid grid-cols-2 gap-2 sm:flex">
                      <input
                        id="settings-display-name"
                        type="text"
                        maxLength={120}
                        disabled={isSavingName}
                        autoFocus
                        aria-invalid={Boolean(nameSaveError)}
                        aria-describedby={
                          nameSaveError ? "settings-name-limit settings-name-error" : "settings-name-limit"
                        }
                        onKeyDown={event => {
                          if (event.nativeEvent.isComposing || isSavingName) return;
                          if (event.key === "Enter") { event.preventDefault(); void handleSaveName(); }
                          if (event.key === "Escape") { setTempName(displayName); setNameSaveError(""); setIsEditingName(false); }
                        }}
                        value={tempName}
                        onChange={(e) => {
                          setTempName(e.target.value);
                          setNameSaveError("");
                        }}
                        className="col-span-2 min-h-11 min-w-0 flex-1 px-3 py-2 rounded-control border border-accent bg-surface text-base text-ink font-medium outline-none"
                      />
                      <Button size="sm" onClick={() => void handleSaveName()} disabled={isSavingName || !tempName.trim() || tempName.trim() === displayName} className="min-h-11 text-sm bg-action text-white">
                        {isSavingName ? "Đang lưu…" : "Lưu"}
                      </Button>
                      <button type="button" disabled={isSavingName} className="min-h-11 px-1 text-sm text-accent" onClick={() => {
                        setTempName(displayName); setNameSaveError(""); setIsEditingName(false);
                      }}>Hủy</button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-line bg-surface text-xs font-medium">
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        {displayName || "Chưa đặt tên"}
                      </span>
                      <button
                        onClick={() => {
                          setTempName(displayName);
                          setNameSaveError("");
                          setNameSaved(false);
                          setIsEditingName(true);
                        }}
                        aria-label="Sửa tên hiển thị" className="min-h-11 px-2 text-accent hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Sửa</span>
                      </button>
                    </div>
                  )}
                  {isEditingName && (
                    <p id="settings-name-limit" className="mt-2 text-xs text-muted">
                      Tối đa 120 ký tự · {tempName.length}/120
                    </p>
                  )}
                  <span role="status" className="block text-sm text-accent">
                    {nameSaved ? "Đã lưu tên hiển thị." : ""}
                  </span>
                  {nameSaveError && (
                    <p
                      id="settings-name-error"
                      role="alert"
                      className="mt-2 text-sm text-danger leading-relaxed"
                    >
                      {nameSaveError}
                    </p>
                  )}
                </div>

                <div>
                  <div className="block text-xs font-semibold text-ink mb-1.5">Email tài khoản</div>
                  <div className="px-3.5 py-2.5 rounded-xl border border-line bg-surface-soft text-xs font-medium text-muted [overflow-wrap:anywhere]">
                    <span>{user?.email || "Chưa có thông tin"}</span>
                  </div>
                </div>
              </div>

              <p className="text-sm text-muted italic">
                Tên hiển thị dùng để gọi bạn trong các lời chào buổi sớm và lưu trữ các dòng chiêm
                nghiệm tại góc lưu bút riêng tư.
              </p>
            </Card>

            {/* Block 2: Tùy biến trải nghiệm */}
            <Card id="settings-experience" className="p-6 sm:p-8 rounded-card bg-surface border border-line shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>TÙY BIẾN TRẢI NGHIỆM</span>
              </div>
              <h3 className="font-display font-bold text-xl text-ink mb-2">
                Giao diện
              </h3>
              <p className="text-sm text-muted mb-6">
                Chọn giao diện sáng, tối hoặc tự động theo thiết bị.
              </p>

              {/* Theme selector */}
              <fieldset className="mb-6">
                <legend className="text-sm font-semibold text-ink mb-3">
                  Giao diện
                </legend>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      value: "light" as const,
                      title: "Sáng",
                      description: "Nền be ấm, chữ tối.",
                      icon: Sun,
                    },
                    {
                      value: "dark" as const,
                      title: "Tối",
                      description: "Nền tối, chữ sáng.",
                      icon: Moon,
                    },
                    {
                      value: "system" as const,
                      title: "Theo thiết bị",
                      description: "Theo giao diện của hệ điều hành.",
                      icon: Monitor,
                    },
                  ].map((option) => {
                    const Icon = option.icon;
                    const isSelected =
                      themePreference === option.value;

                    return (
                      <label
                        key={option.value}
                        className={[
                          "flex cursor-pointer items-start gap-3",
                          "rounded-xl border p-4",
                          isSelected
                            ? "border-accent bg-accent-soft"
                            : "border-line bg-surface",
                        ].join(" ")}
                      >
                        <input
                          type="radio"
                          name="theme-preference"
                          value={option.value}
                          checked={isSelected}
                          onChange={() => void onChangeTheme(option.value)}
                          className="mt-1 h-4 w-4 shrink-0"
                        />

                        <span>
                          <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                            <Icon
                              className="w-4 h-4 text-accent"
                              aria-hidden="true"
                            />
                            {option.title}
                          </span>

                          <span className="block mt-2 text-sm text-muted leading-relaxed">
                            {option.description}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                <div role="status" className="text-sm text-muted">
                  {savingTheme ? "Đang lưu giao diện…" : ""}
                </div>
              </fieldset>

              <p className="mb-5 text-sm text-muted leading-relaxed">
                Âm thanh được điều khiển trong từng trải nghiệm.
                Một số hiệu ứng hỗ trợ tùy chọn giảm chuyển động của thiết bị.
              </p>

              {/* Topics chips */}
              <fieldset className="mt-6">
                <legend className="text-base font-semibold text-ink mb-2">
                  Chủ đề bạn quan tâm
                </legend>

                <p className="text-sm text-muted leading-relaxed mb-4">
                  Bạn có thể chọn nhiều chủ đề hoặc bỏ chọn tất cả.
                  Lựa chọn được đồng bộ với tài khoản của bạn.
                </p>

                <div className="flex flex-wrap gap-2">
                  {CULTURAL_TOPICS.map((topic) => {
                    const isSelected = selectedTopics.includes(topic.id);

                    return (
                      <button
                        key={topic.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => void handleToggleTopic(topic.id)}
                        disabled={topicsSaveStatus === "saving"}
                        className={[
                          "inline-flex min-h-11 items-center gap-2",
                          "rounded-full border px-4 py-2 text-sm",
                          "font-medium transition-colors",
                          "focus-visible:outline-none",
                          "focus-visible:ring-2 focus-visible:ring-accent",
                          isSelected
                            ? "bg-action border-action text-on-action"
                            : "bg-surface border-line text-ink hover:border-accent",
                        ].join(" ")}
                      >
                        {isSelected && (
                          <Check
                            className="w-4 h-4"
                            aria-hidden="true"
                          />
                        )}
                        {topic.label}
                      </button>
                    );
                  })}
                </div>

                <div
                  aria-live="polite"
                  aria-atomic="true"
                  className="mt-3 text-sm"
                >
                  {topicsSaveStatus === "success" && (
                    <p className="text-success">
                      {selectedTopics.length === 0
                        ? "Đã bỏ chọn tất cả chủ đề."
                        : `Đã ghi nhớ ${selectedTopics.length} chủ đề.`}
                    </p>
                  )}

                  {topicsSaveStatus === "saving" && (
                    <p className="text-muted">Đang đồng bộ lựa chọn...</p>
                  )}

                  {topicsSaveStatus === "error" && (
                    <p className="text-danger">
                      Chưa xác nhận được lựa chọn mới. Hãy kiểm tra kết nối và thử lại.
                    </p>
                  )}
                </div>

                <p className="mt-3 text-sm text-muted leading-relaxed">
                  Sở thích được lưu đồng bộ theo tài khoản để phục vụ gợi ý trải nghiệm phù hợp hơn.
                </p>
              </fieldset>
            </Card>

            {/* Block 3: Nhắc lịch & Thông báo */}
            <Card id="settings-notifications" className="p-6 sm:p-8 rounded-card bg-surface border-line">
              <div className="flex items-center gap-2 mb-3">
                <Bell
                  className="w-5 h-5 text-accent"
                  aria-hidden="true"
                />
                <h2 className="font-display text-xl font-semibold text-ink">
                  Thông báo và nhắc lịch
                </h2>
              </div>

              <div className="space-y-3">
                {[
                  {
                    key: "emailNotifications" as const,
                    title: "Thông báo qua email",
                    description: "Lưu lựa chọn nhận cập nhật qua email cho tài khoản này.",
                  },
                  {
                    key: "pushNotifications" as const,
                    title: "Thông báo trên thiết bị",
                    description: "Cho phép gửi thông báo đẩy tới trình duyệt đã đăng ký.",
                  },
                ].map((option) => (
                  <label
                    key={option.key}
                    className="flex items-start justify-between gap-4 rounded-xl border border-line bg-surface-soft p-4"
                  >
                    <span>
                      <span className="block text-sm font-semibold text-ink">{option.title}</span>
                      <span className="mt-1 block text-sm text-muted">{option.description}</span>
                      <span id={`status-${option.key}`} role="status" aria-atomic="true" className="block text-sm">
                        {channelStatus[option.key] === "saving" && "Đang lưu lựa chọn…"}
                        {channelStatus[option.key] === "success" && (
                          <span className="text-success">Đã lưu lựa chọn cho tài khoản.</span>
                        )}
                        {channelStatus[option.key] === "error" && (
                          <span className="text-danger">Chưa xác nhận được thay đổi. Hãy kiểm tra kết nối và thử lại.</span>
                        )}
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      aria-label={option.title}
                      checked={userSettings[option.key]}
                      disabled={channelStatus[option.key] === "saving"}
                      aria-busy={channelStatus[option.key] === "saving"}
                      aria-describedby={`status-${option.key}`}
                      onChange={() => void handleNotificationChange(option.key)}
                      className="mt-1 h-5 w-5 shrink-0"
                    />
                  </label>
                ))}
              </div>

              <PushNotificationSettings key={user?.email} enabled={userSettings.pushNotifications} />
            </Card>

            {/* Block 4: Dữ liệu trên thiết bị & Lưu trữ */}
            <Card id="settings-data" className="p-6 sm:p-8 rounded-card bg-surface border border-line shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>DỮ LIỆU CÁ NHÂN & QUYỀN RIÊNG TƯ</span>
              </div>
              <h3 className="font-display font-bold text-xl text-ink mb-2">
                Minh bạch về dữ liệu tài khoản
              </h3>
              <p className="text-sm text-muted mb-5 leading-relaxed">
                Lựa chọn đo lường chỉ áp dụng cho tài khoản này trên trình duyệt hiện tại. Bạn có thể tắt bất cứ lúc nào.
              </p>

              <label className="mb-5 flex items-start justify-between gap-4 rounded-xl border border-line bg-surface-soft p-4">
                <span>
                  <span className="block text-sm font-semibold text-ink">Cho phép đo lường hoạt động sản phẩm</span>
                  <span className="mt-1 block text-sm text-muted">
                    Khi bật, ứng dụng gắn loại hoạt động, mã đo lường và nguồn chiến dịch với tài khoản để thống kê lượt sử dụng. Nội dung nhật ký, lời ước và câu hỏi xin xăm không nằm trong sự kiện.
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={analyticsConsent}
                  aria-label="Cho phép đo lường hoạt động sản phẩm"
                  onChange={(event) => {
                    const consented = event.target.checked;
                    const saved = setProductAnalyticsConsent(consented);
                    setAnalyticsError(saved ? "" : "Chưa lưu được lựa chọn. Đo lường đang tắt trong thẻ này. Hãy kiểm tra quyền lưu trữ và thử lại trước khi tải lại trang.");
                    if (!saved) return;
                    if (consented) trackProductEvent("app_open");
                  }}
                  className="mt-1 h-5 w-5 shrink-0"
                />
              </label>

              {analyticsError && <p role="alert" className="mb-4 text-sm text-danger">{analyticsError}
                <button type="button" className="ml-2 underline" onClick={() => {
                  if (setProductAnalyticsConsent(false)) setAnalyticsError("");
                }}>Thử lưu trạng thái tắt</button>
              </p>}
              {clearDataError && !showClearConfirm && (
                <p
                  role="alert"
                  className="mb-4 rounded-panel border border-danger/25 bg-danger-soft p-3.5 text-sm text-danger"
                >
                  {clearDataError}
                </p>
              )}

              {/* Data Cleared Toast */}
              {dataClearedNotice && (
                <div className="p-3.5 rounded-panel bg-success-soft border border-success/25 text-success text-xs mb-4 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                  <span>
                    Đã xóa nội dung cá nhân trên máy chủ và dọn dữ liệu liên quan trong trình duyệt này.
                  </span>
                </div>
              )}

              {/* Data Actions */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-line">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!user?.email}
                  onClick={() => {
                    setClearDataError("");
                    setDataClearedNotice(false);
                    if (!user?.email) return;
                    clearOwner.current = { generation: getSessionGeneration(), email: user.email };
                    setAcknowledged(false);
                    setShowClearConfirm(true);
                  }}
                  className="w-full sm:w-auto text-xs rounded-xl border-danger/25 text-danger hover:bg-danger-soft gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{localOnly ? "Dọn tiếp bộ nhớ trình duyệt" : "Xóa nội dung cá nhân"}</span>
                </Button>

                {onDeleteAccount && user?.email && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setDeleteEmail("");
                      setDeleteConfirmText("");
                      setDeletePassword("");
                      setDeleteAcknowledged(false);
                      setDeleteAccountError("");
                      setShowDeleteAccount(true);
                    }}
                    className="w-full sm:w-auto text-xs rounded-xl border-danger/40 text-danger hover:bg-danger-soft gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa vĩnh viễn tài khoản</span>
                  </Button>
                )}
              </div>
            </Card>

            {user && <AccountSecurity onComplete={onSecurityComplete} />}

            {/* Block 5: Đang đăng nhập dưới phiên */}
            <div className="p-5 rounded-panel bg-surface border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold text-ink">
                  Đang đăng nhập dưới tên <span className="break-all">{displayName}</span>
                </div>
                <div className="text-xs text-muted mt-0.5">
                  Khi đăng xuất, dữ liệu cục bộ trên trình duyệt này vẫn được giữ trên thiết bị.
                </div>
              </div>

              {onLogout && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onLogout}
                  className="rounded-xl text-xs border-line text-accent hover:bg-danger-soft shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5 mr-1" />
                  <span>Đăng xuất khỏi thiết bị này</span>
                </Button>
              )}
            </div>
        </div>

        {/* Modal: Xác nhận xóa dữ liệu */}
        {showClearConfirm && (
          <AppDialog
            labelledBy="clear-account-data-title"
            onClose={closeClearDialog}
            className="max-w-md text-center"
          >
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-panel border border-danger/25 bg-danger-soft text-danger">
              <AlertTriangle
                className="h-6 w-6"
                aria-hidden="true"
              />
            </div>

            <h3
              id="clear-account-data-title"
              className="mb-2 font-display text-xl font-bold text-ink"
            >
              {localOnly ? "Dọn bộ nhớ trên thiết bị này?" : "Xóa nội dung đã lưu của tài khoản này?"}
            </h3>

            <div className="mb-5 space-y-3 text-left text-sm leading-relaxed text-muted">
              <p className="font-semibold text-ink [overflow-wrap:anywhere]">Tài khoản: {user?.email}</p>
              {localOnly ? (
                <p>Máy chủ đã xóa nội dung. Lần thử lại chỉ dọn dữ liệu của tài khoản này trong trình duyệt.</p>
              ) : (
                <>
                  <p className="font-semibold text-danger">Bạn sẽ không thể khôi phục nội dung đã xóa.</p>
                  <ul className="list-disc space-y-2 pl-5">
                    <li>Nhật ký, cảm xúc, lời ước, mục yêu thích, lịch sử xin xăm, xin keo và luận giải.</li>
                    <li>Hồ sơ tưởng niệm, gia phả bạn sở hữu, không gian thờ, lịch sử thắp hương, lời nhắc, thông báo và ghi chú lịch.</li>
                    <li>Hồ sơ tử vi, phân tích nhân tướng, bản ghi tệp, dữ liệu đo lường, nhật ký tạo nội dung AI và mã đặt lại mật khẩu.</li>
                  </ul>
                  <p>Trình duyệt này cũng sẽ dọn dữ liệu liên quan, gồm ảnh đại diện đã lưu, và tắt đo lường cho tài khoản này.</p>
                </>
              )}
              <p className="rounded-xl bg-surface-soft p-3">Bạn vẫn giữ tài khoản và chứng từ thanh toán.</p>
              {!localOnly && (
                <label className="flex min-h-11 items-start gap-3 font-medium text-ink">
                  <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={acknowledged}
                    disabled={clearing} onChange={event => setAcknowledged(event.target.checked)} />
                  Tôi hiểu nội dung trên sẽ bị xóa và không thể khôi phục.
                </label>
              )}
            </div>

            {clearDataError && (
              <p
                role="alert"
                className="mb-5 rounded-panel border border-danger/25 bg-danger-soft p-3.5 text-left text-sm leading-relaxed text-danger"
              >
                {clearDataError}
              </p>
            )}

            <div className="grid grid-cols-[2fr_3fr] gap-2">
              <Button
                type="button"
                autoFocus
                variant="outline"
                size="lg"
                disabled={clearing}
                onClick={closeClearDialog}
                className="min-h-11 px-2 text-sm"
              >
                Hủy bỏ
              </Button>

              <Button
                type="button"
                variant="default"
                size="lg"
                disabled={clearing || (!localOnly && !acknowledged)}
                aria-busy={clearing}
                onClick={handleConfirmClearData}
                className="min-h-11 px-2 text-sm bg-danger-action text-white hover:bg-danger-action-hover"
              >
                {clearing ? (localOnly ? "Đang dọn…" : "Đang xóa…") : localOnly ? "Dọn tiếp" : "Xác nhận xóa"}
              </Button>
            </div>
          </AppDialog>
        )}

        {/* Modal: Xác nhận xóa vĩnh viễn tài khoản */}
        {showDeleteAccount && (
          <AppDialog
            labelledBy="delete-account-title"
            onClose={closeDeleteAccountDialog}
            className="max-w-md"
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-panel border border-danger/30 bg-danger-soft text-danger">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>

            <h3
              id="delete-account-title"
              className="mb-2 text-center font-display text-xl font-bold text-ink"
            >
              Xóa vĩnh viễn tài khoản
            </h3>

            <p className="mb-4 text-sm leading-relaxed text-muted">
              Hành động này không thể hoàn tác. Tài khoản <strong className="text-ink [overflow-wrap:anywhere]">{user?.email}</strong>, toàn bộ nội dung đã lưu, quyền hội viên và vật phẩm trong kho sẽ bị xóa vĩnh viễn.
            </p>

            <div className="space-y-3 text-sm">
              <label className="block">
                <span className="mb-1 block font-medium text-ink">Nhập lại email tài khoản</span>
                <input
                  type="email"
                  value={deleteEmail}
                  disabled={deletingAccount}
                  onChange={(e) => setDeleteEmail(e.target.value)}
                  placeholder={user?.email || "email@example.com"}
                  className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 py-2 text-ink"
                />
              </label>

              <label className="block">
                <span className="mb-1 block font-medium text-ink">
                  Gõ đúng <code className="font-mono font-semibold text-danger">XOA TAI KHOAN</code>
                </span>
                <input
                  type="text"
                  value={deleteConfirmText}
                  disabled={deletingAccount}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="XOA TAI KHOAN"
                  className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 py-2 text-ink"
                />
              </label>

              <label className="block">
                <span className="mb-1 block font-medium text-ink">
                  Mật khẩu hiện tại <span className="font-normal text-muted">(để trống nếu đăng nhập bằng Google)</span>
                </span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  disabled={deletingAccount}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="••••••••"
                  className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 py-2 text-ink"
                />
              </label>

              <label className="flex min-h-11 items-start gap-3 text-xs leading-relaxed text-ink">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 shrink-0"
                  checked={deleteAcknowledged}
                  disabled={deletingAccount}
                  onChange={(e) => setDeleteAcknowledged(e.target.checked)}
                />
                <span>Tôi hiểu rõ tài khoản, dữ liệu cá nhân, gói hội viên và vật phẩm sẽ bị xóa vĩnh viễn và không thể khôi phục.</span>
              </label>
            </div>

            {deleteAccountError && (
              <p
                role="alert"
                className="mt-4 rounded-panel border border-danger/25 bg-danger-soft p-3 text-sm text-danger"
              >
                {deleteAccountError}
              </p>
            )}

            <div className="mt-5 grid grid-cols-[2fr_3fr] gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={deletingAccount}
                onClick={closeDeleteAccountDialog}
                className="min-h-11 px-2 text-sm"
              >
                Hủy bỏ
              </Button>
              <Button
                type="button"
                variant="default"
                size="lg"
                disabled={
                  deletingAccount ||
                  !deleteAcknowledged ||
                  deleteConfirmText.trim() !== "XOA TAI KHOAN" ||
                  !deleteEmail.trim()
                }
                aria-busy={deletingAccount}
                onClick={() => void handleConfirmDeleteAccount()}
                className="min-h-11 px-2 text-sm bg-danger-action text-white hover:bg-danger-action-hover"
              >
                {deletingAccount ? "Đang xóa…" : "Xóa vĩnh viễn"}
              </Button>
            </div>
          </AppDialog>
        )}

      </main>
    </div>
  );
};
