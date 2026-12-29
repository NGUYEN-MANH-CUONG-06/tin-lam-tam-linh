import { normalizeContentRecord as normalizeApprovalSource } from "./contentRecordAdapter";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  Bell,
  BookmarkCheck,
  BookOpenText,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Copy,
  CreditCard,
  ClipboardCheck,
  Crown,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  Filter,
  Flame,
  Gift,
  Globe,
  Handshake,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutGrid,
  LibraryBig,
  Link2,
  List,
  ListChecks,
  Lock,
  LogOut,
  Mail,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  UsersRound,
  X,
} from "lucide-react";
import { useTheme } from "../hooks/useTheme";
import { ApiError, apiRequest } from "../lib/api";
import {
  loginAccount,
  logoutAccount,
  restoreSession,
} from "../data/authService";
import {
  loadAdminList,
  loadAdminOverview,
  loadAdminRevenueSummary,
  reviewAdminRecord,
  type AdminOverview,
  type AdminPage,
  type AdminRecord,
  type AdminRevenueSummary,
} from "../data/adminService";
import {
  countOpenCommerceAlerts,
  formatActivationRate,
  formatUpdatedClock,
  formatVnd,
  sumOverviewPendingReviews,
} from "./adminOverviewHelpers";
import { ContentEditor, type Kind } from "./ContentEditor";
import { ContentDetailModal } from "./ContentDetailModal";
import {
  formatContentResultRange,
  getContentCardCategory,
  getContentCardStatus,
  getContentFilterLabel,
  getPublicVisibilityStatus,
} from "./contentCardPresentation";
import {
  countCalendarSystems,
  filterAndSortCalendarRows,
  formatCalendarDateBadge,
  getCalendarRegionFilterLabel,
  getCalendarSystemFilterLabel,
  normalizeCalendarRegion,
  type CalendarRegionFilter,
  type CalendarSortMode,
  type CalendarSystemFilter,
} from "./calendarAdminHelpers";
import {
  classifyXamFortune,
  countXamCatalogGroups,
  filterAndSortXamRows,
  formatXamCategoryLabel,
  formatXamCollectionLabel,
  formatXamStickLabel,
  getXamCatalogFilterLabel,
  getXamFortuneTierLabel,
  isOriginalXamRow,
  type XamCatalogFilter,
  type XamFortuneTier,
  type XamSortMode,
} from "./xamAdminHelpers";
import {
  countRitualOrigins,
  countUsableRitualChecklists,
  filterRitualRows,
  formatRitualOccasionLabel,
  getRitualChecklistFilterLabel,
  getRitualOriginFilterLabel,
  isGroupAuthoredRitualRow,
  type RitualChecklistFilter,
  type RitualOriginFilter,
  type RitualRegionFilter,
} from "./ritualAdminHelpers";
import {
  classifyPrayerLanguage,
  countPrayerLanguages,
  extractPrayerLocator,
  filterPrayerRows,
  getPrayerLanguageFilterLabel,
  getPrayerLinkFilterLabel,
  hasLinkedRitual,
  type PrayerLanguageFilter,
  type PrayerLinkFilter,
  type PrayerRegionFilter,
} from "./prayerAdminHelpers";
import { SignalAdminPanel } from "./SignalAdminPanel";
import { AdminPartnershipsPanel } from "./AdminPartnershipsPanel";
import { AdminPaymentsPanel } from "./AdminPaymentsPanel";
import { AdminPaymentAlertsPanel } from "./AdminPaymentAlertsPanel";
import { AdminPartnerGiftsPanel } from "./AdminPartnerGiftsPanel";
import { AdminMembershipInterestsPanel } from "./AdminMembershipInterestsPanel";
import { AdminUsersPanel } from "./AdminUsersPanel";
import { AdminMembershipsPanel } from "./AdminMembershipsPanel";
import { AdminNotificationsPanel } from "./AdminNotificationsPanel";
import { AdminAuditLogsPanel } from "./AdminAuditLogsPanel";
import {
  SparklineChart,
  InteractiveTrendChart,
  DonutChart,
  ContentStatusBarChart,
  ContentSectionAnalyticsDeck,
} from "./AdminCharts";
import { LogoutConfirmDialog } from "../components/LogoutConfirmDialog";
import { toast, ToastContainer } from "../components/ui/Toast";
import { EDITOR_SECTIONS, getAdminAccessState, getAllowedAdminSection } from "./adminAccess";
import { allowedEditorialActions, editorialStatusLabel as sharedEditorialStatusLabel } from "../../../shared/editorial-workflow.mjs";
import { TeamAccessPanel } from "./TeamAccessPanel";
import { ReviewQueuePanel } from "./ReviewQueuePanel";
import {
  getAdminSectionFromSearch,
  getAdminSectionUrl,
  closeAdminOverlay,
  pushAdminOverlay,
  type AdminSection,
} from "./adminNavigation";
import "./admin.css";

type Section = AdminSection;
type ReviewField = "verified" | "active";
type ContentFilter = "all" | "DRAFT" | "IN_REVIEW" | "APPROVED" | "PUBLISHED" | "HIDDEN" | "REVOKED" | "needs_source";
type ViewMode = "grid" | "table";

function isReviewableSection(section: Section): section is Kind {
  return ["culture", "calendar", "xam", "rituals", "prayers"].includes(section);
}

const NAV: Array<{
  id: Section;
  label: string;
  icon: typeof LayoutDashboard;
  group: string;
}> = [
  {
    id: "overview",
    label: "Tổng quan",
    icon: LayoutDashboard,
    group: "TỔNG QUAN",
  },
  {
    id: "review-queue",
    label: "Hàng chờ duyệt",
    icon: ClipboardCheck,
    group: "KIỂM DUYỆT",
  },
  {
    id: "culture",
    label: "Kho văn hóa",
    icon: BookOpenText,
    group: "KHO NỘI DUNG",
  },
  {
    id: "calendar",
    label: "Lịch sự kiện",
    icon: CalendarDays,
    group: "KHO NỘI DUNG",
  },
  { id: "xam", label: "Danh mục xin xăm", icon: LibraryBig, group: "KHO NỘI DUNG" },
  { id: "rituals", label: "Nghi lễ", icon: BookOpenText, group: "KHO NỘI DUNG" },
  { id: "prayers", label: "Văn khấn", icon: FileCheck2, group: "KHO NỘI DUNG" },
  { id: "signals", label: "Lời chiêm nghiệm", icon: Sparkles, group: "KHO NỘI DUNG" },
  {
    id: "memberships",
    label: "Quản lý hội viên",
    icon: Crown,
    group: "VẬN HÀNH & ĐỐI TÁC",
  },
  {
    id: "payments",
    label: "Đơn thanh toán",
    icon: CreditCard,
    group: "VẬN HÀNH & ĐỐI TÁC",
  },
  {
    id: "payment-alerts",
    label: "Cảnh báo thanh toán",
    icon: ShieldAlert,
    group: "VẬN HÀNH & ĐỐI TÁC",
  },
  {
    id: "partnerships",
    label: "Đề xuất hợp tác",
    icon: Handshake,
    group: "VẬN HÀNH & ĐỐI TÁC",
  },
  {
    id: "partner-gifts",
    label: "Hộp quà văn hóa",
    icon: Gift,
    group: "VẬN HÀNH & ĐỐI TÁC",
  },
  {
    id: "membership-interests",
    label: "Quan tâm hội viên",
    icon: UsersRound,
    group: "VẬN HÀNH & ĐỐI TÁC",
  },
  {
    id: "users",
    label: "Quản lý người dùng",
    icon: UsersRound,
    group: "QUẢN TRỊ HỆ THỐNG",
  },
  {
    id: "notifications",
    label: "Thông báo hệ thống",
    icon: Bell,
    group: "QUẢN TRỊ HỆ THỐNG",
  },
  {
    id: "audit-logs",
    label: "Nhật ký quản trị",
    icon: FileCheck2,
    group: "QUẢN TRỊ HỆ THỐNG",
  },
  { id: "team", label: "Tài khoản nhóm", icon: UsersRound, group: "QUẢN TRỊ HỆ THỐNG" },
];

const TITLES: Record<
  Section,
  { title: string; description: string; tag: string }
> = {
  overview: {
    title: "Tổng quan vận hành",
    description:
      "Bảng tổng hợp chỉ số hoạt động, chất lượng nội dung và tiến độ kết nối hội viên.",
    tag: "TỔNG QUAN ĐIỀU HÀNH",
  },
  "review-queue": {
    title: "Hàng chờ duyệt",
    description: "Xem các nội dung thành viên gửi lên và mở đúng danh mục để thẩm định.",
    tag: "KIỂM DUYỆT NỘI DUNG",
  },
  culture: {
    title: "Kho văn hóa",
    description:
      "Kiểm tra nguồn tham khảo và quản lý trạng thái công khai của tư liệu văn hóa Việt.",
    tag: "TƯ LIỆU VĂN HÓA",
  },
  calendar: {
    title: "Lịch sự kiện",
    description:
      "Kiểm tra ngày âm/dương, loại sự kiện lễ hội và liên kết nguồn tham chiếu.",
    tag: "LỄ HỘI CỔ TRUYỀN",
  },
  xam: {
    title: "Danh mục xin xăm",
    description:
      "Quản lý thẻ xăm, thơ và diễn giải cùng trạng thái thẩm định.",
    tag: "CHIÊM NGHIỆM",
  },
  rituals: {
    title: "Nghi lễ truyền thống",
    description:
      "Rà soát quy trình nghi lễ, xuất xứ vùng miền và hướng dẫn phong tục chuẩn mực.",
    tag: "NGHI THỨC",
  },
  prayers: {
    title: "Văn khấn cổ truyền",
    description:
      "Đối chiếu văn tự Hán Nôm/Quốc ngữ, locator nguồn lưu trữ và xác nhận bản quyền.",
    tag: "VĂN TỰ THỜ CÚNG",
  },
  signals: {
    title: "Lời chiêm nghiệm",
    description: "Biên tập và duyệt nội dung check-in theo cảm xúc, ngữ cảnh và hồ sơ nguồn thực tế.",
    tag: "CHECK-IN · TƯ LIỆU BIÊN TẬP",
  },
  memberships: {
    title: "Quản lý hội viên",
    description: "Theo dõi trạng thái gói Tâm An, ngày hết hạn, gia hạn thủ công và hủy gói có lưu vết kiểm toán.",
    tag: "HỘI VIÊN & GIA HẠN",
  },
  users: {
    title: "Quản lý người dùng",
    description: "Tìm kiếm tài khoản, xem gói hội viên hiện tại và tạm khóa/mở khóa tài khoản có ghi nhật ký.",
    tag: "QUẢN LÝ TÀI KHOẢN",
  },
  notifications: {
    title: "Thông báo hệ thống",
    description: "Gửi thông báo trong ứng dụng tới toàn bộ tài khoản, hội viên đang hoạt động hoặc từng email cụ thể.",
    tag: "TRUYỀN THÔNG NỘI BỘ",
  },
  payments: {
    title: "Quản lý đơn thanh toán",
    description: "Theo dõi đơn hội viên, gói vật phẩm và đối soát giao dịch thời gian thực từ cổng thanh toán.",
    tag: "GIAO DỊCH & DOANH THU",
  },
  "payment-alerts": {
    title: "Cảnh báo giao dịch thanh toán",
    description: "Giám sát các giao dịch chênh lệch, nghi vấn hoặc sự cố IPN cần rà soát kiểm tra tài chính.",
    tag: "AN TOÀN TÀI CHÍNH",
  },
  partnerships: {
    title: "Quản lý đề xuất hợp tác",
    description: "Tiếp nhận và phản hồi hồ sơ liên hệ, đề xuất hợp tác từ các ban quản lý di tích và đối tác.",
    tag: "HỢP TÁC CHIẾN LƯỢC",
  },
  "partner-gifts": {
    title: "Hộp quà văn hóa từ đối tác",
    description: "Quản lý quà tặng văn hóa đối tác, liên kết trải nghiệm và trạng thái phân phối tới người dùng.",
    tag: "QUÀ TẶNG VĂN HÓA",
  },
  "membership-interests": {
    title: "Quan tâm hội viên",
    description:
      "Danh sách người dùng tiềm năng đã tự nguyện đăng ký nhận thông tin gói hội viên.",
    tag: "ĐĂNG KÝ NHẬN CẬP NHẬT",
  },
  "audit-logs": {
    title: "Nhật ký quản trị",
    description:
      "Lịch sử chi tiết mọi thao tác kiểm duyệt, thay đổi trạng thái nội dung của quản trị viên.",
    tag: "HỆ THỐNG KIỂM SOÁT",
  },
  team: {
    title: "Tài khoản nhóm",
    description: "Quản lý cơ cấu nhân sự, cấp quyền biên tập và kiểm soát an toàn truy cập nội bộ.",
    tag: "PHÂN QUYỀN NỘI BỘ",
  },
};

function readableError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403)
      return "Tài khoản đã đăng nhập nhưng chưa được cấp quyền ADMIN.";
    if (error.status === 401)
      return "Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.";
    return error.message;
  }
  return "Không thể tải dữ liệu. Hãy kiểm tra kết nối API rồi thử lại.";
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Có" : "Không";
  return String(value);
}

function dateValue(value: unknown) {
  if (!value) return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function editorialStatusLabel(row: AdminRecord) {
  const status = String(row.editorial_status || "DRAFT");
  return status === "REVOKED"
    ? `${sharedEditorialStatusLabel(status)} (dữ liệu cũ)`
    : sharedEditorialStatusLabel(status);
}

function getArticleProvenance(record: AdminRecord) {
  const content = record.content && typeof record.content === "object" ? record.content as Record<string, unknown> : {};
  return content.provenance && typeof content.provenance === "object" ? content.provenance as Record<string, unknown> : {};
}

function isGroupAuthoredCulture(record: AdminRecord) {
  return getArticleProvenance(record).contentType === "GROUP_AUTHORED";
}

function getRitualProvenance(record: AdminRecord) {
  return record.content_provenance && typeof record.content_provenance === "object"
    ? record.content_provenance as Record<string, unknown>
    : {};
}

function isGroupAuthoredRitual(record: AdminRecord) {
  return getRitualProvenance(record).contentType === "GROUP_AUTHORED";
}

function validPrayerApprovalSource(value: unknown) {
  if (typeof value !== "string") return false;
  const url = value.trim();
  if (!/^https:\/\/[^/?#\\\s]/i.test(url) || /[\s\\]/u.test(url)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function reviewProvenanceIsIncomplete(
  section: Section,
  record: AdminRecord,
  rightsConfirmed: boolean,
  usageRights: string,
  sourceUrl: string,
  sourceLocator: string,
  imageRightsConfirmed = false,
) {
  if (!rightsConfirmed) return true;
  if (section === "culture") {
    const provenance = getArticleProvenance(record);
    const groupAuthored = isGroupAuthoredCulture(record);
    const contentRightsIncomplete = groupAuthored
      ? usageRights !== "group-authored" || !String(provenance.contentRightsBasis || "").trim()
      : !["confirmed", "public-domain"].includes(usageRights);
    const imageRightsIncomplete = Boolean(record.image_url) && (
      !imageRightsConfirmed
      || !String(provenance.imageCaption || "").trim()
      || !String(provenance.imageSource || "").trim()
      || !String(provenance.imageRightsBasis || "").trim()
    );
    return contentRightsIncomplete || imageRightsIncomplete;
  }
  if (section === "rituals") {
    const provenance = getRitualProvenance(record);
    const imageRightsIncomplete = Boolean(record.image_url) && (
      !imageRightsConfirmed
      || !String(provenance.imageCaption || "").trim()
      || !String(provenance.imageCredit || "").trim()
      || !/^https:\/\/[^\s]+$/i.test(String(provenance.imageSource || "").trim())
      || !String(provenance.imageRightsBasis || "").trim()
    );
    const contentRightsIncomplete = isGroupAuthoredRitual(record)
      ? !String(provenance.authorOrOrganization || "").trim()
        || !String(provenance.scope || "").trim()
        || !String(provenance.contentRightsBasis || "").trim()
      : !/^https:\/\//i.test(sourceUrl.trim())
        || sourceLocator.trim().length < 2
        || !["confirmed", "public-domain"].includes(usageRights);
    return contentRightsIncomplete || imageRightsIncomplete;
  }
  if (section === "prayers") {
    return !validPrayerApprovalSource(sourceUrl)
      || sourceLocator.trim().length < 2
      || !["confirmed", "public-domain"].includes(usageRights);
  }
  return false;
}

function getCultureApprovalIssues(record: AdminRecord) {
  const content = record.content && typeof record.content === "object"
    ? record.content as Record<string, unknown>
    : {};
  const provenance = content.provenance && typeof content.provenance === "object"
    ? content.provenance as Record<string, unknown>
    : {};
  const groupAuthored = provenance.contentType === "GROUP_AUTHORED";
  const sections = Array.isArray(content.sections) ? content.sections : [];
  const issues: string[] = [];

  if (content.contentKind !== "article" || !sections.some((section) => {
    if (!section || typeof section !== "object") return false;
    return String((section as Record<string, unknown>).body || "").trim().length >= 120;
  })) {
    issues.push("cần ít nhất một phần nội dung dài 120 ký tự");
  }
  if (!groupAuthored && !String(provenance.sourceTitle || "").trim()) {
    issues.push("thiếu tên nguồn tư liệu");
  }
  if (!groupAuthored && !String(provenance.bibliography || provenance.sourceUrl || record.source || "").trim()) {
    issues.push("thiếu URL hoặc thông tin thư mục nguồn");
  }
  if (!groupAuthored && !String(provenance.sourceLocator || "").trim()) {
    issues.push("thiếu trang hoặc vị trí trích dẫn");
  }
  if (Boolean(record.image_url) && (
    !String(provenance.imageCaption || "").trim()
    || !String(provenance.imageSource || "").trim()
    || !String(provenance.imageRightsBasis || "").trim()
  )) {
    issues.push("ảnh cần chú thích, nguồn ảnh và căn cứ quyền sử dụng");
  }
  return issues;
}

function reviewSubmitBlockMessage(
  section: Section | null,
  record: AdminRecord,
  reviewField: ReviewField | null,
  reviewValue: boolean,
  reviewNote: string,
  rightsConfirmed: boolean,
  usageRights: string,
  sourceUrl: string,
  sourceLocator: string,
  imageRightsConfirmed = false,
) {
  if (reviewField !== "verified" || !reviewValue) return "";
  if (!section || !isReviewableSection(section)) return "";
  if (section === "culture") {
    const issues = getCultureApprovalIssues(record);
    if (issues.length) {
      return `Chưa thể phê duyệt: ${issues.join("; ")}. Hãy yêu cầu Editor bổ sung rồi gửi duyệt lại.`;
    }
  }
  if (reviewNote.trim().length < 8) return "Ghi chú thẩm định cần ít nhất 8 ký tự.";
  if (reviewProvenanceIsIncomplete(section, record, rightsConfirmed, usageRights, sourceUrl, sourceLocator, imageRightsConfirmed)) {
    if (!rightsConfirmed) return "Hãy đánh dấu xác nhận đã đối chiếu nguồn và quyền sử dụng ở trên.";
    if (section === "prayers" && !validPrayerApprovalSource(sourceUrl)) return "Nhập URL HTTPS hợp lệ có tên máy chủ.";
    if (section === "culture" && isGroupAuthoredCulture(record)
      && (usageRights !== "group-authored" || !String(getArticleProvenance(record).contentRightsBasis || "").trim())) {
      return "Hãy xác nhận nội dung nguyên bản do nhóm biên soạn và kiểm tra căn cứ quyền nội dung trong hồ sơ.";
    }
    if (section === "culture" && Boolean(record.image_url) && !imageRightsConfirmed) {
      return "Bài có ảnh: hãy xác nhận đã kiểm tra hồ sơ nguồn và quyền ảnh riêng.";
    }
    if (section === "rituals" && Boolean(record.image_url)) {
      const provenance = getRitualProvenance(record);
      if (!String(provenance.imageCaption || "").trim()) return "Ảnh tổng quan nghi lễ còn thiếu chú thích.";
      if (!String(provenance.imageCredit || "").trim()) return "Ảnh tổng quan nghi lễ còn thiếu tác giả hoặc thông tin ghi công.";
      if (!/^https:\/\/[^\s]+$/i.test(String(provenance.imageSource || "").trim())) return "Ảnh tổng quan nghi lễ cần URL HTTPS của trang nguồn ảnh.";
      if (!String(provenance.imageRightsBasis || "").trim()) return "Ảnh tổng quan nghi lễ còn thiếu căn cứ quyền sử dụng.";
      if (!imageRightsConfirmed) return "Hãy xác nhận đã kiểm tra riêng căn cứ quyền sử dụng ảnh nghi lễ.";
    }
    if (section === "culture" && Boolean(record.image_url) && (
      !String(getArticleProvenance(record).imageCaption || "").trim()
      || !String(getArticleProvenance(record).imageSource || "").trim()
      || !String(getArticleProvenance(record).imageRightsBasis || "").trim()
    )) {
      return "Ảnh cần có chú thích, nguồn ảnh và căn cứ quyền sử dụng trong hồ sơ.";
    }
    if ((section === "culture" || section === "prayers" || (section === "rituals" && !isGroupAuthoredRitual(record)))
      && !["confirmed", "public-domain"].includes(usageRights)) {
      return "Hãy chọn căn cứ quyền sử dụng đã xác minh: có giấy phép hoặc thuộc phạm vi công cộng.";
    }
    return "Hãy hoàn tất các trường nguồn và căn cứ quyền bắt buộc ở trên.";
  }
  return "";
}

function getRecordTitle(row: AdminRecord, section: Section): string {
  if (typeof row.title === "string" && row.title.trim()) {
    return row.title.trim();
  }
  if (typeof row.name === "string" && row.name.trim()) {
    return row.name.trim();
  }
  if (section === "xam") {
    const stick =
      row.stick_number !== undefined && row.stick_number !== null
        ? `Thẻ số ${row.stick_number}`
        : "Thẻ xăm";
    const cat = row.category ? `: ${row.category}` : "";
    const fortune = row.fortune_level ? ` (${row.fortune_level})` : "";
    return `${stick}${cat}${fortune}`;
  }
  if (typeof row.email === "string" && row.email.trim()) {
    return row.email.trim();
  }
  if (typeof row.action === "string" && row.action.trim()) {
    return row.action.trim();
  }
  if (typeof row.slug === "string" && row.slug.trim()) {
    return `/${row.slug.trim()}`;
  }
  if (row.id) {
    return `Mục #${String(row.id).slice(0, 8)}`;
  }
  return "Không có tiêu đề";
}

export default function AdminApp() {
  const { dark, toggleTheme } = useTheme();
  const [section, setSection] = useState<Section>(() =>
    getAdminSectionFromSearch(window.location.search),
  );
  const [adminName, setAdminName] = useState("");
  const [userRole, setUserRole] = useState("USER");
  const [booting, setBooting] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [sessionUnavailable, setSessionUnavailable] = useState("");
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [revenueSummary, setRevenueSummary] = useState<AdminRevenueSummary | null>(null);
  const [revenueError, setRevenueError] = useState("");
  const [signalsPendingCount, setSignalsPendingCount] = useState<number | null>(null);
  const [lastOverviewSyncAt, setLastOverviewSyncAt] = useState<Date | null>(null);
  const [pendingQueueCount, setPendingQueueCount] = useState<number | null>(null);
  const [reviewQueueKey, setReviewQueueKey] = useState(0);
  const [panelRefreshKey, setPanelRefreshKey] = useState(0);
  const closingOverlayRef = useRef(false);
  const [pageData, setPageData] = useState<AdminPage<AdminRecord> | null>(null);
  const [rows, setRows] = useState<AdminRecord[]>([]);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [publishingXam, setPublishingXam] = useState(false);
  const [confirmPublishXam, setConfirmPublishXam] = useState(false);
  const [xamPublicationMessage, setXamPublicationMessage] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [reviewRecord, setReviewRecord] = useState<AdminRecord | null>(null);
  const [reviewField, setReviewField] = useState<ReviewField | null>(null);
  const [reviewSection, setReviewSection] = useState<Kind | null>(null);
  const [reviewValue, setReviewValue] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [imageRightsConfirmed, setImageRightsConfirmed] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceLocator, setSourceLocator] = useState("");
  const [usageRights, setUsageRights] = useState<
    "confirmed" | "public-domain" | "permission-required" | "unknown" | "group-authored"
  >("unknown");
  const [editing, setEditing] = useState<{
    kind: "culture" | "calendar" | "xam" | "rituals" | "prayers";
    id?: string;
  } | null>(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    const contentEdit = params.get("contentEdit") as Kind | null;
    if (contentEdit && ["culture", "calendar", "xam", "rituals", "prayers"].includes(contentEdit)) {
      const editId = params.get("editId") || undefined;
      return { kind: contentEdit, id: editId };
    }
    return null;
  });
  const [savingReview, setSavingReview] = useState(false);
  const [contentDetails, setContentDetails] = useState<{ kind: Kind; id: string; record: AdminRecord } | null>(null);
  const [changeRequestNote, setChangeRequestNote] = useState("");
  const [contentDetailError, setContentDetailError] = useState("");

  // New Interactive Controls
  const [activeFilter, setActiveFilter] = useState<ContentFilter>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [calendarSystemFilter, setCalendarSystemFilter] = useState<CalendarSystemFilter>("all");
  const [calendarRegionFilter, setCalendarRegionFilter] = useState<CalendarRegionFilter>("all");
  const [calendarSortMode, setCalendarSortMode] = useState<CalendarSortMode>("default");
  const [xamCatalogFilter, setXamCatalogFilter] = useState<XamCatalogFilter>("all");
  const [xamFortuneFilter, setXamFortuneFilter] = useState<XamFortuneTier>("all");
  const [xamSortMode, setXamSortMode] = useState<XamSortMode>("default");
  const [ritualOriginFilter, setRitualOriginFilter] = useState<RitualOriginFilter>("all");
  const [ritualChecklistFilter, setRitualChecklistFilter] = useState<RitualChecklistFilter>("all");
  const [ritualRegionFilter, setRitualRegionFilter] = useState<RitualRegionFilter>("all");
  const [prayerLanguageFilter, setPrayerLanguageFilter] = useState<PrayerLanguageFilter>("all");
  const [prayerLinkFilter, setPrayerLinkFilter] = useState<PrayerLinkFilter>("all");
  const [prayerRegionFilter, setPrayerRegionFilter] = useState<PrayerRegionFilter>("all");
  const latestRequest = useRef(0);

  const resetCalendarSubFilters = () => {
    setCalendarSystemFilter("all");
    setCalendarRegionFilter("all");
    setCalendarSortMode("default");
  };

  const resetXamSubFilters = () => {
    setXamCatalogFilter("all");
    setXamFortuneFilter("all");
    setXamSortMode("default");
  };

  const resetRitualSubFilters = () => {
    setRitualOriginFilter("all");
    setRitualChecklistFilter("all");
    setRitualRegionFilter("all");
  };

  const resetPrayerSubFilters = () => {
    setPrayerLanguageFilter("all");
    setPrayerLinkFilter("all");
    setPrayerRegionFilter("all");
  };

  const fetchSection = useCallback(
    async (target: Section, nextPage = 1, query = "", status: ContentFilter = "all") => {
      if (target === "signals" || target === "review-queue") {
        latestRequest.current += 1;
        setLoading(false);
        setPageData(null);
        setRows([]);
        return;
      }
      const requestId = ++latestRequest.current;
      setLoading(true);
      setError("");
      try {
        if (target === "overview") {
          const [overviewResult, revenueResult, signalsResult] = await Promise.allSettled([
            loadAdminOverview(),
            loadAdminRevenueSummary("production", 30),
            apiRequest<{ pagination?: { total?: number } }>("/admin/signals?page=1&status=IN_REVIEW"),
          ]);
          if (requestId !== latestRequest.current) return;
          if (overviewResult.status === "rejected") {
            throw overviewResult.reason;
          }
          setOverview(overviewResult.value);
          setLastOverviewSyncAt(new Date());
          if (revenueResult.status === "fulfilled") {
            setRevenueSummary(revenueResult.value);
            setRevenueError("");
          } else {
            setRevenueSummary(null);
            setRevenueError("Chưa tải được tóm tắt doanh thu; mở mục Đơn thanh toán để xem chi tiết.");
          }
          if (signalsResult.status === "fulfilled") {
            setSignalsPendingCount(Number(signalsResult.value?.pagination?.total || 0));
          }
          setPageData(null);
          setRows([]);
        } else if (
          target === "payments" ||
          target === "payment-alerts" ||
          target === "partnerships" ||
          target === "partner-gifts" ||
          target === "membership-interests" ||
          target === "memberships" ||
          target === "users" ||
          target === "notifications" ||
          target === "audit-logs" ||
          target === "team"
        ) {
          if (requestId !== latestRequest.current) return;
          setPageData(null);
          setRows([]);
        } else {
          const data = await loadAdminList<AdminRecord>(
            target,
            nextPage,
            query,
            status,
          );
          if (requestId !== latestRequest.current) return;
          setPageData(data);
          setRows(data.items);
        }
      } catch (loadError) {
        if (requestId !== latestRequest.current) return;
        const message = readableError(loadError);
        setError(message);
        if (loadError instanceof ApiError && loadError.status === 403)
          setForbidden(true);
      } finally {
        if (requestId === latestRequest.current) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let mounted = true;
    
    void restoreSession().then(async (session) => {
      if (!mounted) return;
      const user = session.user;
      if (session.status === "unavailable") {
        setSessionUnavailable(session.message);
        setBooting(false);
        return;
      }
      if (!user) {
        setBooting(false);
        // Chưa đăng nhập: chuyển hướng sang màn hình đăng nhập chung
        window.location.replace("/?login=true&redirect=/admin");
        return;
      }
      if (user.role?.toUpperCase() === "EDITOR") {
        const requestedSection = getAdminSectionFromSearch(window.location.search);
        const editorSection = EDITOR_SECTIONS.includes(requestedSection as (typeof EDITOR_SECTIONS)[number])
          ? requestedSection
          : "culture";
        window.location.replace(`/editor?section=${encodeURIComponent(editorSection)}`);
        return;
      }
      const access = getAdminAccessState(user);
      if (access === "forbidden") {
        setForbidden(true);
        setBooting(false);
        return;
      }
      setAdminName(user.name);
      setUserRole(user.role?.toUpperCase() || "USER");
      setIsAuthenticated(true);
      const requestedSection = getAdminSectionFromSearch(window.location.search);
      const initialSection = getAllowedAdminSection(user.role, requestedSection) as Section;
      const requestedStatus = new URLSearchParams(window.location.search).get("status") as ContentFilter | null;
      const initialFilter: ContentFilter = requestedStatus && ["all", "DRAFT", "IN_REVIEW", "APPROVED", "PUBLISHED", "HIDDEN", "REVOKED", "needs_source"].includes(requestedStatus)
        ? requestedStatus
        : "all";
      setSection(initialSection);
      setActiveFilter(initialFilter);
      if (initialSection !== requestedSection) {
        window.history.replaceState(window.history.state, "", getAdminSectionUrl(window.location.href, initialSection));
      }
      await fetchSection(initialSection, 1, "", initialFilter);
      if (mounted) {
        setBooting(false);
        if (initialSection !== "overview") {
          void Promise.allSettled([
            loadAdminOverview(),
            loadAdminRevenueSummary("production", 30),
            apiRequest<{ pagination?: { total?: number } }>("/admin/signals?page=1&status=IN_REVIEW"),
          ]).then(([overviewRes, revenueRes, signalsRes]) => {
            if (!mounted) return;
            if (overviewRes.status === "fulfilled" && overviewRes.value) {
              setOverview(overviewRes.value);
              setLastOverviewSyncAt(new Date());
            }
            if (revenueRes.status === "fulfilled" && revenueRes.value) {
              setRevenueSummary(revenueRes.value);
              setRevenueError("");
            }
            if (signalsRes.status === "fulfilled") {
              setSignalsPendingCount(Number(signalsRes.value?.pagination?.total || 0));
            }
          });
        }
        try {
          const justLoggedIn = sessionStorage.getItem("tltl_admin_just_logged_in");
          if (justLoggedIn) {
            sessionStorage.removeItem("tltl_admin_just_logged_in");
            toast.success(
              `Chào mừng Quản trị viên ${justLoggedIn} đã trở lại Cổng điều hành Tin Lắm Tâm Linh!`,
              "Đăng nhập thành công"
            );
          }
        } catch {}
      }
    });
    return () => {
      mounted = false;
    };
  }, [fetchSection]);

  const navigate = (target: Section, initialFilter: ContentFilter = "all") => {
    if (userRole === "EDITOR" && !EDITOR_SECTIONS.includes(target as (typeof EDITOR_SECTIONS)[number])) return;
    const nextUrl = new URL(getAdminSectionUrl(window.location.href, target), window.location.origin);
    if (initialFilter === "all") nextUrl.searchParams.delete("status");
    else nextUrl.searchParams.set("status", initialFilter);
    nextUrl.searchParams.delete("signalEdit");
    nextUrl.searchParams.delete("signalDetail");
    window.history.pushState(
      { adminSection: target, status: initialFilter },
      "",
      `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
    );
    setSection(target);
    setPage(1);
    setSearch("");
    setSearchDraft("");
    setActiveFilter(initialFilter);
    resetCalendarSubFilters();
    resetXamSubFilters();
    resetRitualSubFilters();
    resetPrayerSubFilters();
    setReviewRecord(null);
    setEditing(null);
    setConfirmPublishXam(false);
    setMobileNavOpen(false);
    window.dispatchEvent(new CustomEvent("admin:close-modals"));
    void fetchSection(target, 1, "", initialFilter);
  };

  const applyContentFilter = (nextFilter: ContentFilter) => {
    const nextUrl = new URL(window.location.href);
    if (nextFilter === "all") nextUrl.searchParams.delete("status");
    else nextUrl.searchParams.set("status", nextFilter);
    window.history.replaceState(
      window.history.state,
      "",
      `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
    );
    setActiveFilter(nextFilter);
    resetCalendarSubFilters();
    resetXamSubFilters();
    resetRitualSubFilters();
    resetPrayerSubFilters();
    setPage(1);
    void fetchSection(section, 1, search, nextFilter);
  };

  useEffect(() => {
    const handlePopState = () => {
      if (closingOverlayRef.current) {
        closingOverlayRef.current = false;
        return;
      }
      setContentDetails(null);
      const params = new URLSearchParams(window.location.search);
      const contentEdit = params.get("contentEdit") as Kind | null;
      if (contentEdit && ["culture", "calendar", "xam", "rituals", "prayers"].includes(contentEdit)) {
        const editId = params.get("editId") || undefined;
        setEditing({ kind: contentEdit, id: editId });
      } else {
        setEditing(null);
      }
      if (reviewRecord) {
        setReviewRecord(null);
        setReviewField(null);
        return;
      }
      const target = getAllowedAdminSection(userRole, getAdminSectionFromSearch(window.location.search)) as Section;
      const requested = getAdminSectionFromSearch(window.location.search);
      if (target !== requested) {
        window.history.replaceState(window.history.state, "", getAdminSectionUrl(window.location.href, target));
      }
      setSection(target);
      setPage(1);
      setSearch("");
      setSearchDraft("");
      resetCalendarSubFilters();
      resetXamSubFilters();
      resetRitualSubFilters();
      resetPrayerSubFilters();
      const requestedStatus = new URLSearchParams(window.location.search).get("status") as ContentFilter | null;
      const restoredFilter: ContentFilter = requestedStatus && ["all", "DRAFT", "IN_REVIEW", "APPROVED", "PUBLISHED", "HIDDEN", "REVOKED", "needs_source"].includes(requestedStatus)
        ? requestedStatus
        : "all";
      setActiveFilter(restoredFilter);
      setReviewRecord(null);
      void fetchSection(target, 1, "", restoredFilter);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [fetchSection, reviewRecord, userRole]);

  const openContentEditor = (kind: Kind, id?: string) => {
    setEditing({ kind, id });
    const url = new URL(window.location.href);
    url.searchParams.set("contentEdit", kind);
    if (id) url.searchParams.set("editId", id);
    else url.searchParams.delete("editId");
    const currentState = window.history.state;
    const baseState = currentState && typeof currentState === "object" ? currentState : {};
    window.history.pushState(
      { ...baseState, adminOverlay: "content-editor", contentEdit: kind, editId: id },
      "",
      url.toString(),
    );
  };

  const openContentDetails = async (kind: Kind, id: string) => {
    setContentDetailError("");
    setChangeRequestNote("");
    try {
      const record = await apiRequest<AdminRecord>(`/admin/${kind}/${encodeURIComponent(id)}`);
      setContentDetails({ kind, id, record });
    } catch (detailError) {
      setContentDetailError(detailError instanceof Error ? detailError.message : "Không thể tải nội dung.");
    }
  };

  const closeContentDetails = () => {
    setContentDetails(null);
  };

  const requestContentChanges = async () => {
    if (!contentDetails || changeRequestNote.trim().length < 8) {
      setContentDetailError("Vui lòng nhập lý do chỉnh sửa, tối thiểu 8 ký tự.");
      return;
    }
    setContentDetailError("");
    try {
      await apiRequest(`/admin/${contentDetails.kind}/${encodeURIComponent(contentDetails.id)}/request-changes`, {
        method: "POST",
        body: JSON.stringify({ expectedUpdatedAt: contentDetails.record.updated_at, reviewNote: changeRequestNote.trim() }),
      });
      const title = getRecordTitle(contentDetails.record, contentDetails.kind);
      closeContentDetails();
      setChangeRequestNote("");
      setReviewQueueKey((key) => key + 1);
      await fetchSection(section, page, search, activeFilter);
      toast.success(`Đã gửi yêu cầu chỉnh sửa cho nội dung "${title}".`, "Yêu cầu chỉnh sửa");
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : "Không thể gửi yêu cầu chỉnh sửa.";
      setContentDetailError(msg);
      toast.error(msg, "Lỗi gửi yêu cầu");
    }
  };

  const closeContentEditor = () => {
    setEditing(null);
    if (window.history.state?.adminOverlay === "content-editor") {
      closingOverlayRef.current = true;
      closeAdminOverlay("content-editor");
    } else {
      const url = new URL(window.location.href);
      url.searchParams.delete("contentEdit");
      url.searchParams.delete("editId");
      window.history.replaceState(window.history.state, "", url.toString());
    }
  };

  const closeReview = () => {
    setReviewRecord(null);
    setReviewField(null);
    setReviewSection(null);
    if (window.history.state?.adminOverlay === "review") {
      closingOverlayRef.current = true;
      closeAdminOverlay("review");
    }
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = searchDraft.trim();
    setSearch(next);
    setPage(1);
    if (section !== "overview") void fetchSection(section, 1, next, activeFilter);
  };

  const handleClearSearch = () => {
    setSearchDraft("");
    setSearch("");
    setPage(1);
    if (section !== "overview") void fetchSection(section, 1, "", activeFilter);
  };

  const publishOriginalXam = async () => {
    if (publishingXam || userRole !== "ADMIN") return;
    setConfirmPublishXam(false);
    setPublishingXam(true);
    setError("");
    setXamPublicationMessage("");
    try {
      const result = await apiRequest<{ count: number }>("/admin/xam/original/publish", {
        method: "POST",
        body: JSON.stringify({ reviewNote: "Phát hành catalog sau khi xác nhận riêng trên Admin Dashboard." }),
      });
      setXamPublicationMessage(`Đã phát hành ${result.count} quẻ.`);
      await fetchSection("xam", 1, search, activeFilter);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể phát hành bộ quẻ.");
    } finally {
      setPublishingXam(false);
    }
  };

  const changePage = (nextPage: number) => {
    setPage(nextPage);
    void fetchSection(section, nextPage, search, activeFilter);
  };

  const beginReview = (record: AdminRecord, field: ReviewField, targetSection: Kind = section as Kind) => {
    pushAdminOverlay("review");
    setReviewRecord(record);
    setReviewField(field);
    setReviewSection(targetSection);
    setReviewValue(!Boolean(record[field]));
    setReviewNote("");
    setRightsConfirmed(false);
    setImageRightsConfirmed(false);
    setSourceUrl(typeof record.source === "string" ? record.source : "");
    setSourceLocator(
      targetSection === "prayers" && field === "verified" && !record.verified
        ? normalizeApprovalSource(record as Record<string, unknown>).sourceLocator
        : targetSection === "rituals" ? String(getRitualProvenance(record).sourceLocator || "") : "",
    );
    setUsageRights("unknown");
  };

  const saveReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const targetSection = reviewSection;
    if (!reviewRecord || !reviewField || !targetSection || !isReviewableSection(targetSection)) return;
    setSavingReview(true);
    setError("");
    try {
      const needsRights =
        (targetSection === "culture" || targetSection === "xam" || targetSection === "rituals" || targetSection === "prayers") &&
        reviewField === "verified" &&
        reviewValue;
      if (reviewField === "verified" && !reviewValue) {
        await apiRequest(`/admin/${targetSection}/${encodeURIComponent(reviewRecord.id)}/revoke-approval`, {
          method: "POST",
          body: JSON.stringify({ expectedUpdatedAt: String(reviewRecord.updated_at || ""), reviewNote: reviewNote.trim() }),
        });
      } else {
        await reviewAdminRecord(targetSection, reviewRecord.id, {
          expectedUpdatedAt: String(reviewRecord.updated_at || ""),
          [reviewField]: reviewValue,
          reviewNote,
          ...(needsRights
            ? {
                rightsConfirmed,
                ...((targetSection === "culture" || (targetSection === "rituals" && Boolean(reviewRecord.image_url))) ? { imageRightsConfirmed } : {}),
                ...(targetSection === "rituals" || targetSection === "prayers"
                  ? { source: targetSection === "rituals" && isGroupAuthoredRitual(reviewRecord) ? "" : sourceUrl.trim() }
                  : {}),
                sourceLocator,
                usageRights,
              }
            : {}),
        });
      }
      const title = getRecordTitle(reviewRecord, targetSection);
      const isApproved = reviewField === "verified" && reviewValue;
      const isRevoked = reviewField === "verified" && !reviewValue;
      const isPublished = reviewField === "active" && reviewValue;
      const isHidden = reviewField === "active" && !reviewValue;

      closeReview();
      setPage(1);
      setReviewQueueKey((key) => key + 1);
      if (section === targetSection) await fetchSection(targetSection, 1, search, activeFilter);

      if (isApproved) {
        toast.success(`Đã duyệt nội dung: "${title}"`, "Duyệt nội dung thành công");
      } else if (isRevoked) {
        toast.info(`Đã thu hồi duyệt và đưa "${title}" về bản nháp để chỉnh sửa.`, "Thu hồi duyệt để chỉnh sửa");
      } else if (isPublished) {
        toast.success(`Nội dung "${title}" đã được công khai trên hệ thống.`, "Công khai thành công");
      } else if (isHidden) {
        toast.info(`Nội dung "${title}" đã được chuyển sang chế độ ẩn.`, "Đã ẩn nội dung");
      }
    } catch (saveError) {
      const msg = readableError(saveError);
      setError(msg);
      toast.error(msg, "Thao tác không thành công");
    } finally {
      setSavingReview(false);
    }
  };

  const handleLogout = async () => {
    
    const result = await logoutAccount();
    setIsAuthenticated(false);
    setForbidden(false);
    setOverview(null);
    setRows([]);
    window.location.replace(result.serverRevoked ? "/?screen=login" : "/?screen=login&logout=unconfirmed");
  };

  const calendarSystemCounts = useMemo(
    () => (section === "calendar" ? countCalendarSystems(rows) : { all: 0, lunar: 0, solar: 0 }),
    [rows, section],
  );
  const hasCalendarSubFilters =
    section === "calendar" &&
    (calendarSystemFilter !== "all" ||
      calendarRegionFilter !== "all" ||
      calendarSortMode !== "default");
  const xamCatalogCounts = useMemo(
    () => (section === "xam" ? countXamCatalogGroups(rows) : { all: 0, original: 0, traditional: 0 }),
    [rows, section],
  );
  const hasXamSubFilters =
    section === "xam" &&
    (xamCatalogFilter !== "all" ||
      xamFortuneFilter !== "all" ||
      xamSortMode !== "default");
  const ritualOriginCounts = useMemo(
    () => (section === "rituals" ? countRitualOrigins(rows) : { all: 0, group: 0, external: 0 }),
    [rows, section],
  );
  const hasRitualSubFilters =
    section === "rituals" &&
    (ritualOriginFilter !== "all" ||
      ritualChecklistFilter !== "all" ||
      ritualRegionFilter !== "all");
  const prayerLanguageCounts = useMemo(
    () => (section === "prayers" ? countPrayerLanguages(rows) : { all: 0, quocNgu: 0, hanNom: 0 }),
    [rows, section],
  );
  const hasPrayerSubFilters =
    section === "prayers" &&
    (prayerLanguageFilter !== "all" ||
      prayerLinkFilter !== "all" ||
      prayerRegionFilter !== "all");
  const filteredRows = useMemo(() => {
    if (section === "calendar") {
      return filterAndSortCalendarRows(rows, {
        calendarSystem: calendarSystemFilter,
        region: calendarRegionFilter,
        sortMode: calendarSortMode,
      });
    }
    if (section === "xam") {
      return filterAndSortXamRows(rows, {
        catalog: xamCatalogFilter,
        fortune: xamFortuneFilter,
        sortMode: xamSortMode,
      });
    }
    if (section === "rituals") {
      return filterRitualRows(rows, {
        origin: ritualOriginFilter,
        checklist: ritualChecklistFilter,
        region: ritualRegionFilter,
      });
    }
    if (section === "prayers") {
      return filterPrayerRows(rows, {
        language: prayerLanguageFilter,
        link: prayerLinkFilter,
        region: prayerRegionFilter,
      });
    }
    return rows;
  }, [
    rows,
    section,
    calendarSystemFilter,
    calendarRegionFilter,
    calendarSortMode,
    xamCatalogFilter,
    xamFortuneFilter,
    xamSortMode,
    ritualOriginFilter,
    ritualChecklistFilter,
    ritualRegionFilter,
    prayerLanguageFilter,
    prayerLinkFilter,
    prayerRegionFilter,
  ]);

  // Statistics for content deck
  const contentStats = useMemo(() => {
    const stats = pageData?.stats;
    const statuses = stats?.statuses;
    const total = stats?.total ?? pageData?.pagination.total ?? rows.length;
    const verifiedCount = statuses ? statuses.APPROVED + statuses.PUBLISHED + statuses.HIDDEN : rows.filter((r) => Boolean(r.verified)).length;
    const hasSourceCount = stats?.withSource ?? rows.filter((r) => Boolean(r.source)).length;
    const activeCount = statuses?.PUBLISHED ?? rows.filter((r) => Boolean(r.active)).length;
    const north = stats?.regions.NORTH ?? 0;
    const central = stats?.regions.CENTRAL ?? 0;
    const south = stats?.regions.SOUTH ?? 0;
    const nation = stats?.regions.NATIONWIDE ?? 0;

    return {
      total,
      verifiedCount,
      hasSourceCount,
      activeCount,
      regionCounts: { north, central, south, nation },
      statuses: statuses ?? { DRAFT: 0, IN_REVIEW: 0, APPROVED: 0, PUBLISHED: 0, HIDDEN: 0, REVOKED: 0 },
      missingSource: stats?.missingSource ?? Math.max(0, total - hasSourceCount),
    };
  }, [pageData, rows, section]);

  if (booting) {
    return (
      <div className="admin-boot-screen" role="status">
        <div className="admin-boot-spinner-wrap">
          <div className="admin-boot-spinner" />
          <ShieldCheck size={28} className="admin-boot-icon" />
        </div>
        <p className="admin-boot-title">Tin Lắm Tâm Linh</p>
        <span className="admin-boot-subtitle">Đang tải dữ liệu quản trị…</span>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="admin-boot-screen" role="alert">
        <div className="admin-boot-spinner-wrap">
          <Lock size={28} className="admin-boot-icon" />
        </div>
        <p className="admin-boot-title">Tài khoản chưa có quyền quản trị</p>
        <span className="admin-boot-subtitle">
          Chỉ tài khoản ADMIN mới có thể truy cập khu vực này.
        </span>
        <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
          <a className="admin-secondary-button" href="/">Về ứng dụng</a>
          <button
            className="admin-secondary-button"
            type="button"
            onClick={() => void handleLogout()}
          >
            <LogOut size={16} /> Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  if (sessionUnavailable) {
    return (
      <div className="admin-boot-screen" role="alert">
        <div className="admin-boot-spinner-wrap"><ShieldCheck size={28} className="admin-boot-icon" /></div>
        <p className="admin-boot-title">Chưa xác minh được phiên quản trị</p>
        <span className="admin-boot-subtitle">{sessionUnavailable}</span>
        <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
          <a className="admin-secondary-button" href="/?login=true&redirect=/admin">Thử đăng nhập lại</a>
          <a className="admin-secondary-button" href="/">Về ứng dụng</a>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="admin-boot-screen" role="status">
        <div className="admin-boot-spinner-wrap">
          <div className="admin-boot-spinner" />
          <ShieldCheck size={28} className="admin-boot-icon" />
        </div>
        <p className="admin-boot-title">Cổng Quản Trị Tin Lắm Tâm Linh</p>
        <span className="admin-boot-subtitle">
          Chưa xác thực phiên quản trị. Đang chuyển hướng về cổng đăng nhập…{" "}
          <a
            href="/?login=true&redirect=/admin"
            style={{ color: "var(--admin-gold)", textDecoration: "underline", marginLeft: "6px" }}
          >
            Nhấn vào đây nếu trang không tự chuyển
          </a>
        </span>
      </div>
    );
  }

  const current = TITLES[section];
  const isCommerceSection =
    section === "payments" ||
    section === "payment-alerts" ||
    section === "partnerships" ||
    section === "partner-gifts" ||
    section === "membership-interests" ||
    section === "memberships" ||
    section === "users" ||
    section === "notifications" ||
    section === "audit-logs" ||
    section === "team";
  const hasSearch =
    section !== "overview" &&
    section !== "review-queue" &&
    section !== "audit-logs" &&
    section !== "signals" &&
    !isCommerceSection;
  const canCreate = userRole === "EDITOR" && (
    section === "culture" ||
    section === "calendar" ||
    section === "xam" ||
    section === "rituals" ||
    section === "prayers");
  const isContentSection =
    section === "culture" ||
    section === "calendar" ||
    section === "xam" ||
    section === "rituals" ||
    section === "prayers";

  const handleTopbarRefresh = () => {
    if (section === "signals") {
      window.dispatchEvent(new CustomEvent("admin:signal-refresh"));
    } else if (section === "review-queue") {
      setReviewQueueKey((k) => k + 1);
    } else if (isCommerceSection) {
      setPanelRefreshKey((k) => k + 1);
    } else {
      void fetchSection(section, page, search, activeFilter);
    }
  };

  return (
    <div className="admin-shell">
      {mobileNavOpen && (
        <button
          className="admin-nav-scrim"
          type="button"
          aria-label="Đóng menu điều hướng"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Modern Luxury Obsidian Sidebar */}
      <aside
        className={`admin-sidebar ${mobileNavOpen ? "is-open" : ""}`}
        aria-label="Điều hướng quản trị"
      >
        <div className="admin-sidebar-header">
          <a
            href="/admin"
            className="admin-brand"
              aria-label="Cổng quản trị Tin Lắm Tâm Linh"
          >
            <span className="admin-brand-mark">
              <ShieldCheck size={20} aria-hidden="true" />
            </span>
            <div className="admin-brand-text">
              <strong>Tin Lắm Tâm Linh</strong>
              <small>QUẢN TRỊ NỘI BỘ</small>
            </div>
          </a>
          <div className="admin-portal-badge">{userRole === "ADMIN" ? "ADMIN" : "BIÊN TẬP"}</div>
        </div>

        <nav className="admin-nav">
          {NAV.filter((item) => userRole === "ADMIN" || EDITOR_SECTIONS.includes(item.id as (typeof EDITOR_SECTIONS)[number])).map((item, index, visibleNav) => {
            const Icon = item.icon;
            const previous = visibleNav[index - 1];
            const totalOverviewPending = sumOverviewPendingReviews(overview?.content, signalsPendingCount);
            const displayPendingCount =
              pendingQueueCount !== null ? pendingQueueCount : (overview ? totalOverviewPending : null);
            const openCommerceAlerts = countOpenCommerceAlerts(revenueSummary);

            return (
              <div key={item.id} className="admin-nav-group-wrapper">
                {item.group !== previous?.group && (
                  <p className="admin-nav-group">{item.group}</p>
                )}
                <button
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`admin-nav-item ${section === item.id ? "is-active" : ""}`}
                  aria-current={section === item.id ? "page" : undefined}
                >
                  <Icon
                    size={18}
                    aria-hidden="true"
                    className="admin-nav-icon"
                  />
                  <span className="admin-nav-label">{item.label}</span>
                  {item.id === "review-queue" && (displayPendingCount ?? 0) > 0 && (
                    <span className="admin-nav-badge" aria-label={`${displayPendingCount} mục chờ duyệt`}>
                      {displayPendingCount}
                    </span>
                  )}
                  {item.id === "payment-alerts" && openCommerceAlerts > 0 && (
                    <span className="admin-nav-badge is-alert" aria-label={`${openCommerceAlerts} cảnh báo thanh toán`}>
                      {openCommerceAlerts}
                    </span>
                  )}
                  {section === item.id && (
                    <span className="admin-nav-indicator" aria-hidden="true" />
                  )}
                </button>
              </div>
            );
          })}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-session-card">
            <span className="admin-avatar">
              {adminName.slice(0, 1).toUpperCase() || "A"}
            </span>
            <div className="admin-session-info">
              <strong>{adminName || "Quản trị viên"}</strong>
              <small>
                <span className="admin-live-dot" /> {userRole === "ADMIN" ? "Quản trị hệ thống" : "Biên tập nội dung"}
              </small>
            </div>
            <button
              type="button"
              className="admin-session-logout-btn"
              onClick={() => setShowLogoutConfirm(true)}
              title="Đăng xuất khỏi Cổng Quản Trị"
              aria-label="Đăng xuất"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Administrative Container */}
      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button
              className="admin-mobile-menu"
              type="button"
              aria-label="Mở menu điều hướng"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div className="admin-breadcrumb">
              <span className="admin-crumb-root">Quản trị</span>
              <ChevronRight size={14} className="admin-crumb-arrow" />
              <span className="admin-crumb-active">{current.title}</span>
            </div>
          </div>

          <div className="admin-topbar-right">
            <a
              href="/"
              className="admin-use-app-button"
              title="Mở trang Tin Lắm Tâm Linh dành cho người dùng"
            >
              <Globe size={15} />
              <span>Xem trang người dùng</span>
            </a>
            <button
              type="button"
              className="admin-theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={
                dark
                  ? "Chuyển sang giao diện sáng"
                  : "Chuyển sang giao diện tối"
              }
              title={
                dark
                  ? "Chuyển sang giao diện sáng"
                  : "Chuyển sang giao diện tối"
              }
            >
              {dark ? (
                <Moon size={16} aria-hidden="true" />
              ) : (
                <Sun size={16} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="admin-quick-refresh-btn"
              onClick={handleTopbarRefresh}
              title="Tải lại dữ liệu"
              disabled={loading}
            >
              <RefreshCw
                size={14}
                className={loading ? "admin-spin-icon" : ""}
              />
              <span>Làm mới</span>
            </button>
          </div>
        </header>

        <div className="admin-content">
          {/* Page Heading & Actions Banner */}
          <div className="admin-page-heading">
            <div className="admin-heading-copy">
              <div className="admin-eyebrow-tag">
                <Sparkles size={12} /> {current.tag}
              </div>
              <h1>{current.title}</h1>
              <p className="admin-muted">{current.description}</p>
            </div>

            <div className="admin-heading-actions">
              {section === "overview" && lastOverviewSyncAt && (
                <span className="admin-sync-stamp">
                  <Clock3 size={13} aria-hidden="true" />
                  Cập nhật lúc {formatUpdatedClock(lastOverviewSyncAt)}
                </span>
              )}
              {section === "xam" && userRole === "ADMIN" && (
                <button
                  type="button"
                  className="admin-xam-publish-trigger"
                  onClick={() => setConfirmPublishXam((prev) => !prev)}
                  disabled={publishingXam}
                  title="Chỉ phát hành công khai khi đủ 100/100 quẻ nguyên tác (TLTL_ORIGINAL_100_V1) đã được duyệt."
                >
                  <Sparkles size={14} aria-hidden="true" />
                  {publishingXam ? "Đang kiểm tra và phát hành…" : "Phát hành bộ 100 quẻ nguyên tác"}
                </button>
              )}
              {hasSearch && (
                <form
                  className="admin-search"
                  onSubmit={handleSearch}
                  role="search"
                >
                  <Search size={16} className="admin-search-icon" />
                  <input
                    aria-label="Tìm theo tiêu đề, danh mục hoặc từ khóa"
                    placeholder={
                      section === "xam"
                        ? "Tìm tên quẻ, bộ thẻ hoặc số thẻ (vd: 7)…"
                        : section === "rituals"
                          ? "Tìm tên nghi lễ hoặc đường dẫn slug…"
                          : section === "prayers"
                            ? "Tìm tiêu đề bài văn khấn hoặc URL nguồn…"
                            : "Tìm nội dung…"
                    }
                    value={searchDraft}
                    onChange={(event) => setSearchDraft(event.target.value)}
                  />
                  {searchDraft && (
                    <button
                      type="button"
                      className="admin-search-clear"
                      onClick={handleClearSearch}
                      aria-label="Xóa từ khóa"
                    >
                      <X size={14} />
                    </button>
                  )}
                  <button type="submit" className="admin-search-submit">
                    Tìm
                  </button>
                </form>
              )}

              {canCreate && (
                <button
                  className="admin-create-button"
                  type="button"
                  onClick={() => openContentEditor(section as Kind)}
                >
                  <Plus size={16} /> Tạo bản thảo mới
                </button>
              )}
            </div>
            {section === "xam" && userRole === "ADMIN" && confirmPublishXam && (
              <div className="admin-xam-publish-confirm" role="alertdialog" aria-label="Xác nhận phát hành bộ 100 quẻ">
                <span>
                  Phát hành công khai bộ 100 quẻ Xin Xăm nguyên tác? Máy chủ chỉ chấp nhận khi đủ 100 quẻ hợp lệ và tất cả đã được duyệt.
                </span>
                <div className="admin-xam-publish-actions">
                  <button
                    type="button"
                    className="admin-secondary-button"
                    onClick={() => setConfirmPublishXam(false)}
                    disabled={publishingXam}
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    className="admin-create-button"
                    onClick={() => void publishOriginalXam()}
                    disabled={publishingXam}
                  >
                    Xác nhận phát hành 100 quẻ
                  </button>
                </div>
              </div>
            )}
            {section === "xam" && xamPublicationMessage && <p className="admin-success-message" role="status">{xamPublicationMessage}</p>}
          </div>

          {error && (
            <div className="admin-alert" role="alert">
              <div className="admin-alert-content">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={() => setError("")}
              >
                <X size={16} />
              </button>
            </div>
          )}


          {contentDetailError && !contentDetails && (
            <div className="admin-alert" role="alert">
              <div className="admin-alert-content">
                <AlertCircle size={18} />
                <span>{contentDetailError}</span>
              </div>
              <button
                type="button"
                aria-label="Đóng thông báo lỗi chi tiết"
                onClick={() => setContentDetailError("")}
              >
                <X size={16} />
              </button>
            </div>
          )}


          {/* Section View: Overview Dashboard */}
          {section === "overview" && (
            <OverviewPanel
              overview={overview}
              revenueSummary={revenueSummary}
              revenueError={revenueError}
              signalsPendingCount={signalsPendingCount}
              pendingQueueCount={pendingQueueCount}
              loading={loading}
              onNavigate={navigate}
            />
          )}

          {section === "review-queue" && (
            <ReviewQueuePanel
              key={reviewQueueKey}
              onSelect={(target) => navigate(target, "IN_REVIEW")}
              onReviewItem={(kind, id) => {
                if (kind === "signals") {
                  navigate("signals", "IN_REVIEW");
                } else {
                  void openContentDetails(kind as Kind, id);
                }
              }}
              onTotalChange={(total) => setPendingQueueCount(total)}
            />
          )}

          {/* Section View: Content & Data List */}
          {section === "signals" && (<SignalAdminPanel canReview={userRole === "ADMIN"} />)}
          {section === "team" && userRole === "ADMIN" && (<TeamAccessPanel key={panelRefreshKey} />)}
          {section === "users" && userRole === "ADMIN" && (
            <div className="admin-panel-container"><AdminUsersPanel key={panelRefreshKey} /></div>
          )}
          {section === "memberships" && userRole === "ADMIN" && (
            <div className="admin-panel-container"><AdminMembershipsPanel key={panelRefreshKey} /></div>
          )}
          {section === "notifications" && userRole === "ADMIN" && (
            <div className="admin-panel-container"><AdminNotificationsPanel key={panelRefreshKey} /></div>
          )}

          {/* Section View: Commerce & Partnership Management Panels */}
          {section === "payments" && (
            <div className="admin-panel-container"><AdminPaymentsPanel key={panelRefreshKey} /></div>
          )}

          {section === "payment-alerts" && (
            <div className="admin-panel-container"><AdminPaymentAlertsPanel key={panelRefreshKey} /></div>
          )}

          {section === "partnerships" && (
            <div className="admin-panel-container"><AdminPartnershipsPanel key={panelRefreshKey} /></div>
          )}

          {section === "partner-gifts" && (
            <div className="admin-panel-container"><AdminPartnerGiftsPanel key={panelRefreshKey} /></div>
          )}

          {section === "membership-interests" && (
            <div className="admin-panel-container"><AdminMembershipInterestsPanel key={panelRefreshKey} /></div>
          )}

          {section === "audit-logs" && (
            <div className="admin-panel-container"><AdminAuditLogsPanel key={panelRefreshKey} /></div>
          )}

          {section !== "overview" &&
            section !== "review-queue" &&
            section !== "signals" &&
            !isCommerceSection && (
            <section
              aria-label={current.title}
              aria-busy={loading}
              className="admin-data-section"
            >
              {/* MINI ANALYTICS & VISUAL CHART DECK FOR CONTENT PAGES */}
              {isContentSection && !loading && pageData?.stats && (
                <ContentSectionAnalyticsDeck
                  total={contentStats.total}
                  verifiedCount={contentStats.verifiedCount}
                  hasSourceCount={contentStats.hasSourceCount}
                  activeCount={contentStats.activeCount}
                  regionCounts={contentStats.regionCounts}
                />
              )}

              {/* INTERACTIVE CONTROLS BAR: FILTER TABS & VIEW MODE */}
              {isContentSection && (
                <div className="admin-filter-control-bar">
                  <div className="admin-filter-tabs">
                    <button
                      type="button"
                      className={`admin-filter-tab ${activeFilter === "all" ? "is-active" : ""}`}
                      onClick={() => applyContentFilter("all")}
                    >
                      <Filter size={13} /> Tất cả ({contentStats.total})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-tab ${activeFilter === "DRAFT" ? "is-active" : ""}`}
                      onClick={() => applyContentFilter("DRAFT")}
                    >
                      Bản nháp ({contentStats.statuses.DRAFT})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-tab ${activeFilter === "IN_REVIEW" ? "is-active" : ""}`}
                      onClick={() => applyContentFilter("IN_REVIEW")}
                    >
                      Chờ duyệt ({contentStats.statuses.IN_REVIEW})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-tab ${activeFilter === "APPROVED" ? "is-active" : ""}`}
                      title="Đã duyệt · chưa công khai"
                      onClick={() => applyContentFilter("APPROVED")}
                    >
                      Đã duyệt ({contentStats.statuses.APPROVED})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-tab ${activeFilter === "PUBLISHED" ? "is-active" : ""}`}
                      onClick={() => applyContentFilter("PUBLISHED")}
                    >
                      Đang công khai ({contentStats.statuses.PUBLISHED})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-tab ${activeFilter === "HIDDEN" ? "is-active" : ""}`}
                      onClick={() => applyContentFilter("HIDDEN")}
                    >
                      Đã ẩn ({contentStats.statuses.HIDDEN})
                    </button>
                    {(contentStats.statuses.REVOKED > 0 || activeFilter === "REVOKED") && (
                      <button
                        type="button"
                        className={`admin-filter-tab ${activeFilter === "REVOKED" ? "is-active" : ""}`}
                        title="Đã thu hồi (dữ liệu cũ)"
                        onClick={() => applyContentFilter("REVOKED")}
                      >
                        Đã thu hồi ({contentStats.statuses.REVOKED})
                      </button>
                    )}
                    <button
                      type="button"
                      className={`admin-filter-tab ${activeFilter === "needs_source" ? "is-active" : ""}`}
                      onClick={() => applyContentFilter("needs_source")}
                    >
                      Chưa có URL nguồn ({contentStats.missingSource})
                    </button>
                  </div>

                  <div className="admin-view-toggle">
                    <button
                      type="button"
                      className={`admin-view-btn ${viewMode === "grid" ? "is-active" : ""}`}
                      onClick={() => setViewMode("grid")}
                      title="Chế độ xem dạng Thẻ (Grid)"
                    >
                      <LayoutGrid size={15} />
                    </button>
                    <button
                      type="button"
                      className={`admin-view-btn ${viewMode === "table" ? "is-active" : ""}`}
                      onClick={() => setViewMode("table")}
                      title="Chế độ xem dạng Bảng (Table)"
                    >
                      <List size={15} />
                    </button>
                  </div>
                </div>
              )}

              {section === "calendar" && !loading && rows.length > 0 && (
                <div className="admin-calendar-subbar" role="region" aria-label="Bộ lọc nhanh lịch sự kiện">
                  <div className="admin-calendar-subbar-group" role="group" aria-label="Lọc theo loại lịch">
                    <button
                      type="button"
                      className={`admin-calendar-chip ${calendarSystemFilter === "all" ? "is-active" : ""}`}
                      onClick={() => setCalendarSystemFilter("all")}
                    >
                      Tất cả lịch ({calendarSystemCounts.all})
                    </button>
                    <button
                      type="button"
                      className={`admin-calendar-chip is-lunar ${calendarSystemFilter === "LUNAR" ? "is-active" : ""}`}
                      onClick={() => setCalendarSystemFilter("LUNAR")}
                    >
                      <Moon size={12} aria-hidden="true" /> Âm lịch ({calendarSystemCounts.lunar})
                    </button>
                    <button
                      type="button"
                      className={`admin-calendar-chip is-solar ${calendarSystemFilter === "SOLAR" ? "is-active" : ""}`}
                      onClick={() => setCalendarSystemFilter("SOLAR")}
                    >
                      <Sun size={12} aria-hidden="true" /> Dương lịch ({calendarSystemCounts.solar})
                    </button>
                  </div>
                  <div className="admin-calendar-subbar-controls">
                    <label className="admin-calendar-region-wrap">
                      <span>Vùng miền:</span>
                      <select
                        aria-label="Lọc sự kiện lịch theo vùng miền"
                        className="admin-calendar-region-select"
                        value={calendarRegionFilter}
                        onChange={(event) => setCalendarRegionFilter(event.target.value as CalendarRegionFilter)}
                      >
                        <option value="all">Tất cả vùng</option>
                        <option value="NORTH">Miền Bắc</option>
                        <option value="CENTRAL">Miền Trung</option>
                        <option value="SOUTH">Miền Nam</option>
                        <option value="NATIONWIDE">Toàn quốc</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className={`admin-calendar-sort-btn ${calendarSortMode === "chronological" ? "is-active" : ""}`}
                      onClick={() => setCalendarSortMode((mode) => (mode === "chronological" ? "default" : "chronological"))}
                      title="Chuyển giữa thứ tự mặc định của hệ thống và thứ tự theo tháng từ Tháng 1 đến Tháng 12"
                    >
                      <ArrowUpDown size={13} aria-hidden="true" />
                      {calendarSortMode === "chronological" ? "Đang xếp T1 → T12" : "Xếp theo tháng (T1 → T12)"}
                    </button>
                  </div>
                </div>
              )}

              {section === "xam" && !loading && rows.length > 0 && (
                <div className="admin-xam-subbar" role="region" aria-label="Bộ lọc nhanh danh mục xin xăm">
                  <div className="admin-calendar-subbar-group" role="group" aria-label="Lọc theo hệ bộ thẻ">
                    <button
                      type="button"
                      className={`admin-calendar-chip ${xamCatalogFilter === "all" ? "is-active" : ""}`}
                      onClick={() => setXamCatalogFilter("all")}
                    >
                      Tất cả bộ thẻ ({xamCatalogCounts.all})
                    </button>
                    <button
                      type="button"
                      className={`admin-calendar-chip ${xamCatalogFilter === "original" ? "is-active" : ""}`}
                      onClick={() => setXamCatalogFilter("original")}
                    >
                      Nguyên tác TLTL ({xamCatalogCounts.original})
                    </button>
                    <button
                      type="button"
                      className={`admin-calendar-chip ${xamCatalogFilter === "traditional" ? "is-active" : ""}`}
                      onClick={() => setXamCatalogFilter("traditional")}
                    >
                      Kho truyền thống ({xamCatalogCounts.traditional})
                    </button>
                  </div>
                  <div className="admin-calendar-subbar-controls">
                    <label className="admin-calendar-region-wrap">
                      <span>Mức điềm:</span>
                      <select
                        aria-label="Lọc thẻ xăm theo mức điềm"
                        className="admin-calendar-region-select"
                        value={xamFortuneFilter}
                        onChange={(event) => setXamFortuneFilter(event.target.value as XamFortuneTier)}
                      >
                        <option value="all">Tất cả điềm</option>
                        <option value="positive">Cát / Thuận</option>
                        <option value="balanced">Bình / Trung</option>
                        <option value="caution">Hung / Hạ / Cẩn trọng</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className={`admin-calendar-sort-btn ${xamSortMode === "stick" ? "is-active" : ""}`}
                      onClick={() => setXamSortMode((mode) => (mode === "stick" ? "default" : "stick"))}
                      title="Chuyển giữa thứ tự mặc định của hệ thống và thứ tự theo số thẻ (#1 → #100)"
                    >
                      <ArrowUpDown size={13} aria-hidden="true" />
                      {xamSortMode === "stick" ? "Đang xếp #1 → #100" : "Xếp theo số thẻ (#1 → #100)"}
                    </button>
                  </div>
                </div>
              )}

              {section === "rituals" && !loading && rows.length > 0 && (
                <div className="admin-ritual-subbar" role="region" aria-label="Bộ lọc nhanh nghi lễ truyền thống">
                  <div className="admin-calendar-subbar-group" role="group" aria-label="Lọc nghi lễ theo xuất xứ">
                    <button
                      type="button"
                      className={`admin-calendar-chip ${ritualOriginFilter === "all" ? "is-active" : ""}`}
                      onClick={() => setRitualOriginFilter("all")}
                    >
                      Tất cả nguồn ({ritualOriginCounts.all})
                    </button>
                    <button
                      type="button"
                      className={`admin-calendar-chip ${ritualOriginFilter === "group" ? "is-active" : ""}`}
                      onClick={() => setRitualOriginFilter("group")}
                    >
                      Nhóm biên soạn ({ritualOriginCounts.group})
                    </button>
                    <button
                      type="button"
                      className={`admin-calendar-chip ${ritualOriginFilter === "external" ? "is-active" : ""}`}
                      onClick={() => setRitualOriginFilter("external")}
                    >
                      Theo nguồn ngoài ({ritualOriginCounts.external})
                    </button>
                  </div>
                  <div className="admin-calendar-subbar-controls">
                    <label className="admin-calendar-region-wrap">
                      <span>Checklist:</span>
                      <select
                        aria-label="Lọc nghi lễ theo điều kiện checklist"
                        className="admin-calendar-region-select"
                        value={ritualChecklistFilter}
                        onChange={(event) => setRitualChecklistFilter(event.target.value as RitualChecklistFilter)}
                      >
                        <option value="all">Tất cả checklist</option>
                        <option value="ready">Đủ checklist</option>
                        <option value="missing">Thiếu checklist</option>
                      </select>
                    </label>
                    <label className="admin-calendar-region-wrap">
                      <span>Vùng miền:</span>
                      <select
                        aria-label="Lọc nghi lễ theo vùng miền"
                        className="admin-calendar-region-select"
                        value={ritualRegionFilter}
                        onChange={(event) => setRitualRegionFilter(event.target.value as RitualRegionFilter)}
                      >
                        <option value="all">Tất cả vùng</option>
                        <option value="NORTH">Miền Bắc</option>
                        <option value="CENTRAL">Miền Trung</option>
                        <option value="SOUTH">Miền Nam</option>
                        <option value="NATIONWIDE">Toàn quốc</option>
                      </select>
                    </label>
                  </div>
                </div>
              )}

              {section === "prayers" && !loading && rows.length > 0 && (
                <div className="admin-prayer-subbar" role="region" aria-label="Bộ lọc nhanh văn khấn cổ truyền">
                  <div className="admin-calendar-subbar-group" role="group" aria-label="Lọc văn khấn theo văn tự">
                    <button
                      type="button"
                      className={`admin-calendar-chip ${prayerLanguageFilter === "all" ? "is-active" : ""}`}
                      onClick={() => setPrayerLanguageFilter("all")}
                    >
                      Tất cả văn tự ({prayerLanguageCounts.all})
                    </button>
                    <button
                      type="button"
                      className={`admin-calendar-chip ${prayerLanguageFilter === "quoc-ngu" ? "is-active" : ""}`}
                      onClick={() => setPrayerLanguageFilter("quoc-ngu")}
                    >
                      Quốc ngữ ({prayerLanguageCounts.quocNgu})
                    </button>
                    <button
                      type="button"
                      className={`admin-calendar-chip ${prayerLanguageFilter === "han-nom" ? "is-active" : ""}`}
                      onClick={() => setPrayerLanguageFilter("han-nom")}
                    >
                      Hán Nôm ({prayerLanguageCounts.hanNom})
                    </button>
                  </div>
                  <div className="admin-calendar-subbar-controls">
                    <label className="admin-calendar-region-wrap">
                      <span>Nghi lễ:</span>
                      <select
                        aria-label="Lọc văn khấn theo liên kết nghi lễ"
                        className="admin-calendar-region-select"
                        value={prayerLinkFilter}
                        onChange={(event) => setPrayerLinkFilter(event.target.value as PrayerLinkFilter)}
                      >
                        <option value="all">Tất cả liên kết</option>
                        <option value="linked">Đã gắn nghi lễ</option>
                        <option value="unlinked">Chưa gắn nghi lễ</option>
                      </select>
                    </label>
                    <label className="admin-calendar-region-wrap">
                      <span>Vùng miền:</span>
                      <select
                        aria-label="Lọc văn khấn theo vùng miền"
                        className="admin-calendar-region-select"
                        value={prayerRegionFilter}
                        onChange={(event) => setPrayerRegionFilter(event.target.value as PrayerRegionFilter)}
                      >
                        <option value="all">Tất cả vùng</option>
                        <option value="NORTH">Miền Bắc</option>
                        <option value="CENTRAL">Miền Trung</option>
                        <option value="SOUTH">Miền Nam</option>
                        <option value="NATIONWIDE">Toàn quốc</option>
                      </select>
                    </label>
                  </div>
                </div>
              )}

              {isContentSection && !loading && pageData && (
                <div className="admin-result-context-bar">
                  <div className="admin-result-context-meta">
                    <span>
                      {(hasCalendarSubFilters && (calendarSystemFilter !== "all" || calendarRegionFilter !== "all")) ||
                      (hasXamSubFilters && (xamCatalogFilter !== "all" || xamFortuneFilter !== "all")) ||
                      hasRitualSubFilters ||
                      hasPrayerSubFilters
                        ? `Đang lọc ${filteredRows.length.toLocaleString("vi-VN")} / ${rows.length.toLocaleString("vi-VN")} mục trên trang ${page} (tổng ${pageData.pagination.total.toLocaleString("vi-VN")} mục)`
                        : formatContentResultRange(
                            page,
                            pageData.pagination.pageSize,
                            pageData.pagination.total,
                            filteredRows.length,
                          )}
                    </span>
                    {activeFilter !== "all" && (
                      <span className="admin-context-pill">
                        Lọc: {getContentFilterLabel(activeFilter)}
                      </span>
                    )}
                    {section === "calendar" && calendarSystemFilter !== "all" && (
                      <span className="admin-context-pill">
                        Loại lịch: {getCalendarSystemFilterLabel(calendarSystemFilter)}
                      </span>
                    )}
                    {section === "calendar" && calendarRegionFilter !== "all" && (
                      <span className="admin-context-pill">
                        Vùng: {getCalendarRegionFilterLabel(calendarRegionFilter)}
                      </span>
                    )}
                    {section === "calendar" && calendarSortMode === "chronological" && (
                      <span className="admin-context-pill">
                        Sắp xếp: Tháng 1 → 12
                      </span>
                    )}
                    {section === "xam" && xamCatalogFilter !== "all" && (
                      <span className="admin-context-pill">
                        Hệ thẻ: {getXamCatalogFilterLabel(xamCatalogFilter)}
                      </span>
                    )}
                    {section === "xam" && xamFortuneFilter !== "all" && (
                      <span className="admin-context-pill">
                        Điềm: {getXamFortuneTierLabel(xamFortuneFilter)}
                      </span>
                    )}
                    {section === "xam" && xamSortMode === "stick" && (
                      <span className="admin-context-pill">
                        Sắp xếp: Số thẻ #1 → #100
                      </span>
                    )}
                    {section === "rituals" && ritualOriginFilter !== "all" && (
                      <span className="admin-context-pill">
                        Xuất xứ: {getRitualOriginFilterLabel(ritualOriginFilter)}
                      </span>
                    )}
                    {section === "rituals" && ritualChecklistFilter !== "all" && (
                      <span className="admin-context-pill">
                        Checklist: {getRitualChecklistFilterLabel(ritualChecklistFilter)}
                      </span>
                    )}
                    {section === "rituals" && ritualRegionFilter !== "all" && (
                      <span className="admin-context-pill">
                        Vùng: {getCalendarRegionFilterLabel(ritualRegionFilter)}
                      </span>
                    )}
                    {section === "prayers" && prayerLanguageFilter !== "all" && (
                      <span className="admin-context-pill">
                        Văn tự: {getPrayerLanguageFilterLabel(prayerLanguageFilter)}
                      </span>
                    )}
                    {section === "prayers" && prayerLinkFilter !== "all" && (
                      <span className="admin-context-pill">
                        Nghi lễ: {getPrayerLinkFilterLabel(prayerLinkFilter)}
                      </span>
                    )}
                    {section === "prayers" && prayerRegionFilter !== "all" && (
                      <span className="admin-context-pill">
                        Vùng: {getCalendarRegionFilterLabel(prayerRegionFilter)}
                      </span>
                    )}
                    {search && (
                      <span className="admin-context-pill">
                        Từ khóa: &ldquo;{search}&rdquo;
                      </span>
                    )}
                  </div>
                  {(activeFilter !== "all" || Boolean(search) || hasCalendarSubFilters || hasXamSubFilters || hasRitualSubFilters || hasPrayerSubFilters) && (
                    <button
                      type="button"
                      className="admin-inline-link-btn"
                      onClick={() => {
                        setSearchDraft("");
                        setSearch("");
                        resetCalendarSubFilters();
                        resetXamSubFilters();
                        resetRitualSubFilters();
                        resetPrayerSubFilters();
                        const nextUrl = new URL(window.location.href);
                        nextUrl.searchParams.delete("status");
                        window.history.replaceState(
                          window.history.state,
                          "",
                          `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
                        );
                        setActiveFilter("all");
                        setPage(1);
                        void fetchSection(section, 1, "", "all");
                      }}
                    >
                      Đặt lại bộ lọc
                    </button>
                  )}
                </div>
              )}

              {loading && (
                <div className="admin-loading-card" role="status">
                  <RefreshCw size={24} className="admin-spin-icon" />
                  <p>Đang đồng bộ dữ liệu từ máy chủ…</p>
                </div>
              )}

              {!loading && filteredRows.length === 0 && !error && (
                <div className="admin-empty">
                  <div className="admin-empty-icon-wrap">
                    <CircleHelp size={28} />
                  </div>
                  <strong>Không tìm thấy bản ghi nào</strong>
                  <span>
                    {search
                      ? `Không có kết quả khớp với "${search}". Hãy thử từ khóa khác.`
                      : activeFilter !== "all" || hasCalendarSubFilters || hasXamSubFilters || hasRitualSubFilters || hasPrayerSubFilters
                        ? "Không có bản ghi nào khớp với bộ lọc đang chọn."
                        : "Danh mục này hiện chưa có dữ liệu khả dụng."}
                  </span>
                  {(search || activeFilter !== "all" || hasCalendarSubFilters || hasXamSubFilters || hasRitualSubFilters || hasPrayerSubFilters) && (
                    <button
                      type="button"
                      className="admin-secondary-button admin-empty-reset"
                      onClick={() => {
                        setSearchDraft("");
                        setSearch("");
                        resetCalendarSubFilters();
                        resetXamSubFilters();
                        resetRitualSubFilters();
                        resetPrayerSubFilters();
                        applyContentFilter("all");
                      }}
                    >
                      Xóa bộ lọc & Đặt lại
                    </button>
                  )}
                </div>
              )}

              {!loading && filteredRows.length > 0 && (
                <RecordList
                  section={section}
                  rows={filteredRows}
                  viewMode={viewMode}
                  canReview={userRole === "ADMIN"}
                  onReview={beginReview}
                  onEdit={(id) => { void openContentDetails(section as Kind, id); }}
                />
              )}

              {/* Enhanced Pagination */}
              {pageData && pageData.pagination.pageCount > 1 && (
                <div className="admin-pagination">
                  <span className="admin-pagination-info">
                    Tổng cộng{" "}
                    <strong>
                      {pageData.pagination.total.toLocaleString("vi-VN")}
                    </strong>{" "}
                    bản ghi · Trang <strong>{page}</strong> /{" "}
                    {pageData.pagination.pageCount}
                  </span>
                  <div className="admin-pagination-buttons">
                    <button
                      type="button"
                      aria-label="Trang trước"
                      disabled={page <= 1 || loading}
                      onClick={() => changePage(page - 1)}
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <span className="admin-page-number-pill">{page}</span>
                    <button
                      type="button"
                      aria-label="Trang sau"
                      disabled={
                        page >= pageData.pagination.pageCount || loading
                      }
                      onClick={() => changePage(page + 1)}
                    >
                      <ChevronRight size={18} />
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Content Editor Dialog */}
          {editing && userRole !== "ADMIN" && (
            <ContentEditor
              key={`${editing.kind}:${editing.id || "new"}`}
              {...editing}
              onClose={closeContentEditor}
              onSaved={({ id: savedId, submittedForReview }) => {
                if (submittedForReview) {
                  closeContentEditor();
                } else if (savedId) {
                  setEditing((current) => current ? { ...current, id: savedId } : current);
                  const url = new URL(window.location.href);
                  url.searchParams.set("editId", savedId);
                  window.history.replaceState(window.history.state, "", url.toString());
                }
                setPage(1);
                setReviewQueueKey((k) => k + 1);
                void fetchSection(section, 1, search, activeFilter);
              }}
            />
          )}

          {contentDetails && (
            <ContentDetailModal
              kind={contentDetails.kind}
              id={contentDetails.id}
              record={contentDetails.record}
              onClose={closeContentDetails}
              onApprove={(kind, record) => { closeContentDetails(); beginReview(record, "verified", kind); }}
              onRequestChanges={async (note) => {
                await apiRequest(
                    `/admin/${contentDetails.kind}/${encodeURIComponent(contentDetails.id)}/request-changes`,
                    { method: "POST", body: JSON.stringify({ expectedUpdatedAt: contentDetails.record.updated_at, reviewNote: note }) },
                  );
                const itemTitle = getRecordTitle(contentDetails.record, contentDetails.kind);
                closeContentDetails();
                setReviewQueueKey((key) => key + 1);
                await fetchSection(section, page, search, activeFilter);
                toast.success(`Đã gửi yêu cầu chỉnh sửa cho nội dung "${itemTitle}".`, "Yêu cầu chỉnh sửa");
              }}
            />
          )}

          {/* Review / Verification Modal Drawer */}
          {reviewRecord && reviewField && (
            <div className="admin-review-overlay">
              <form
                className="admin-review-panel"
                data-approval={reviewSection === "prayers" && reviewField === "verified" && reviewValue ? "qa-prayer-approval" : undefined}
                aria-labelledby="review-form-heading"
                onSubmit={(event) => void saveReview(event)}
              >
                <div className="admin-review-header">
                  <div>
                    <h3 id="review-form-heading">
                      {reviewField === "verified"
                        ? (reviewValue ? "Duyệt nội dung" : "Thu hồi duyệt để chỉnh sửa")
                        : (reviewValue ? "Công khai nội dung" : "Ẩn nội dung")}
                    </h3>
                    {reviewSection === "prayers" && reviewField === "verified" && reviewValue && (
                      <strong className="review-prayer-name">{String(reviewRecord.title || "Văn khấn")}</strong>
                    )}
                    <p className="admin-muted">
                      {reviewField === "verified" && reviewValue
                        ? "Rà soát nguồn và quyền sử dụng, sau đó duyệt nội dung. Việc công khai được thực hiện riêng ở bước tiếp theo."
                        : reviewField === "verified"
                          ? "Nội dung sẽ ngừng hiển thị và trở về Bản nháp để biên tập viên chỉnh sửa. Lịch sử duyệt cũ vẫn được giữ lại. Ghi rõ lý do bên dưới."
                          : reviewValue
                            ? "Nội dung đã duyệt sẽ được công khai. Hãy kiểm tra phiên bản và hiển thị trước khi xác nhận."
                            : "Nội dung sẽ tạm ngừng hiển thị. Kết quả duyệt được giữ lại để có thể hiện lại."}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="admin-review-close"
                    onClick={closeReview}
                    aria-label="Đóng bảng"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="review-form-scroll">
                {error && <div className="admin-alert" role="alert">{error}</div>}

                {reviewSection === "culture" && (
                  <div className="admin-review-form-fields" aria-label="Hồ sơ nguồn và quyền nội dung">
                    <strong style={{ fontSize: "14px", color: "var(--admin-heading)", display: "flex", alignItems: "center", gap: 6 }}>
                      <BookOpenText size={16} style={{ color: "var(--admin-gold)" }} />
                      Hồ sơ nguồn đối chiếu
                    </strong>
                    {(() => {
                      const provenance = getArticleProvenance(reviewRecord);
                      const contentTypes: Record<string, string> = {
                        GROUP_AUTHORED: "Do nhóm biên soạn",
                        FACT: "Thông tin / sự kiện",
                        LEGEND: "Truyền thuyết / tín ngưỡng",
                        QUOTATION: "Có câu trích dẫn",
                      };
                      const items = [
                        { label: "Loại nội dung", value: contentTypes[String(provenance.contentType)] || (provenance.contentType ? String(provenance.contentType) : "") },
                        { label: "Nguồn / tài liệu", value: provenance.sourceTitle ? String(provenance.sourceTitle) : "" },
                        { label: "Tác giả / tổ chức", value: provenance.sourceAuthor ? String(provenance.sourceAuthor) : "" },
                        { label: "URL nguồn", value: reviewRecord.source ? String(reviewRecord.source) : "", isUrl: true },
                        { label: "Thông tin xuất bản", value: provenance.bibliography ? String(provenance.bibliography) : "" },
                        { label: "Trang / Mục trích dẫn", value: provenance.sourceLocator ? String(provenance.sourceLocator) : "" },
                        { label: "Địa phương / cộng đồng", value: provenance.localCommunity ? String(provenance.localCommunity) : "" },
                        { label: "Căn cứ quyền nội dung", value: provenance.contentRightsBasis ? String(provenance.contentRightsBasis) : "" },
                        { label: "Chú thích ảnh", value: provenance.imageCaption ? String(provenance.imageCaption) : "" },
                        { label: "Nguồn ảnh", value: provenance.imageSource ? String(provenance.imageSource) : "" },
                        { label: "Căn cứ quyền ảnh", value: provenance.imageRightsBasis ? String(provenance.imageRightsBasis) : "" },
                      ].filter((item) => item.value && item.value.trim().length > 0 && item.value.trim() !== "—");

                      if (items.length === 0) {
                        return (
                          <div className="admin-detail-prov-warning" style={{ margin: "4px 0" }}>
                            <span>Chưa có thông tin đối chiếu nguồn trong hồ sơ nội dung.</span>
                          </div>
                        );
                      }

                      return (
                        <dl className="admin-record-details">
                          {items.map((it, idx) => (
                            <div key={idx}>
                              <dt>{it.label}</dt>
                              <dd>
                                {it.isUrl && it.value.startsWith("https://") ? (
                                  <a href={it.value} target="_blank" rel="noreferrer" className="table-source-link">
                                    <ExternalLink size={12} /> {it.value}
                                  </a>
                                ) : (
                                  it.value
                                )}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      );
                    })()}
                  </div>
                )}

                {reviewSection === "rituals" && (
                  <div className="admin-review-form-fields" aria-label="Phạm vi và nguồn hướng dẫn nghi lễ">
                    <strong style={{ fontSize: "14px", color: "var(--admin-heading)", display: "flex", alignItems: "center", gap: 6 }}>
                      <BookOpenText size={16} style={{ color: "var(--admin-gold)" }} />
                      Phạm vi và nguồn hướng dẫn nghi lễ
                    </strong>
                    {(() => {
                      const provenance = getRitualProvenance(reviewRecord);
                      const items = [
                        { label: "Loại nội dung", value: provenance.contentType ? String(provenance.contentType) : "" },
                        { label: "Người / nhóm biên soạn", value: provenance.authorOrOrganization ? String(provenance.authorOrOrganization) : "" },
                        { label: "Phạm vi áp dụng", value: provenance.scope ? String(provenance.scope) : "" },
                        { label: "Cộng đồng / địa phương", value: provenance.localCommunity ? String(provenance.localCommunity) : "" },
                        { label: "Căn cứ quyền nội dung", value: provenance.contentRightsBasis ? String(provenance.contentRightsBasis) : "" },
                        { label: "Chú thích ảnh", value: provenance.imageCaption ? String(provenance.imageCaption) : "" },
                        { label: "Tác giả / ghi công ảnh", value: provenance.imageCredit ? String(provenance.imageCredit) : "" },
                        { label: "Trang nguồn ảnh", value: provenance.imageSource ? String(provenance.imageSource) : "", isUrl: true },
                        { label: "Căn cứ quyền ảnh", value: provenance.imageRightsBasis ? String(provenance.imageRightsBasis) : "" },
                        { label: "URL nguồn", value: reviewRecord.source ? String(reviewRecord.source) : "", isUrl: true },
                        { label: "Trang / Mục trích dẫn", value: provenance.sourceLocator ? String(provenance.sourceLocator) : "" },
                      ].filter((item) => item.value && item.value.trim().length > 0 && item.value.trim() !== "—");

                      if (items.length === 0) {
                        return (
                          <div className="admin-detail-prov-warning" style={{ margin: "4px 0" }}>
                            <span>Chưa có thông tin đối chiếu nguồn trong hồ sơ nghi lễ.</span>
                          </div>
                        );
                      }

                      return (
                        <>
                        {Boolean(reviewRecord.image_url) && (
                          <figure style={{ margin: "8px 0 12px", maxWidth: 520 }}>
                            <img src={String(reviewRecord.image_url)} alt={String(provenance.imageCaption || reviewRecord.title || "Ảnh tổng quan nghi lễ")} style={{ display: "block", width: "100%", maxHeight: 280, objectFit: "contain", borderRadius: 10, background: "var(--admin-surface-muted)" }} />
                            {Boolean(provenance.imageCaption) && <figcaption className="admin-muted">{String(provenance.imageCaption)}</figcaption>}
                          </figure>
                        )}
                        <dl className="admin-record-details">
                          {items.map((it, idx) => (
                            <div key={idx}>
                              <dt>{it.label}</dt>
                              <dd>
                                {it.isUrl && it.value.startsWith("https://") ? (
                                  <a href={it.value} target="_blank" rel="noreferrer" className="table-source-link">
                                    <ExternalLink size={12} /> {it.value}
                                  </a>
                                ) : (
                                  it.value
                                )}
                              </dd>
                            </div>
                          ))}
                        </dl>
                        </>
                      );
                    })()}
                    {isGroupAuthoredRitual(reviewRecord) && <p className="admin-muted">Hướng dẫn nguyên bản không cần URL ngoài; kiểm tra người biên soạn, phạm vi áp dụng, checklist và căn cứ quyền thực tế.</p>}
                  </div>
                )}

                {reviewSection === "calendar" && (
                  <div className="admin-review-form-fields" aria-label="Hồ sơ đối chiếu sự kiện lịch">
                    <strong style={{ fontSize: "14px", color: "var(--admin-heading)", display: "flex", alignItems: "center", gap: 6 }}>
                      <CalendarDays size={16} style={{ color: "var(--admin-gold)" }} />
                      Hồ sơ đối chiếu sự kiện lịch
                    </strong>
                    {(() => {
                      const badge = formatCalendarDateBadge(
                        reviewRecord.calendar,
                        reviewRecord.day,
                        reviewRecord.month,
                      );
                      const sourceStr =
                        typeof reviewRecord.source === "string"
                          ? reviewRecord.source.trim()
                          : "";
                      const hasHttpsSource = sourceStr.startsWith("https://");
                      const description =
                        typeof reviewRecord.description === "string"
                          ? reviewRecord.description.trim()
                          : "";
                      return (
                        <dl className="admin-record-details">
                          <div>
                            <dt>Tên sự kiện</dt>
                            <dd>{String(reviewRecord.title || "Sự kiện lịch")}</dd>
                          </div>
                          <div>
                            <dt>Thời điểm</dt>
                            <dd>{badge.compactLabel}</dd>
                          </div>
                          <div>
                            <dt>Phân loại</dt>
                            <dd>{String(reviewRecord.category || "Chưa phân loại")}</dd>
                          </div>
                          <div>
                            <dt>Vùng miền</dt>
                            <dd>{getCalendarRegionFilterLabel(normalizeCalendarRegion(reviewRecord.region))}</dd>
                          </div>
                          {description && (
                            <div>
                              <dt>Mô tả ngắn</dt>
                              <dd>{description}</dd>
                            </div>
                          )}
                          <div>
                            <dt>URL nguồn</dt>
                            <dd>
                              {hasHttpsSource ? (
                                <a
                                  href={sourceStr}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="table-source-link"
                                >
                                  <ExternalLink size={12} /> {sourceStr}
                                </a>
                              ) : (
                                <span className="card-source-missing">
                                  <AlertCircle size={12} /> Chưa có URL nguồn HTTPS (bắt buộc trước khi duyệt)
                                </span>
                              )}
                            </dd>
                          </div>
                        </dl>
                      );
                    })()}
                  </div>
                )}

                {reviewSection === "xam" && (
                  <div className="admin-review-form-fields" aria-label="Hồ sơ đối chiếu thẻ xăm">
                    <strong style={{ fontSize: "14px", color: "var(--admin-heading)", display: "flex", alignItems: "center", gap: 6 }}>
                      <Sparkles size={16} style={{ color: "var(--admin-gold)" }} />
                      Hồ sơ đối chiếu thẻ xăm
                    </strong>
                    {(() => {
                      const original = isOriginalXamRow(reviewRecord);
                      const collectionLabel = formatXamCollectionLabel(reviewRecord.xam_type, reviewRecord);
                      const sourceStr =
                        typeof reviewRecord.source === "string"
                          ? reviewRecord.source.trim()
                          : "";
                      const hasHttpsSource = sourceStr.startsWith("https://");
                      return (
                        <dl className="admin-record-details">
                          <div>
                            <dt>Số thẻ</dt>
                            <dd>{formatXamStickLabel(reviewRecord.stick_number)}</dd>
                          </div>
                          <div>
                            <dt>Tên quẻ</dt>
                            <dd>{String(reviewRecord.name || "Thẻ xăm")}</dd>
                          </div>
                          <div>
                            <dt>Bộ thẻ</dt>
                            <dd>{collectionLabel}</dd>
                          </div>
                          <div>
                            <dt>Mức điềm</dt>
                            <dd>{String(reviewRecord.fortune_level || "Chưa phân mức")}</dd>
                          </div>
                          <div>
                            <dt>Vùng miền</dt>
                            <dd>{getCalendarRegionFilterLabel(normalizeCalendarRegion(reviewRecord.region))}</dd>
                          </div>
                          <div>
                            <dt>Nguồn gốc</dt>
                            <dd>
                              {hasHttpsSource ? (
                                <a
                                  href={sourceStr}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="table-source-link"
                                >
                                  <ExternalLink size={12} /> {sourceStr}
                                </a>
                              ) : original ? (
                                <span className="admin-source-pill is-group">
                                  <ShieldCheck size={11} /> Nguyên tác nội bộ (không yêu cầu URL ngoài)
                                </span>
                              ) : (
                                <span className="card-source-missing">
                                  <AlertCircle size={12} /> Chưa có URL nguồn HTTPS (bắt buộc trước khi duyệt)
                                </span>
                              )}
                            </dd>
                          </div>
                        </dl>
                      );
                    })()}
                  </div>
                )}

                {reviewSection === "prayers" && (
                  <div className="admin-review-form-fields" aria-label="Hồ sơ đối chiếu văn khấn">
                    <strong style={{ fontSize: "14px", color: "var(--admin-heading)", display: "flex", alignItems: "center", gap: 6 }}>
                      <ScrollText size={16} style={{ color: "var(--admin-gold)" }} />
                      Hồ sơ đối chiếu văn khấn
                    </strong>
                    {(() => {
                      const lang = classifyPrayerLanguage(reviewRecord.language_style);
                      const linked = hasLinkedRitual(reviewRecord);
                      const locator = extractPrayerLocator(reviewRecord);
                      const sourceStr =
                        typeof reviewRecord.source === "string"
                          ? reviewRecord.source.trim()
                          : "";
                      const hasHttpsSource = sourceStr.startsWith("https://");
                      return (
                        <dl className="admin-record-details">
                          <div>
                            <dt>Tiêu đề</dt>
                            <dd>{String(reviewRecord.title || "Văn khấn")}</dd>
                          </div>
                          <div>
                            <dt>Văn tự</dt>
                            <dd>{lang.label}</dd>
                          </div>
                          <div>
                            <dt>Liên kết nghi lễ</dt>
                            <dd>
                              {linked ? (
                                "Đã gắn nghi lễ"
                              ) : (
                                <span className="card-source-missing">
                                  <AlertCircle size={12} /> Chưa gắn nghi lễ (bắt buộc gắn nghi lễ đã công khai trước khi duyệt)
                                </span>
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt>Vùng miền</dt>
                            <dd>{getCalendarRegionFilterLabel(normalizeCalendarRegion(reviewRecord.region))}</dd>
                          </div>
                          <div>
                            <dt>Mục trích dẫn sẵn có</dt>
                            <dd>{locator || "Chưa khai báo"}</dd>
                          </div>
                          <div>
                            <dt>URL nguồn</dt>
                            <dd>
                              {hasHttpsSource ? (
                                <a
                                  href={sourceStr}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="table-source-link"
                                >
                                  <ExternalLink size={12} /> {sourceStr}
                                </a>
                              ) : (
                                <span className="card-source-missing">
                                  <AlertCircle size={12} /> Chưa có URL nguồn HTTPS (bắt buộc trước khi duyệt)
                                </span>
                              )}
                            </dd>
                          </div>
                        </dl>
                      );
                    })()}
                  </div>
                )}

                {(reviewSection === "culture" || reviewSection === "xam" ||
                  reviewSection === "rituals" ||
                  reviewSection === "prayers") &&
                  reviewField === "verified" &&
                  reviewValue && (
                    <div className="admin-review-form-fields">
                      {reviewSection === "culture" && (
                        <div className="admin-form-row">
                          <label htmlFor="admin-usage-rights">
                            Căn cứ quyền nội dung <span aria-hidden="true">*</span>
                          </label>
                          <select
                            id="admin-usage-rights"
                            value={usageRights}
                            onChange={(event) => setUsageRights(event.target.value as typeof usageRights)}
                          >
                            <option value="unknown">Chưa xác minh quyền sử dụng</option>
                            {isGroupAuthoredCulture(reviewRecord) && (
                              <option value="group-authored">Nội dung nguyên bản do nhóm biên soạn</option>
                            )}
                            <option value="confirmed">Đã có văn bản ủy quyền / giấy phép</option>
                            <option value="public-domain">Nội dung thuộc phạm vi công cộng (Public Domain)</option>
                            <option value="permission-required">Cần bổ sung văn bản cho phép</option>
                          </select>
                        </div>
                      )}
                      {(reviewSection === "culture" || reviewSection === "rituals") && Boolean(reviewRecord.image_url) && (
                        <label className="admin-review-rights-box">
                          <input
                            type="checkbox"
                            style={{ width: "18px", height: "18px", marginTop: "2px", accentColor: "var(--admin-gold)" }}
                            checked={imageRightsConfirmed}
                            onChange={(event) => setImageRightsConfirmed(event.target.checked)}
                          />
                          <div className="admin-review-rights-copy">
                            <strong>Xác nhận hồ sơ quyền ảnh riêng</strong>
                            <span>Tôi đã kiểm tra chú thích, ghi công, URL trang nguồn và căn cứ quyền ảnh; xác nhận này tách biệt với quyền nội dung.</span>
                          </div>
                        </label>
                      )}
                      {(reviewSection === "prayers" || (reviewSection === "rituals" && !isGroupAuthoredRitual(reviewRecord))) && (
                        <>
                          <div className="admin-form-row">
                            <label htmlFor="admin-source-url">
                              URL nguồn tham chiếu HTTPS <span aria-hidden="true">*</span>
                            </label>
                            <input
                              id="admin-source-url"
                              type="url"
                              required
                              value={sourceUrl}
                              onChange={(event) => setSourceUrl(event.target.value)}
                              placeholder="https://dlib.vn/..."
                            />
                          </div>
                          <div className="admin-form-row">
                            <label htmlFor="admin-source-locator">
                              Trang / Mục trích dẫn <span aria-hidden="true">*</span>
                            </label>
                            <input
                              id="admin-source-locator"
                              required
                              minLength={2}
                              maxLength={500}
                              value={sourceLocator}
                              onChange={(event) => setSourceLocator(event.target.value)}
                              placeholder="Trang, mục, quyển, số hiệu văn bản…"
                            />
                          </div>
                          <div className="admin-form-row">
                            <label htmlFor="admin-usage-rights">
                              Căn cứ quyền sử dụng <span aria-hidden="true">*</span>
                            </label>
                            <select
                              id="admin-usage-rights"
                              value={usageRights}
                              onChange={(event) => setUsageRights(event.target.value as typeof usageRights)}
                            >
                              <option value="unknown">Chưa xác minh</option>
                              <option value="confirmed">Đã có văn bản ủy quyền</option>
                              <option value="public-domain">Thuộc phạm vi công cộng (Public Domain)</option>
                              <option value="permission-required">Cần bổ sung văn bản cho phép</option>
                            </select>
                          </div>
                        </>
                      )}
                      <label className="admin-review-rights-box">
                        <input
                          type="checkbox"
                          style={{ width: "18px", height: "18px", marginTop: "2px", accentColor: "var(--admin-gold)" }}
                          checked={rightsConfirmed}
                          onChange={(event) => setRightsConfirmed(event.target.checked)}
                        />
                        <div className="admin-review-rights-copy">
                          <strong>{reviewSection === "culture" ? "Xác nhận căn cứ quyền nội dung" : "Xác nhận đối chiếu tư liệu"}</strong>
                          <span>{reviewSection === "culture" ? "Tôi xác nhận căn cứ quyền đã chọn phù hợp với loại nội dung và hồ sơ biên soạn." : "Tôi xác nhận đã đối chiếu tư liệu nguồn tham khảo và kiểm tra bản quyền hợp lệ."}</span>
                        </div>
                      </label>
                    </div>
                  )}

                <div className="admin-form-row">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <label htmlFor="admin-review-note">
                      Ghi chú thẩm định <span aria-hidden="true">*</span>
                    </label>
                    <span className={`admin-note-counter ${reviewNote.trim().length >= 8 ? "is-valid" : ""}`}>
                      {reviewNote.trim().length < 8 ? `Tối thiểu 8 ký tự (còn ${8 - reviewNote.trim().length})` : "✓ Đạt yêu cầu"}
                    </span>
                  </div>
                  <textarea
                    id="admin-review-note"
                    required
                    minLength={8}
                    maxLength={500}
                    rows={3}
                    value={reviewNote}
                    onChange={(event) => setReviewNote(event.target.value)}
                    placeholder="Nêu rõ nguồn tài liệu, ấn bản đối chiếu và căn cứ duyệt (ví dụ: Đã đối chiếu hồ sơ di sản UNESCO, nội dung đạt chuẩn)…"
                  />
                </div>

                {reviewSubmitBlockMessage(
                  reviewSection,
                  reviewRecord,
                  reviewField,
                  reviewValue,
                  reviewNote,
                  rightsConfirmed,
                  usageRights,
                  sourceUrl,
                  sourceLocator,
                  imageRightsConfirmed,
                ) && (
                  <p className="admin-review-validation" role="status">
                    {reviewSubmitBlockMessage(
                      reviewSection,
                      reviewRecord,
                      reviewField,
                      reviewValue,
                      reviewNote,
                      rightsConfirmed,
                      usageRights,
                      sourceUrl,
                      sourceLocator,
                      imageRightsConfirmed,
                    )}
                  </p>
                )}

                </div>
                <div className="admin-review-actions">
                  <button
                    className="admin-secondary-button"
                    type="button"
                    onClick={closeReview}
                  >
                    Hủy bỏ
                  </button>
                  <button
                    className="admin-primary-button"
                    type="submit"
                    disabled={
                      savingReview ||
                      reviewNote.trim().length < 8 ||
                      ((reviewSection === "culture" || reviewSection === "xam" ||
                        reviewSection === "rituals" || reviewSection === "prayers") &&
                        reviewField === "verified" &&
                        reviewValue &&
                        (reviewProvenanceIsIncomplete(
                            reviewSection,
                            reviewRecord,
                            rightsConfirmed,
                            usageRights,
                            sourceUrl,
                            sourceLocator,
                            imageRightsConfirmed,
                          ) ||
                          (reviewSection === "culture" && getCultureApprovalIssues(reviewRecord).length > 0)))
                    }
                  >
                    {savingReview
                      ? "Đang ghi nhận…"
                      : reviewField === "verified"
                       ? (reviewValue ? "Duyệt nội dung" : "Thu hồi duyệt để chỉnh sửa")
                      : (reviewValue ? "Công khai" : "Ẩn nội dung")}
                  </button>
                </div>
              </form>
            </div>
          )}

          <footer className="admin-footer">
            <div className="admin-footer-left">
              <span>
                Hệ thống quản trị <strong>Tin Lắm Tâm Linh</strong>.
              </span>
            </div>
            <div className="admin-footer-right">
              <span>
                Quản lý nội dung và trạng thái duyệt
              </span>
            </div>
          </footer>
        </div>
      </main>

      {/* Forbidden Dialog */}
      {forbidden && (
        <div
          className="admin-forbidden"
          role="alertdialog"
          aria-labelledby="admin-forbidden-title"
        >
          <div className="admin-forbidden-card">
            <div className="admin-forbidden-badge">
              <ShieldCheck size={32} />
            </div>
            <h2 id="admin-forbidden-title">Tài khoản chưa có quyền quản trị</h2>
            <p>
              Tài khoản đăng nhập không sở hữu role <code>ADMIN</code> được cấp
              phép trên hệ thống máy chủ. Vui lòng liên hệ quản trị viên cấp cao
              để được cấp quyền.
            </p>
            <div className="admin-forbidden-actions">
              <a
                className="admin-secondary-button"
                href="/"
              >
                Về ứng dụng khách
              </a>
              <button
                className="admin-primary-button"
                type="button"
                onClick={() => setShowLogoutConfirm(true)}
              >
                Đăng xuất tài khoản
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirm Dialog */}
      <LogoutConfirmDialog
        open={showLogoutConfirm}
        userName={adminName || "Quản trị viên"}
        title="Kết thúc phiên Quản trị?"
        description="Bạn có chắc chắn muốn đăng xuất khỏi Cổng Quản Trị Tin Lắm Tâm Linh? Mọi dữ liệu kiểm duyệt đã lưu sẽ được bảo toàn an toàn."
        confirmText="Xác nhận Đăng xuất"
        onCancel={() => setShowLogoutConfirm(false)}
        onConfirm={() => {
          setShowLogoutConfirm(false);
          void handleLogout();
        }}
      />

      <ToastContainer />
    </div>
  );
}

function OverviewPanel({
  overview,
  revenueSummary,
  revenueError,
  signalsPendingCount,
  pendingQueueCount,
  loading,
  onNavigate,
}: {
  overview: AdminOverview | null;
  revenueSummary: AdminRevenueSummary | null;
  revenueError: string;
  signalsPendingCount: number | null;
  pendingQueueCount: number | null;
  loading: boolean;
  onNavigate: (section: Section, initialFilter?: ContentFilter) => void;
}) {
  if (loading && !overview) {
    return (
      <div className="admin-loading-card" role="status">
        <RefreshCw size={24} className="admin-spin-icon" />
        <p>Đang tính toán các chỉ số vận hành và biểu đồ…</p>
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="admin-empty">
        <div className="admin-empty-icon-wrap">
          <CircleHelp size={28} />
        </div>
        <strong>Chưa tải được số liệu vận hành</strong>
        <span>Kiểm tra kết nối tới máy chủ backend và thử tải lại.</span>
      </div>
    );
  }

  const activation = formatActivationRate(overview.analytics.activationRate30d);
  const engagements7d = (overview.analytics.sparklines?.engagements || []).reduce(
    (sum, value) => sum + (Number(value) || 0),
    0,
  );
  const openAlerts = countOpenCommerceAlerts(revenueSummary);
  const activeSubs =
    revenueSummary?.totals.activeSubscriptionsCount ??
    overview.analytics.activeSubscriptions ??
    0;
  const totalReviewsNeeded =
    pendingQueueCount !== null
      ? pendingQueueCount
      : sumOverviewPendingReviews(overview.content, signalsPendingCount);

  const metricCards: Array<{
    label: string;
    value: number | string;
    note: string;
    icon: typeof Activity;
    color: string;
    sparkColor: string;
    sparkData?: number[];
    headerChip?: string;
    linkCue?: string;
    target?: Section;
    ariaTitle?: string;
  }> = [
    {
      label: "Khách truy cập hôm nay",
      value: overview.analytics.dau,
      note: "Theo giờ Việt Nam (GMT+7) · Đã đồng ý đo lường",
      icon: Activity,
      color: "metric-crimson",
      sparkColor: "#8b252e",
      sparkData: overview.analytics.sparklines?.dau || [],
    },
    {
      label: "Khách truy cập tháng này",
      value: overview.analytics.mau,
      note: "Tổng khách ẩn danh hợp lệ trong tháng hiện tại",
      icon: UsersRound,
      color: "metric-gold",
      sparkColor: "#c89655",
      headerChip: `7 ngày: ${engagements7d.toLocaleString("vi-VN")} tương tác`,
    },
    {
      label: "Tỷ lệ trải nghiệm ngày đầu",
      value: activation.value,
      note: activation.note,
      icon: ArrowUpRight,
      color: "metric-emerald",
      sparkColor: "#2d7a52",
      headerChip: "30 ngày",
    },
    {
      label: "Hội viên đang hiệu lực",
      value: activeSubs,
      note: "Tài khoản có gói Tâm An còn thời hạn sử dụng",
      icon: Crown,
      color: "metric-blue",
      sparkColor: "#2c6ca8",
      linkCue: "Xem hội viên",
      target: "memberships",
      ariaTitle: "Bấm để mở quản lý hội viên",
    },
  ];

  const reviewItems: Array<{
    label: string;
    value: number;
    total: number | null;
    subtitle?: string;
    target: Section;
  }> = [
    {
      label: "Bài văn hóa cần rà soát",
      value: overview.content.articlesAwaitingReview,
      total: overview.content.activeArticles,
      target: "culture",
    },
    {
      label: "Sự kiện lịch cần rà soát",
      value: overview.content.calendarEventsAwaitingReview,
      total: overview.content.activeCalendarEvents,
      target: "calendar",
    },
    {
      label: "Thẻ xin xăm cần rà soát",
      value: overview.content.xamLotsAwaitingReview,
      total: overview.content.activeXamLots,
      target: "xam",
    },
    {
      label: "Nghi lễ cần rà soát",
      value: overview.content.ritualsAwaitingReview,
      total: overview.content.activeRituals,
      target: "rituals",
    },
    {
      label: "Văn khấn cần rà soát",
      value: overview.content.prayersAwaitingReview,
      total: overview.content.activePrayers,
      target: "prayers",
    },
    {
      label: "Lời chiêm nghiệm cần rà soát",
      value: signalsPendingCount ?? 0,
      total: null,
      subtitle: "Kho check-in & cảm xúc",
      target: "signals",
    },
  ];

  const totalQueueCount = reviewItems.reduce(
    (sum, item) => sum + item.value,
    0,
  );

  // Content Bar Chart Data
  const contentComparisonData = [
    {
      name: "Kho văn hóa",
      verified: overview.content.activeArticles,
      unverified: overview.content.articlesAwaitingReview,
    },
    {
      name: "Lịch sự kiện",
      verified: overview.content.activeCalendarEvents,
      unverified: overview.content.calendarEventsAwaitingReview,
    },
    {
      name: "Xin xăm",
      verified: overview.content.activeXamLots,
      unverified: overview.content.xamLotsAwaitingReview,
    },
    {
      name: "Nghi lễ",
      verified: overview.content.activeRituals,
      unverified: overview.content.ritualsAwaitingReview,
    },
    {
      name: "Văn khấn",
      verified: overview.content.activePrayers,
      unverified: overview.content.prayersAwaitingReview,
    },
  ];

  // User Acquisition Donut Data
  const SOURCE_LABELS: Record<string, string> = {
    campus_qr: "QR Học đường",
    direct: "Trực tiếp",
    organic_social: "Mạng xã hội",
    referral: "Giới thiệu",
    google_search: "Tìm kiếm",
  };

  const acquisitionDonutData = (overview.analytics.acquisition || []).map((item, idx) => ({
    label: SOURCE_LABELS[item.source] || item.source.replaceAll("_", " "),
    value: item.signups,
    color: ["#c89655", "#8b252e", "#2d7a52", "#2c6ca8", "#8b5cf6"][idx % 5],
  }));

  const gatewayConfigSub = revenueSummary
    ? `Hội viên: ${revenueSummary.config.membershipSalesEnabled ? "Bật" : "Tắt"} · Vật phẩm: ${revenueSummary.config.digitalSalesEnabled ? "Bật" : "Tắt"}`
    : "Đang tải cấu hình cổng";

  return (
    <div className="admin-overview">
      {/* Action Command Strip */}
      <div className="admin-command-strip" aria-label="Tác vụ ưu tiên">
        <button
          type="button"
          className={`admin-command-item ${totalReviewsNeeded > 0 ? "is-urgent" : "is-clean"}`}
          onClick={() => onNavigate("review-queue")}
        >
          <span className="admin-command-copy">
            <span className="admin-command-label">Hàng chờ duyệt</span>
            <strong className="admin-command-value">
              {totalReviewsNeeded.toLocaleString("vi-VN")} mục
            </strong>
            <span className="admin-command-sub">
              {totalReviewsNeeded > 0 ? "Cần thẩm định nguồn & quyền" : "Tất cả kho đã gọn gàng"}
            </span>
          </span>
          <span className="admin-command-icon" aria-hidden="true">
            <ClipboardCheck size={18} />
          </span>
        </button>

        <button
          type="button"
          className={`admin-command-item ${openAlerts > 0 ? "is-urgent" : "is-clean"}`}
          onClick={() => onNavigate("payment-alerts")}
        >
          <span className="admin-command-copy">
            <span className="admin-command-label">Cảnh báo thanh toán</span>
            <strong className="admin-command-value">
              {revenueSummary ? `${openAlerts.toLocaleString("vi-VN")} mở` : "—"}
            </strong>
            <span className="admin-command-sub">
              {openAlerts > 0 ? "Cần rà soát IPN / chênh lệch" : "Không có cảnh báo mở"}
            </span>
          </span>
          <span className="admin-command-icon" aria-hidden="true">
            <ShieldAlert size={18} />
          </span>
        </button>

        <button
          type="button"
          className="admin-command-item"
          onClick={() => onNavigate("payments")}
        >
          <span className="admin-command-copy">
            <span className="admin-command-label">Đơn chờ xác nhận</span>
            <strong className="admin-command-value">
              {revenueSummary
                ? `${revenueSummary.totals.pendingOrderCount.toLocaleString("vi-VN")} đơn`
                : "—"}
            </strong>
            <span className="admin-command-sub">
              Đối soát giao dịch SePay
            </span>
          </span>
          <span className="admin-command-icon" aria-hidden="true">
            <CreditCard size={18} />
          </span>
        </button>

        <button
          type="button"
          className="admin-command-item"
          onClick={() => onNavigate("payments")}
        >
          <span className="admin-command-copy">
            <span className="admin-command-label">Trạng thái cổng bán hàng</span>
            <strong className="admin-command-value">
              {revenueSummary ? `SePay: ${revenueSummary.config.currentSePayEnv}` : "—"}
            </strong>
            <span className="admin-command-sub">{gatewayConfigSub}</span>
          </span>
          <span className="admin-command-icon" aria-hidden="true">
            <ShieldCheck size={18} />
          </span>
        </button>
      </div>

      {/* 4 Elevated Metric Cards */}
      <div className="admin-metric-grid">
        {metricCards.map((metric) => {
          const Icon = metric.icon;
          const isClickable = Boolean(metric.target);
          return (
            <article
              className={`admin-metric-card ${metric.color} ${isClickable ? "is-clickable" : ""}`}
              key={metric.label}
              onClick={isClickable && metric.target ? () => onNavigate(metric.target!) : undefined}
              onKeyDown={
                isClickable && metric.target
                  ? (event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onNavigate(metric.target!);
                      }
                    }
                  : undefined
              }
              role={isClickable ? "button" : undefined}
              tabIndex={isClickable ? 0 : undefined}
              title={metric.ariaTitle}
            >
              <div className="admin-metric-header">
                <div className="admin-metric-icon">
                  <Icon size={20} />
                </div>
                {metric.sparkData && metric.sparkData.length > 1 ? (
                  <SparklineChart
                    data={metric.sparkData}
                    color={metric.sparkColor}
                    height={32}
                    width={100}
                  />
                ) : metric.linkCue ? (
                  <span className="admin-metric-link-cue">
                    {metric.linkCue} <ArrowUpRight size={13} aria-hidden="true" />
                  </span>
                ) : metric.headerChip ? (
                  <span className="admin-metric-chip">{metric.headerChip}</span>
                ) : null}
              </div>
              <p className="admin-metric-label">{metric.label}</p>
              <strong className="admin-metric-value">
                {typeof metric.value === "number"
                  ? metric.value.toLocaleString("vi-VN")
                  : metric.value}
              </strong>
              <span className="admin-metric-note">{metric.note}</span>
            </article>
          );
        })}
      </div>

      {overview.analytics.dau === 0 && overview.analytics.mau === 0 && (
        <p className="admin-optin-hint" role="note">
          Lưu ý đo lường: Số liệu truy cập chỉ ghi nhận các phiên người dùng chủ động bật đồng ý chia sẻ dữ liệu ẩn danh (opt-in) trong ứng dụng. Giá trị <strong>0</strong> không đồng nghĩa hệ thống ngừng hoạt động.
        </p>
      )}

      {/* Commerce & Production Revenue Summary Card */}
      <section className="admin-revenue-overview-card" aria-label="Tóm tắt doanh thu và đối soát">
        <div className="admin-revenue-overview-head">
          <div>
            <p className="admin-eyebrow">THƯƠNG MẠI &amp; ĐỐI SOÁT</p>
            <h2>Doanh thu thực (Production · 30 ngày)</h2>
          </div>
          <button
            type="button"
            className="admin-inline-link-btn"
            onClick={() => onNavigate("payments")}
          >
            <span>Mở đối soát &amp; đơn thanh toán</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>

        {revenueError && (
          <div className="admin-alert" role="alert">
            <div className="admin-alert-content">
              <AlertCircle size={16} />
              <span>{revenueError}</span>
            </div>
          </div>
        )}

        {revenueSummary ? (
          <div className="admin-revenue-overview-grid">
            <div className="admin-revenue-stat">
              <span className="admin-revenue-stat-label">Doanh thu Production</span>
              <strong className="admin-revenue-stat-value is-prod">
                {formatVnd(revenueSummary.totals.paidRevenueVnd)}
              </strong>
              <span className="admin-revenue-stat-sub">
                {revenueSummary.totals.paidOrderCount.toLocaleString("vi-VN")} đơn đã thanh toán (PAID)
              </span>
            </div>

            <div className="admin-revenue-stat">
              <span className="admin-revenue-stat-label">Cơ cấu nguồn thu</span>
              <strong className="admin-revenue-stat-value">
                {formatVnd(revenueSummary.totals.membershipRevenueVnd)}
              </strong>
              <span className="admin-revenue-stat-sub">
                Hội viên · Vật phẩm: {formatVnd(revenueSummary.totals.digitalRevenueVnd)}
              </span>
            </div>

            <div className="admin-revenue-stat">
              <span className="admin-revenue-stat-label">Đơn hàng (30 ngày)</span>
              <strong className="admin-revenue-stat-value">
                {revenueSummary.totals.pendingOrderCount.toLocaleString("vi-VN")} chờ
              </strong>
              <span className="admin-revenue-stat-sub">
                Hết hạn: {revenueSummary.totals.expiredOrderCount.toLocaleString("vi-VN")} · Hủy/Lỗi:{" "}
                {revenueSummary.totals.failedOrCancelledCount.toLocaleString("vi-VN")}
              </span>
            </div>

            <div className="admin-revenue-stat">
              <span className="admin-revenue-stat-label">Giao dịch thử (Sandbox)</span>
              <strong className="admin-revenue-stat-value">
                {formatVnd(revenueSummary.byEnvironment.sandbox.paidRevenueVnd)}
              </strong>
              <span className="admin-revenue-stat-sub">
                {revenueSummary.byEnvironment.sandbox.paidOrders.toLocaleString("vi-VN")} đơn thử nghiệm
              </span>
              <span className="admin-revenue-sandbox-tag">Tách riêng khỏi doanh thu thật</span>
            </div>
          </div>
        ) : !revenueError ? (
          <p className="admin-muted" style={{ margin: 0, fontSize: "13px" }}>
            Đang tổng hợp dữ liệu doanh thu Production &amp; Sandbox…
          </p>
        ) : null}
      </section>

      {/* FULL-WIDTH INTERACTIVE TREND CHART */}
      <InteractiveTrendChart
        title="Lưu lượng Truy cập & Tương tác Tâm Linh (7 ngày)"
        subtitle="Xu hướng tương tác và truy cập thực tế theo ngày"
        data={overview.analytics.trends || []}
      />

      {/* GRID: CONTENT STATUS BAR CHART & USER ACQUISITION DONUT */}
      <div className="admin-overview-grid">
        <ContentStatusBarChart
          title="Nội dung đang công khai & chờ duyệt"
          categories={contentComparisonData}
          verifiedLabel="Đang công khai"
          unverifiedLabel="Chờ duyệt"
          verifiedUnit="công khai"
          unverifiedUnit="chờ duyệt"
        />
        <DonutChart
          title="Phân bổ Nguồn Tăng trưởng (30 ngày)"
          data={acquisitionDonutData}
          size={160}
          strokeWidth={22}
          unit="lượt"
        />
      </div>

      {/* Grid: Quality Control Review Queue & Retention */}
      <div className="admin-overview-grid">
        <section className="admin-panel admin-review-queue-panel">
          <div className="admin-panel-heading">
            <div>
              <p className="admin-eyebrow">KIỂM SOÁT NỘI DUNG</p>
              <h2>Hàng chờ rà soát &amp; thẩm định</h2>
            </div>
            <div className="admin-review-panel-actions">
              <span
                className={`admin-count-pill ${totalQueueCount > 0 ? "has-pending" : ""}`}
              >
                {totalQueueCount} mục
              </span>
              <button
                type="button"
                className="admin-inline-link-btn"
                onClick={() => onNavigate("review-queue")}
              >
                <span>Mở tất cả</span>
                <ChevronRight size={13} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="admin-review-queue-list">
            {reviewItems.map((item) => (
              <button
                className="admin-review-row"
                key={item.target}
                type="button"
                onClick={() => onNavigate(item.target, item.value > 0 ? "IN_REVIEW" : "all")}
              >
                <div className="admin-review-row-left">
                  <span className="admin-review-row-icon">
                    <FileCheck2 size={16} />
                  </span>
                  <div className="admin-review-row-copy">
                    <strong>{item.label}</strong>
                    <small>
                      {item.total !== null
                        ? `${item.total.toLocaleString("vi-VN")} mục đang lưu hành`
                        : item.subtitle}
                    </small>
                  </div>
                </div>
                <div className="admin-review-row-right">
                  <span
                    className={`admin-review-badge ${item.value > 0 ? "is-alert" : "is-clean"}`}
                  >
                    {item.value.toLocaleString("vi-VN")} cần duyệt
                  </span>
                  <ChevronRight size={16} className="admin-review-arrow" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Retention Cohort Table */}
        <section className="admin-panel admin-retention-panel">
          <div className="admin-panel-heading">
            <div>
              <p className="admin-eyebrow">CHỈ SỐ GIỮ CHÂN</p>
              <h2>Retention Cohort theo ngày</h2>
            </div>
            <span className="admin-subtle-icon">
              <Clock3 size={18} />
            </span>
          </div>

          <div className="admin-retention-grid">
            {overview.analytics.retention.map((item) => (
              <article key={item.day} className="admin-retention-card">
                <span className="admin-retention-day">{item.day}</span>
                <strong className="admin-retention-rate">
                  {item.ratePercent === null ? "—" : `${item.ratePercent}%`}
                </strong>
                <small className="admin-retention-stats">
                  {item.retained}/{item.cohortSize} tài khoản
                </small>
              </article>
            ))}
          </div>
        </section>
      </div>

      {/* Membership Interest Banner */}
      <button
        className="admin-membership-callout"
        type="button"
        onClick={() => onNavigate("membership-interests")}
      >
        <div className="admin-callout-content">
          <div className="admin-callout-icon-box">
            <UsersRound size={22} />
          </div>
          <div className="admin-callout-text">
            <strong>Danh sách quan tâm gói hội viên</strong>
            <small>
              Xem danh sách các liên hệ tiềm năng đã đăng ký nhận tin hội viên
            </small>
          </div>
        </div>
        <div className="admin-callout-stats">
          <b>{overview.membershipInterestCount.toLocaleString("vi-VN")}</b>
          <span>đăng ký</span>
          <ChevronRight size={18} />
        </div>
      </button>
    </div>
  );
}

function StatusBadge({
  label,
  variant,
}: {
  label: string;
  variant: "verified" | "pending" | "published" | "hidden";
}) {
  return (
    <span className={`admin-status-badge is-${variant}`}>
      <span className="admin-status-dot" />
      {label}
    </span>
  );
}

function CopyEmailButton({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    void navigator.clipboard.writeText(email);
    setCopied(true);
    toast.success(`Đã sao chép email: ${email}`);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      type="button"
      className="card-action-btn btn-copy"
      onClick={handleCopy}
      title="Sao chép địa chỉ email"
    >
      <Copy size={13} />
      <span>{copied ? "Đã chép" : "Sao chép"}</span>
    </button>
  );
}

function fortuneLevelClass(level: unknown) {
  return classifyXamFortune(level).className;
}

function RegionPill({ region }: { region?: unknown }) {
  const reg = String(region || "").toUpperCase();
  let label = "Toàn quốc";
  let colorClass = "region-nation";

  if (reg.includes("NORTH") || reg.includes("BẮC")) {
    label = "Miền Bắc";
    colorClass = "region-north";
  } else if (reg.includes("CENTRAL") || reg.includes("TRUNG")) {
    label = "Miền Trung";
    colorClass = "region-central";
  } else if (reg.includes("SOUTH") || reg.includes("NAM")) {
    label = "Miền Nam";
    colorClass = "region-south";
  }

  return <span className={`admin-region-pill ${colorClass}`}>{label}</span>;
}

function RecordList({
  section,
  rows,
  viewMode = "grid",
  onReview,
  onEdit,
  canReview: canReviewPermission,
}: {
  section: Section;
  rows: AdminRecord[];
  viewMode?: ViewMode;
  onReview: (record: AdminRecord, field: ReviewField) => void;
  onEdit: (id: string) => void;
  canReview: boolean;
}) {
  const canReview = canReviewPermission && (
    section === "culture" ||
    section === "calendar" ||
    section === "xam" ||
    section === "rituals" ||
    section === "prayers");
  const canEdit =
    section === "culture" ||
    section === "calendar" ||
    section === "xam" ||
    section === "rituals" ||
    section === "prayers";
  const rowNeedsExternalSource = (row: AdminRecord) => {
    if (section === "calendar") return true;
    if (section === "xam") {
      const metadata =
        row.editorial_metadata && typeof row.editorial_metadata === "object"
          ? (row.editorial_metadata as Record<string, unknown>)
          : {};
      return metadata.systemId !== "TLTL_ORIGINAL_100_V1";
    }
    if (section === "culture") {
      const provenance = getArticleProvenance(row);
      const hasBibliography =
        typeof provenance.bibliography === "string" &&
        provenance.bibliography.trim().length > 0;
      return !isGroupAuthoredCulture(row) && !hasBibliography;
    }
    if (section === "rituals") {
      return !isGroupAuthoredRitualRow(row);
    }
    if (section === "prayers") {
      return true;
    }
    return false;
  };
  const isRowGroupAuthored = (row: AdminRecord) =>
    (section === "culture" && isGroupAuthoredCulture(row)) ||
    (section === "rituals" && isGroupAuthoredRitual(row));
  const isRowOriginalXam = (row: AdminRecord) =>
    section === "xam" && isOriginalXamRow(row);

  // RENDER DẠNG BẢNG DOANH NGHIỆP (TABLE VIEW)
  if (viewMode === "table") {
    // 1. Table View cho Đăng ký hội viên
    if (section === "membership-interests") {
      return (
        <div className="admin-table-wrapper">
          <table className="admin-data-table">
            <thead>
              <tr>
                <th>Email người dùng</th>
                <th>Phân loại</th>
                <th>Thời gian đăng ký</th>
                <th className="th-actions">Thao tác liên hệ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className="table-lead-email-cell">
                      <Mail size={15} className="table-lead-icon" />
                      <strong>{displayValue(row.email)}</strong>
                    </div>
                  </td>
                  <td>
                    <span className="card-vip-lead-badge">Đăng ký nhận cập nhật</span>
                  </td>
                  <td>
                    <span className="table-date-cell">
                      <Clock3 size={13} /> {dateValue(row.created_at)}
                    </span>
                  </td>
                  <td>
                    <div className="table-action-cell">
                      <CopyEmailButton email={String(row.email || "")} />
                      <a
                        href={`mailto:${row.email}`}
                        className="admin-mini-action-btn mail"
                        title="Gửi thư liên hệ"
                      >
                        <ExternalLink size={12} /> Gửi email
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    // 2. Table View cho Nhật ký kiểm duyệt
    if (section === "audit-logs") {
      return (
        <div className="admin-table-wrapper">
          <table className="admin-data-table">
            <thead>
              <tr>
                <th>Thời gian & Quản trị viên</th>
                <th>Hành động</th>
                <th>Mục tiêu</th>
                <th>Chi tiết cập nhật</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const actorName =
                  (row.users as { full_name?: string } | undefined)?.full_name ||
                  "Quản trị viên";
                return (
                  <tr key={row.id}>
                    <td>
                      <div className="table-title-cell">
                        <strong>{actorName}</strong>
                        <small className="table-date-cell">
                          <Clock3 size={12} /> {dateValue(row.created_at)}
                        </small>
                      </div>
                    </td>
                    <td>
                      <span className="card-audit-action-badge">
                        🛡️ {displayValue(row.action)}
                      </span>
                    </td>
                    <td>
                      <div className="table-cat-cell">
                        <span className="card-audit-target-badge">
                          {displayValue(row.target_type)}
                        </span>
                        <code className="table-id-code">
                          #{String(row.target_id).slice(0, 8)}
                        </code>
                      </div>
                    </td>
                    <td>
                      <pre className="table-audit-details-preview">
                        {displayValue(JSON.stringify(row.details, null, 2))}
                      </pre>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }

    // 3. Table View cho 5 Kho nội dung (Văn hóa, Lịch, Xăm, Nghi lễ, Văn khấn)
    return (
      <div className="admin-table-wrapper">
        <table className="admin-data-table">
          <thead>
            <tr>
              <th>Tiêu đề & Định danh</th>
              <th>Đặc thù & Vùng miền</th>
              <th>Nguồn tham chiếu</th>
              <th>Trạng thái duyệt</th>
              <th>Công khai</th>
              <th className="th-actions">Hành động</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const title = getRecordTitle(row, section);
              const editorialActions = new Set(allowedEditorialActions({
                role: canReview ? "ADMIN" : "EDITOR",
                status: String(row.editorial_status || "DRAFT"),
                approvalCurrent: row.verified === true,
              }));
              const source =
                typeof row.source === "string" &&
                row.source.startsWith("https://")
                  ? row.source
                  : null;
              const category = displayValue(
                row.category ??
                  row.xam_type ??
                  row.occasion ??
                  row.target_type ??
                  "Chung",
              );
              const cardStatus = getContentCardStatus(row);
              const visibility = getPublicVisibilityStatus(row);

              return (
                <tr key={row.id}>
                  <td>
                    <div className="table-title-cell">
                      <strong>{title}</strong>
                      {section === "calendar" && (() => {
                        const badge = formatCalendarDateBadge(row.calendar, row.day, row.month);
                        return (
                          <small className="table-calendar-sub">
                            {badge.isLunar ? <Moon size={12} aria-hidden="true" /> : <Sun size={12} aria-hidden="true" />}
                            {badge.compactLabel}
                          </small>
                        );
                      })()}
                      {section === "xam" && (() => {
                        const fortune = classifyXamFortune(row.fortune_level);
                        return (
                          <small className="table-xam-sub">
                            <span>{formatXamStickLabel(row.stick_number)}</span>
                            {fortune.label && (
                              <span className={`card-fortune-pill ${fortune.className}`}>
                                <Sparkles size={10} aria-hidden="true" /> {fortune.label}
                              </span>
                            )}
                          </small>
                        );
                      })()}
                      {section === "rituals" && (() => {
                        const checklistCount = countUsableRitualChecklists(row.checklists);
                        return (
                          <small className="table-ritual-sub">
                            <span className="table-ritual-occasion">
                              <Flame size={11} aria-hidden="true" /> {formatRitualOccasionLabel(row.occasion)}
                            </span>
                            <span className={`card-ritual-check-pill ${checklistCount > 0 ? "is-ready" : "is-missing"}`}>
                              <ListChecks size={11} aria-hidden="true" />
                              {checklistCount > 0 ? `${checklistCount} mục chuẩn bị` : "Thiếu checklist"}
                            </span>
                            {Boolean(row.image_url) && (
                              <span className="card-ritual-media-pill">
                                <ImageIcon size={11} aria-hidden="true" /> Có ảnh
                              </span>
                            )}
                          </small>
                        );
                      })()}
                      {section === "prayers" && (() => {
                        const linked = hasLinkedRitual(row);
                        const locator = extractPrayerLocator(row);
                        return (
                          <small className="table-prayer-sub">
                            <span className={`card-prayer-link-pill ${linked ? "is-linked" : "is-unlinked"}`}>
                              <Link2 size={11} aria-hidden="true" />
                              {linked ? "Đã gắn nghi lễ" : "Chưa gắn nghi lễ"}
                            </span>
                            {locator && (
                              <span className="card-prayer-locator-pill" title={locator}>
                                <BookmarkCheck size={11} aria-hidden="true" /> Có locator
                              </span>
                            )}
                          </small>
                        );
                      })()}
                      {Boolean(row.slug) && (
                        <small className="table-slug">
                          /{displayValue(row.slug)}
                        </small>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="table-cat-cell">
                      <span className="table-cat-tag">
                        {section === "xam"
                          ? formatXamCollectionLabel(row.xam_type, row)
                          : section === "prayers"
                            ? classifyPrayerLanguage(row.language_style).label
                            : category}
                      </span>
                      <RegionPill region={row.region} />
                    </div>
                  </td>
                  <td>
                    {source ? (
                      <a
                        className="table-source-link"
                        href={source}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ExternalLink size={12} /> Mở URL nguồn
                      </a>
                    ) : isRowGroupAuthored(row) ? (
                      <span className="admin-source-pill is-group">
                        <ShieldCheck size={11} /> Nhóm biên soạn
                      </span>
                    ) : isRowOriginalXam(row) ? (
                      <span className="admin-source-pill is-group">
                        <ShieldCheck size={11} /> Nguyên tác nội bộ
                      </span>
                    ) : (
                      <span className="table-source-missing">Chưa có URL</span>
                    )}
                  </td>
                  <td>
                    {row.editorial_status || row.verified !== undefined ? (
                      <StatusBadge
                        label={cardStatus.label}
                        variant={cardStatus.variant}
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {row.editorial_status || row.active !== undefined ? (
                      <StatusBadge
                        label={visibility.label}
                        variant={visibility.variant}
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <div className="table-action-cell">
                      {canEdit && (
                        <button
                          type="button"
                          className="admin-mini-action-btn edit"
                          onClick={() => onEdit(row.id)}
                          title="Xem chi tiết"
                        >
                          <Eye size={13} /> Xem chi tiết
                        </button>
                      )}
                      {canReview && row.verified !== undefined && (editorialActions.has("approve") || editorialActions.has("revoke_approval")) && (
                        <button
                          type="button"
                          className={`admin-mini-action-btn ${editorialActions.has("revoke_approval") ? "unverify" : "verify"}`}
                          disabled={
                            editorialActions.has("approve") && rowNeedsExternalSource(row) && !source
                          }
                          onClick={() => onReview(row, "verified")}
                          title={
                            editorialActions.has("approve") && rowNeedsExternalSource(row) && !source
                              ? "Cần có URL nguồn HTTPS hợp lệ trước khi duyệt"
                              : editorialActions.has("revoke_approval")
                                ? "Thu hồi duyệt để gỡ nội dung khỏi công khai và đưa về bản nháp"
                                : "Mở màn hình xem xét, duyệt nội dung"
                          }
                        >
                          <Check size={13} /> {editorialActions.has("revoke_approval") ? "Thu hồi duyệt" : "Xem xét"}
                        </button>
                      )}
                      {canReview && row.active !== undefined && (editorialActions.has("hide") || editorialActions.has("show") || editorialActions.has("publish")) && (
                        <button
                          type="button"
                          className={`admin-mini-action-btn ${editorialActions.has("hide") ? "toggle-hide" : "toggle-show"}`}
                          onClick={() => onReview(row, "active")}
                          title={editorialActions.has("hide") ? "Ẩn nội dung đang công khai" : editorialActions.has("show") ? "Hiện lại nội dung đã duyệt" : "Công khai nội dung đã duyệt"}
                        >
                          {editorialActions.has("hide") ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  // RENDER DẠNG THẺ TẠP CHÍ DI SẢN (GRID VIEW)
  // 1. Grid View riêng cho Quan tâm hội viên (Leads)
  if (section === "membership-interests") {
    return (
      <div className="admin-record-grid">
        {rows.map((row) => (
          <article className="admin-record-magazine-card card-variant-lead" key={row.id}>
            <div className="card-top-bar">
              <div className="card-tags-group">
                <span className="card-vip-lead-badge">
                  Đăng ký nhận cập nhật hội viên
                </span>
              </div>
              <span className="card-lead-time">
                <Clock3 size={12} /> {dateValue(row.created_at)}
              </span>
            </div>

            <div className="card-body">
              <div className="card-lead-email-row">
                <Mail size={18} className="card-lead-icon" />
                <strong className="card-lead-email">{displayValue(row.email)}</strong>
              </div>
              <p className="card-lead-note">
                Người dùng đồng ý nhận cập nhật về kế hoạch hội viên. Chưa có thanh toán hoặc quyền lợi kích hoạt.
              </p>
            </div>

            <div className="card-footer-actions">
              <CopyEmailButton email={String(row.email || "")} />
              <a
                href={`mailto:${row.email}`}
                className="card-action-btn btn-mail"
                title="Gửi email trao đổi trực tiếp"
              >
                <ExternalLink size={13} /> Gửi thư liên hệ
              </a>
            </div>
          </article>
        ))}
      </div>
    );
  }

  // 2. Grid View riêng cho Nhật ký quản trị (Audit Logs)
  if (section === "audit-logs") {
    return (
      <div className="admin-record-grid">
        {rows.map((row) => {
          const actorName =
            (row.users as { full_name?: string } | undefined)?.full_name ||
            "Quản trị viên";
          return (
            <article className="admin-record-magazine-card card-variant-audit" key={row.id}>
              <div className="card-top-bar">
                <div className="card-tags-group">
                  <span className="card-audit-action-badge">
                    🛡️ {displayValue(row.action)}
                  </span>
                  <span className="card-audit-target-badge">
                    {displayValue(row.target_type)}
                  </span>
                </div>
                <span className="card-lead-time">
                  <Clock3 size={12} /> {dateValue(row.created_at)}
                </span>
              </div>

              <div className="card-body">
                <div className="card-audit-actor-row">
                  <span>Người thực hiện:</span>
                  <strong>{actorName}</strong>
                </div>
                <div className="card-audit-box">
                  <small>Mã mục tiêu: {displayValue(row.target_id)}</small>
                  <pre>{displayValue(JSON.stringify(row.details, null, 2))}</pre>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  // 3. Grid View cho 5 Kho nội dung (Văn hóa, Lịch, Xăm, Nghi lễ, Văn khấn)
  return (
    <div className="admin-record-grid">
      {rows.map((row) => {
        const title = getRecordTitle(row, section);
        const editorialActions = new Set(allowedEditorialActions({
          role: canReview ? "ADMIN" : "EDITOR",
          status: String(row.editorial_status || "DRAFT"),
          approvalCurrent: row.verified === true,
        }));
        const source =
          typeof row.source === "string" && row.source.startsWith("https://")
            ? row.source
            : null;
        const category = getContentCardCategory(section, row);
        const cardStatus = getContentCardStatus(row);
        const calendarDateBadge =
          section === "calendar"
            ? formatCalendarDateBadge(row.calendar, row.day, row.month)
            : null;
        const xamCollectionLabel =
          section === "xam"
            ? formatXamCollectionLabel(row.xam_type, row)
            : "";
        const xamExtraCategory =
          section === "xam"
            ? formatXamCategoryLabel(category, xamCollectionLabel, row)
            : "";
        const xamFortune =
          section === "xam" ? classifyXamFortune(row.fortune_level) : null;
        const ritualChecklistCount =
          section === "rituals" ? countUsableRitualChecklists(row.checklists) : 0;
        const prayerLang =
          section === "prayers"
            ? classifyPrayerLanguage(row.language_style)
            : null;
        const prayerLinked =
          section === "prayers" ? hasLinkedRitual(row) : false;
        const prayerLocator =
          section === "prayers" ? extractPrayerLocator(row) : "";

        return (
          <article
            className={`admin-record-magazine-card card-variant-${section}`}
            key={row.id}
          >
            <div className={`card-top-bar ${section === "calendar" ? "is-calendar-header" : section === "xam" ? "is-xam-header" : section === "rituals" ? "is-ritual-header" : section === "prayers" ? "is-prayer-header" : ""}`}>
              <div className="card-tags-group">
                {/* Lịch sự kiện: Date Pill */}
                {section === "calendar" && calendarDateBadge && (
                  <span
                    className={`card-calendar-date-pill ${calendarDateBadge.isLunar ? "is-lunar" : "is-solar"}`}
                  >
                    {calendarDateBadge.isLunar ? (
                      <Moon size={12} aria-hidden="true" />
                    ) : (
                      <Sun size={12} aria-hidden="true" />
                    )}
                    {calendarDateBadge.compactLabel}
                  </span>
                )}

                {/* Danh mục xin xăm: Stick Number & Fortune Badge */}
                {section === "xam" && (
                  <>
                    <span className="card-xam-stick-badge">
                      {formatXamStickLabel(row.stick_number)}
                    </span>
                    {Boolean(xamFortune?.label) && xamFortune && (
                      <span
                        className={`card-fortune-pill ${xamFortune.className}`}
                      >
                        <Sparkles size={11} aria-hidden="true" /> {xamFortune.label}
                      </span>
                    )}
                  </>
                )}

                {/* Nghi lễ: Occasion Badge */}
                {section === "rituals" && (
                  <span className="card-ritual-occasion-badge">
                    <Flame size={12} aria-hidden="true" /> {formatRitualOccasionLabel(row.occasion)}
                  </span>
                )}

                {/* Văn khấn: Language Style */}
                {section === "prayers" && (
                  <span
                    className={`card-prayer-style-badge ${prayerLang?.group === "han-nom" ? "is-han-nom" : ""}`}
                  >
                    <ScrollText size={12} aria-hidden="true" />{" "}
                    {prayerLang?.label || "Quốc ngữ chuẩn"}
                  </span>
                )}

                {/* Phân loại & Vùng miền chung */}
                {section !== "xam" && section !== "prayers" && section !== "calendar" && section !== "rituals" && category && (
                  <span className="card-cat-pill">{displayValue(category)}</span>
                )}
                {section !== "calendar" && section !== "xam" && section !== "rituals" && section !== "prayers" && <RegionPill region={row.region} />}
              </div>

              <div className="card-status-group">
                {(row.editorial_status || row.verified !== undefined || row.active !== undefined) && (
                  <StatusBadge label={cardStatus.label} variant={cardStatus.variant} />
                )}
              </div>
            </div>

            <div className="card-body">
              <h3 className="card-title">{title}</h3>
              {section === "calendar" && (
                <div className="card-calendar-meta-row">
                  {category && (
                    <span className="card-cat-pill">{displayValue(category)}</span>
                  )}
                  <RegionPill region={row.region} />
                </div>
              )}
              {section === "xam" && (
                <div className="card-xam-meta-row">
                  <span className="card-cat-pill">{xamCollectionLabel}</span>
                  {xamExtraCategory && (
                    <span className="card-cat-pill is-subtle">{xamExtraCategory}</span>
                  )}
                  <RegionPill region={row.region} />
                </div>
              )}
              {section === "rituals" && (
                <div className="card-ritual-meta-row">
                  {category && (
                    <span className="card-cat-pill">{displayValue(category)}</span>
                  )}
                  <RegionPill region={row.region} />
                  <span className={`card-ritual-check-pill ${ritualChecklistCount > 0 ? "is-ready" : "is-missing"}`}>
                    <ListChecks size={11} aria-hidden="true" />
                    {ritualChecklistCount > 0
                      ? `${ritualChecklistCount} mục chuẩn bị`
                      : "Thiếu checklist"}
                  </span>
                  {Boolean(row.image_url) && (
                    <span className="card-ritual-media-pill">
                      <ImageIcon size={11} aria-hidden="true" /> Có ảnh
                    </span>
                  )}
                </div>
              )}
              {section === "prayers" && (
                <div className="card-prayer-meta-row">
                  <span className={`card-prayer-link-pill ${prayerLinked ? "is-linked" : "is-unlinked"}`}>
                    <Link2 size={11} aria-hidden="true" />
                    {prayerLinked ? "Đã gắn nghi lễ" : "Chưa gắn nghi lễ"}
                  </span>
                  <RegionPill region={row.region} />
                  {prayerLocator && (
                    <span className="card-prayer-locator-pill" title={prayerLocator}>
                      <BookmarkCheck size={11} aria-hidden="true" /> Có locator
                    </span>
                  )}
                </div>
              )}
              {row.editorial_status === "IN_REVIEW" && typeof row.submitted_by === "string" && (
                <p className="card-meta">Người gửi duyệt: <strong>{row.submitted_by}</strong></p>
              )}

              {/* Lịch sự kiện: Description Snippet */}
              {section === "calendar" && Boolean(row.description) && (
                <p className="card-desc-snippet">{displayValue(row.description)}</p>
              )}

              {/* Kho văn hóa / Nghi lễ: Slug */}
              {(section === "culture" || section === "rituals") && Boolean(row.slug) && (
                <div className="card-slug">
                  <span>Đường dẫn:</span>{" "}
                  <code title={`/${displayValue(row.slug)}`}>
                    /{displayValue(row.slug)}
                  </code>
                </div>
              )}

              <div className="card-source-bar">
                {source ? (
                  <a
                    className="card-source-link"
                    href={source}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={12} /> Mở nguồn tham khảo
                  </a>
                ) : isRowGroupAuthored(row) ? (
                  <span className="admin-source-pill is-group">
                    <ShieldCheck size={11} /> Nhóm biên soạn
                  </span>
                ) : isRowOriginalXam(row) ? (
                  <span className="admin-source-pill is-group">
                    <ShieldCheck size={11} /> Nguyên tác nội bộ
                  </span>
                ) : (
                  rowNeedsExternalSource(row) && (
                    <span className="card-source-missing">
                      <AlertCircle size={12} /> Chưa có URL nguồn HTTPS
                    </span>
                  )
                )}
              </div>
            </div>

            <div className="card-footer-actions">
              {canEdit && (
                <button
                  type="button"
                  className="card-action-btn btn-edit"
                  onClick={() => onEdit(row.id)}
                  title="Xem chi tiết nội dung"
                >
                  <Eye size={13} /> Xem chi tiết
                </button>
              )}

              {canReview && row.verified !== undefined && (editorialActions.has("approve") || editorialActions.has("revoke_approval")) && (
                <button
                  type="button"
                  className={`card-action-btn ${editorialActions.has("revoke_approval") ? "btn-unverify" : "btn-verify"}`}
                  disabled={editorialActions.has("approve") && rowNeedsExternalSource(row) && !source}
                  onClick={() => onReview(row, "verified")}
                  title={
                    editorialActions.has("approve") && rowNeedsExternalSource(row) && !source
                      ? "Cần có URL nguồn HTTPS hợp lệ trước khi duyệt"
                      : editorialActions.has("revoke_approval")
                        ? "Thu hồi duyệt để gỡ nội dung khỏi công khai và đưa về bản nháp"
                        : "Mở màn hình xem xét, duyệt nội dung"
                  }
                >
                  <Check size={13} />
                  {editorialActions.has("revoke_approval") ? "Thu hồi duyệt" : "Xem xét nội dung"}
                </button>
              )}

              {canReview && row.active !== undefined && (editorialActions.has("hide") || editorialActions.has("show") || editorialActions.has("publish")) && (
                <button
                  type="button"
                  className={`card-action-btn ${editorialActions.has("hide") ? "btn-hide" : "btn-show"}`}
                  onClick={() => onReview(row, "active")}
                  title={editorialActions.has("hide") ? "Ẩn nội dung đang công khai" : editorialActions.has("show") ? "Hiện lại nội dung đã duyệt" : "Công khai nội dung đã duyệt"}
                >
                  {editorialActions.has("hide") ? <EyeOff size={13} /> : <Eye size={13} />}
                  {editorialActions.has("hide") ? "Ẩn nội dung" : editorialActions.has("show") ? "Hiện lại" : "Công khai"}
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
