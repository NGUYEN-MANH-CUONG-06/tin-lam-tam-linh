import { guestRequest, confirmGuestDraw, guestFailure } from "./lib/guestXam";
import { mergeSavedDraw, saveDrawOnce } from "./lib/xamSave";
import { createMoodSaveGuard, matchesMoodReceipt, saveIdentity } from "./lib/moodSave";
import { createMoodTurn } from "./lib/moodTurn";
import {
  lazy,
  Suspense,
  useMemo,
  useCallback,
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
  type SetStateAction,
} from "react";
import { bindAnalyticsAccount, setProductAnalyticsConsent } from "./data/productAnalytics";
import { readPrivateJson, writePrivateJson } from "./lib/privateStorage";
import { useLunarSync } from "./hooks/useLunarSync";
import { apiRequest, ApiError, beginSessionTransition, getSessionGeneration, isSessionCurrent, setAccessToken } from "./lib/api";
import { createPreferenceClock, type NotificationKey } from "./lib/preferenceClock";
import { clearPersonalStorage } from "./lib/clearPersonalStorage";
import { getMoodContentUnavailableMessage } from "./data/moodAvailability";
import { AppHeader, NavScreen } from "./components/AppHeader";
import { AppSectionSidebar } from "./components/AppSectionSidebar";
import { AppFooter } from "./components/AppFooter";
import { ScreenFocus } from "./components/ScreenFocus";
import { NetworkStatusBanner } from "./components/NetworkStatusBanner";
import { PageSkeleton } from "./components/PageSkeleton";
import { SavedSignalDialog } from "./components/SavedSignalDialog";
import { toast, ToastContainer } from "./components/ui/Toast";
import { LogoutConfirmDialog } from "./components/LogoutConfirmDialog";
import { useTheme } from "./hooks/useTheme";
import type { CultureRegionSlug } from "./screens/CulturalMapScreen";
import type { RegionalExperienceKind } from "./screens/RegionalExperienceScreen";
import { TodayScreen } from "./screens/TodayScreen";
import type { WishTopic } from "./screens/WishScreen";
import type {
  SavedSignalItem,
  SavedXinXamItem,
  SavedWishItem,
} from "./screens/AccountScreen";
import type { MoodContextKey, MoodKey, SignalData } from "./data/moodTypes";
import {
  applyMoodTurnOutcome,
  isConfirmedActionUpdate,
  isSupportedMood,
  supportedMoodLabels,
} from "./data/moodCheckInState";

import {
  Trash2,
  Calendar,
  BookOpen,
  ArrowRight,
  Flower2,
  Sparkles,
} from "lucide-react";
import {
  loadStoredUser,
  logoutAccount, clearStoredUser,
  restoreSession,
  saveStoredProfile,
} from "./data/authService";
import {
  mergeCalendarNotes,
  getCalendarNotesStorageKey,
  getReliableLunarDate,
  loadCalendarPersonalNotes,
  saveCalendarPersonalNotes,
} from "./data/calendarData";
import { sanitizeCulturalTopics } from "./data/culturalTopics";
import {
  DEFAULT_USER_SETTINGS,
  loadUserPreferences,
  replaceTopics,
  updateProfile,
  updateSettings,
  type UserSettings,
} from "./data/userService";
import {
  createMoodCheckIn,
  analyzeMoodSignal,
  loadSignalById,
  loadSavedSignalById,
  deleteSavedSignal,
  loadSavedSignals,
  saveSignal,
  updateMoodAction,
  updateSavedSignal,
} from "./data/moodSignalService";
import {
  deleteSavedWish,
  deleteSavedXam,
  loadSavedWishes,
  loadSavedXam,
  saveWish,
  saveXam,
  updateSavedWish,
  updateSavedXam,
} from "./data/reflectionService";
import {
  deleteCalendarNote,
  loadCalendarNotes,
  saveCalendarNote,
} from "./data/memoryService";

const MoodCheckInScreen = lazy(() =>
  import("./screens/MoodCheckInScreen").then((module) => ({
    default: module.MoodCheckInScreen,
  })),
);
const SignalLoadingScreen = lazy(() =>
  import("./screens/SignalLoadingScreen").then((module) => ({
    default: module.SignalLoadingScreen,
  })),
);
const SignalResultScreen = lazy(() =>
  import("./screens/SignalResultScreen").then((module) => ({
    default: module.SignalResultScreen,
  })),
);
const LoginScreen = lazy(() =>
  import("./screens/LoginScreen").then((module) => ({
    default: module.LoginScreen,
  })),
);
const RegisterScreen = lazy(() =>
  import("./screens/RegisterScreen").then((module) => ({
    default: module.RegisterScreen,
  })),
);
const CompletionScreen = lazy(() =>
  import("./screens/CompletionScreen").then((module) => ({
    default: module.CompletionScreen,
  })),
);
const ForgotPasswordScreen = lazy(() =>
  import("./screens/ForgotPasswordScreen").then((module) => ({
    default: module.ForgotPasswordScreen,
  })),
);
const ResetPasswordScreen = lazy(() =>
  import("./screens/ResetPasswordScreen").then((module) => ({
    default: module.ResetPasswordScreen,
  })),
);
const ExperienceScreen = lazy(() =>
  import("./screens/ExperienceScreen").then((module) => ({
    default: module.ExperienceScreen,
  })),
);
const CultureScreen = lazy(() =>
  import("./screens/CultureScreen").then((module) => ({
    default: module.CultureScreen,
  })),
);
const CultureDetailScreen = lazy(() =>
  import("./screens/CultureDetailScreen").then((module) => ({
    default: module.CultureDetailScreen,
  })),
);
const CulturalCalendarScreen = lazy(() =>
  import("./screens/CulturalCalendarScreen").then((module) => ({
    default: module.CulturalCalendarScreen,
  })),
);
const EventDetailScreen = lazy(() =>
  import("./screens/EventDetailScreen").then((module) => ({
    default: module.EventDetailScreen,
  })),
);
const GratitudeScreen = lazy(() =>
  import("./screens/GratitudeScreen").then((module) => ({
    default: module.GratitudeScreen,
  })),
);
const XinXamScreen = lazy(() =>
  import("./screens/XinXamScreen").then((module) => ({
    default: module.XinXamScreen,
  })),
);
const WishScreen = lazy(() =>
  import("./screens/WishScreen").then((module) => ({
    default: module.WishScreen,
  })),
);
const RitualGuideScreen = lazy(() =>
  import("./screens/RitualGuideScreen").then((module) => ({
    default: module.RitualGuideScreen,
  })),
);
const RitualDetailScreen = lazy(() =>
  import("./screens/RitualDetailScreen").then((module) => ({
    default: module.RitualDetailScreen,
  })),
);
const ZenScreen = lazy(() =>
  import("./screens/ZenScreen").then((module) => ({
    default: module.ZenScreen,
  })),
);
const XinKeoScreen = lazy(() =>
  import("./screens/XinKeoScreen").then((module) => ({
    default: module.XinKeoScreen,
  })),
);
const GoodDayScreen = lazy(() =>
  import("./screens/GoodDayScreen").then((module) => ({
    default: module.GoodDayScreen,
  })),
);
const HoroscopeScreen = lazy(() =>
  import("./screens/HoroscopeScreen").then((module) => ({
    default: module.HoroscopeScreen,
  })),
);
const AstrologyHubScreen = lazy(() =>
  import("./screens/AstrologyHubScreen").then((module) => ({
    default: module.AstrologyHubScreen,
  })),
);
const MembershipScreen = lazy(() =>
  import("./screens/MembershipScreen").then((module) => ({
    default: module.MembershipScreen,
  })),
);
const SettingsScreen = lazy(() =>
  import("./screens/SettingsScreen").then((module) => ({
    default: module.SettingsScreen,
  })),
);
const AccountScreen = lazy(() =>
  import("./screens/AccountScreen").then((module) => ({
    default: module.AccountScreen,
  })),
);
const AncestorAltarScreen = lazy(() =>
  import("./screens/AncestorAltarScreen").then((module) => ({
    default: module.AncestorAltarScreen,
  })),
);
const CulturalMapScreen = lazy(() =>
  import("./screens/CulturalMapScreen").then((module) => ({
    default: module.CulturalMapScreen,
  })),
);
const RegionCultureScreen = lazy(() =>
  import("./screens/RegionCultureScreen").then((module) => ({
    default: module.RegionCultureScreen,
  })),
);
const RegionalExperienceScreen = lazy(() =>
  import("./screens/RegionalExperienceScreen").then((module) => ({
    default: module.RegionalExperienceScreen,
  })),
);
const MoodJourneyScreen = lazy(() =>
  import("./screens/MoodJourneyScreen").then((module) => ({
    default: module.MoodJourneyScreen,
  })),
);
const NotificationScreen = lazy(() =>
  import("./screens/NotificationScreen").then((module) => ({
    default: module.NotificationScreen,
  })),
);
const AboutScreen = lazy(() =>
  import("./screens/AboutScreen").then((module) => ({
    default: module.AboutScreen,
  })),
);

export type SavedEntry = SavedSignalItem;

export interface UserProfile {
  id?: string;
  name: string;
  email: string;
  role?: string;
}

interface MoodSubmissionOutcome {
  signal: SignalData | null;
  checkInId: string | null;
  notice: string | null;
  mood: MoodKey;
  contextKey: MoodContextKey;
}

const MOOD_REQUEST_DEADLINE_MS = 12_000;

export interface UserCornerData {
  signals: SavedSignalItem[];
  xam: SavedXinXamItem[];
  wishes: SavedWishItem[];
}

export const getUserCornerStorageKey = (email: string) => {
  return `tltl-user-corner-${email.trim().toLowerCase()}`;
};

const hasStringFields = (
  value: unknown,
  fields: string[],
): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;

  return fields.every((field) => typeof record[field] === "string");
};

const validSavedMoods = supportedMoodLabels;

const hasValidOptionalFields = (record: Record<string, unknown>): boolean => {
  return (
    (record.starred === undefined || typeof record.starred === "boolean") &&
    (record.createdAt === undefined ||
      (typeof record.createdAt === "number" &&
        Number.isFinite(record.createdAt) &&
        record.createdAt > 0 &&
        Number.isFinite(new Date(record.createdAt).getTime())))
  );
};

const isSavedSignalItem = (value: unknown): value is SavedSignalItem => {
  if (
    !hasStringFields(value, [
      "id",
      "signalId",
      "mood",
      "date",
      "poemLine1",
      "poemLine2",
    ])
  ) {
    return false;
  }

  return (
    Boolean((value.id as string).trim()) &&
    validSavedMoods.includes(value.mood as MoodKey) &&
    (value.journal === undefined || typeof value.journal === "string") &&
    (value.actionTitle === undefined ||
      typeof value.actionTitle === "string") &&
    hasValidOptionalFields(value)
  );
};

const isSavedXinXamItem = (value: unknown): value is SavedXinXamItem => {
  return (
    hasStringFields(value, [
      "id",
      "stickNumber",
      "fortuneType",
      "category",
      "region",
      "quote",
      "date",
    ]) &&
    Boolean((value.id as string).trim()) &&
    (value.drawId === undefined ||
      (typeof value.drawId === "string" && value.drawId.trim().length > 0)) &&
    hasValidOptionalFields(value)
  );
};

const isSavedWishItem = (value: unknown): value is SavedWishItem => {
  return (
    hasStringFields(value, ["id", "category", "content", "date"]) &&
    Boolean((value.id as string).trim()) &&
    typeof value.sealed === "boolean" &&
    hasValidOptionalFields(value)
  );
};

async function refreshCalendarNotes(email: string, active = () => true) {
  if (!email?.trim()) return;
  const generation = getSessionGeneration();
  try {
    const key = getCalendarNotesStorageKey(email);
    const before = localStorage.getItem(key);
    const rows = await loadCalendarNotes();
    if (!active() || !isSessionCurrent(generation) ||
        !Array.isArray(rows) ||
        localStorage.getItem(key) !== before) return;
    const merged = mergeCalendarNotes(rows, loadCalendarPersonalNotes(email));
    if (!saveCalendarPersonalNotes(email, merged)) {
      console.warn("Không thể cập nhật bộ nhớ lịch.");
    }
  } catch {
    console.warn("Chưa tải được ghi chú lịch.");
  }
}

function confirmedWish(value: unknown, id: string, content: string, category: string): SavedWishItem {
  if (!isSavedWishItem(value) || value.id !== id || value.content !== content.trim() ||
      value.category !== category.trim()) {
    throw new Error("Máy chủ chưa xác nhận đúng lời gửi gắm. Hãy kiểm tra Góc của tôi.");
  }
  return value;
}

const parseUserCornerData = (value: unknown): UserCornerData => {
  const empty: UserCornerData = {
    signals: [],
    xam: [],
    wishes: [],
  };

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return empty;
  }

  const record = value as Record<string, unknown>;

  return {
    signals: Array.isArray(record.signals)
      ? record.signals.filter(isSavedSignalItem)
      : [],
    xam: Array.isArray(record.xam) ? record.xam.filter(isSavedXinXamItem) : [],
    wishes: Array.isArray(record.wishes)
      ? record.wishes.filter(isSavedWishItem)
      : [],
  };
};

const isCompleteUserCornerData = (value: unknown): boolean => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;

  return (
    Array.isArray(record.signals) &&
    record.signals.every(isSavedSignalItem) &&
    Array.isArray(record.xam) &&
    record.xam.every(isSavedXinXamItem) &&
    Array.isArray(record.wishes) &&
    record.wishes.every(isSavedWishItem)
  );
};

export const loadUserCornerData = async (
  user: UserProfile | null,
): Promise<UserCornerData> => {
  const empty: UserCornerData = {
    signals: [],
    xam: [],
    wishes: [],
  };

  void user;
  return empty;
};

export const saveUserCornerData = async (
  email: string,
  data: UserCornerData,
): Promise<boolean> => {
  if (!isCompleteUserCornerData(data)) {
    return false;
  }

  const key = getUserCornerStorageKey(email);

  try {
    const previousRaw = localStorage.getItem(key);

    if (previousRaw !== null) {
      let previousIsValid = false;

      try {
        const previousParsed: unknown = await readPrivateJson(key);
        previousIsValid = isCompleteUserCornerData(previousParsed);
      } catch {
        previousIsValid = false;
      }

      if (!previousIsValid) {
        const backupKey = `${key}-recovery-${crypto.randomUUID()}`;

        // Giữ nguyên nội dung gốc, kể cả JSON không đọc được.
        await writePrivateJson(backupKey, previousRaw);
      }
    }

    await writePrivateJson(key, data);
    return true;
  } catch {
    // Nếu sao lưu hoặc ghi dữ liệu mới thất bại, không báo thành công.
    return false;
  }
};

export const getAccountScopedKey = (base: string, email?: string | null) => {
  const accountId = email ? email.trim().toLowerCase() : "guest";
  return `${base}_${accountId}`;
};

const readActionDone = (
  recordId: string,
  date: string,
  email?: string | null,
): boolean => {
  try {
    const raw = localStorage.getItem(
      getAccountScopedKey("tltl-action-done-date", email),
    );

    if (!raw) return false;

    const value: unknown = JSON.parse(raw);

    if (typeof value !== "object" || value === null) {
      return false;
    }

    const record = value as {
      date?: unknown;
      signalId?: unknown;
      checkInId?: unknown;
    };

    return (
      record.date === date && (record.checkInId || record.signalId) === recordId
    );
  } catch {
    return false;
  }
};

function confirmedTopics(value: unknown, requested?: string[]): string[] | null {
  if (!Array.isArray(value)) return null;
  const topics = sanitizeCulturalTopics(value);
  if (topics.length !== value.length) return null;
  if (requested && (topics.length !== requested.length ||
      !requested.every(id => topics.includes(id)))) return null;
  return topics;
}

function cacheConfirmedTopics(email: string, topics: string[]) {
  try {
    localStorage.setItem(
      getAccountScopedKey("tltl-selected-topics", email),
      JSON.stringify(topics),
    );
  } catch {
    // Keep the server-confirmed selection in memory when storage is blocked.
  }
}

export const loadUserSessionState = (
  user: UserProfile | null,
  todayStr: string,
) => {
  const email = user?.email;
  const checkInKey = getAccountScopedKey("tltl-last-checkin-date", email);
  const moodKey = getAccountScopedKey("tltl-today-mood", email);
  const topicsKey = getAccountScopedKey("tltl-selected-topics", email);
  const signalKey = getAccountScopedKey("tltl-current-signal-id", email);
  const currentResultKey = getAccountScopedKey(
    "tltl-current-checkin-id",
    email,
  );

  let checkedIn = false;
  try {
    checkedIn = localStorage.getItem(checkInKey) === todayStr;
  } catch {}

  let mood: MoodKey = "Chênh vênh";
  try {
    const savedMood = localStorage.getItem(moodKey);
    if (savedMood && isSupportedMood(savedMood)) {
      mood = savedMood as MoodKey;
    }
  } catch {}

  let topics: string[] = ["cadao", "xinxam", "bamien"];

  try {
    const stored = localStorage.getItem(topicsKey);

    if (stored !== null) {
      const parsed: unknown = JSON.parse(stored);

      if (Array.isArray(parsed)) {
        topics = sanitizeCulturalTopics(parsed);
      }
    }
  } catch {
    // Giữ lựa chọn mặc định nếu dữ liệu không đọc được.
  }

  let signalId = "";
  try {
    const storedSigId = localStorage.getItem(signalKey);
    if (storedSigId) signalId = storedSigId;
  } catch {}

  let checkInId = signalId;
  try {
    const storedCheckInId = localStorage.getItem(currentResultKey);
    if (storedCheckInId) checkInId = storedCheckInId;
  } catch {}

  const actionDone = readActionDone(checkInId, todayStr, email);

  return { checkedIn, mood, topics, actionDone, signalId, checkInId };
};

export type PendingSave =
  | { type: "signal"; item: SavedSignalItem & { idempotencyKey: string } }
  | { type: "xam"; item: SavedXinXamItem; topic: string }
  | { type: "wish"; item: SavedWishItem };

const isSameSavedReflection = (
  entry: SavedSignalItem,
  candidate: {
    signalId: string;
    date: string;
    journal?: string;
  },
): boolean => {
  return (
    entry.signalId === candidate.signalId &&
    entry.date === candidate.date &&
    (entry.journal || "").trim() === (candidate.journal || "").trim()
  );
};

const getCultureRegionFromLocation = (): CultureRegionSlug => {
  const path = window.location.pathname.replace(/^\/+|\/+$/g, "");

  // Các trải nghiệm riêng luôn thuộc vùng tương ứng.
  if (path === "chau-van") return "north";
  if (path === "sea-prayer") return "central";
  if (path === "southern-culture") return "south";

  const region = new URLSearchParams(window.location.search).get("region");

  if (region === "north" || region === "central" || region === "south") {
    return region;
  }

  return "north";
};

export default function App() {
  const todayDateString = new Date().toDateString();

  const initialUser = loadStoredUser();
  const initialSession = loadUserSessionState(initialUser, todayDateString);

  const getInitialScreen = (): NavScreen => {
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get("login") === "true" || searchParams.get("screen") === "login") {
      return "login";
    }

    const path = window.location.pathname.replace(/^\/+|\/+$/g, "");
    if (["account", "settings"].includes(path) && !initialUser) return "login";
    if (path === "loading") return initialSession.checkedIn ? "today" : "mood";
    if (path === "saved" || path === "guest") return "today";

    const validScreens: NavScreen[] = [
      "today", "mood", "result", "account", "culture", "culture-detail",
      "culture-map", "region-culture", "chau-van", "sea-prayer",
      "southern-culture", "mood-journey", "notifications", "rituals",
      "ritual-detail", "calendar", "calendar-detail", "experience",
      "sanctuary", "ancestor-altar", "xinxam", "wish", "zen", "gratitude",
      "login", "register", "forgot", "reset-password", "xinkeo", "good-days",
      "horoscope", "astrology", "membership", "about", "settings",
    ];
    return validScreens.includes(path as NavScreen) ? path as NavScreen : "today";
  };

  // Check URL signalId first
  const initialUrlSignalId = new URLSearchParams(window.location.search).get(
    "signalId",
  );
  const initialUrlSavedId = new URLSearchParams(window.location.search).get(
    "savedId",
  );

  // Check URL articleId for CultureDetail
  const initialUrlArticleId =
    new URLSearchParams(window.location.search).get("articleId") ||
    "dinh-lang-bac-bo";

  // Check URL ritualId for RitualDetail
  const initialUrlRitualId =
    new URLSearchParams(window.location.search).get("ritualId") ||
    "chuan-bi-ngay-ram";

  // Check URL eventId for CalendarDetail
  const initialUrlCalendarEventId =
    new URLSearchParams(window.location.search).get("eventId") ||
    "le-soc-vong-ngay-ram";

  const [screen, setScreen] = useState<NavScreen>(getInitialScreen);
  const returnScreenRef = useRef<NavScreen | null>(null);
  const [selectedArticleId, setSelectedArticleId] =
    useState<string>(initialUrlArticleId);
  const [selectedCultureRegion, setSelectedCultureRegion] =
    useState<CultureRegionSlug>(getCultureRegionFromLocation);
  const [selectedRitualId, setSelectedRitualId] =
    useState<string>(initialUrlRitualId);
  const [xinKeoDrawId, setXinKeoDrawId] = useState<string | null>(() => {
    if (window.location.pathname !== "/xinkeo") {
      return null;
    }

    return new URLSearchParams(window.location.search).get("drawId");
  });
  const [selectedCalendarEventId, setSelectedCalendarEventId] =
    useState<string>(initialUrlCalendarEventId);
  const [journalText, updateJournalText] = useState("");
  const [journalRevision, setJournalRevision] = useState<symbol | null>(null);
  const setJournalText = useCallback((value: string) => {
    updateJournalText(value);
    setJournalRevision(value.trim() ? Symbol() : null);
  }, []);
  const confirmJournal = () => {
    setJournalRevision(latest => latest === journalRevision ? null : latest);
  };
  const hasJournalDraft = journalRevision !== null;
  useEffect(() => {
    if (!hasJournalDraft) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasJournalDraft]);
  const { dark, themePreference, setThemePreference } = useTheme();

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const displayUser = currentUser;

  const cornerAccountScopeRef = useRef({
    email: currentUser?.email ?? null,
    version: 0,
  });

  const currentCornerEmail = currentUser?.email ?? null;

  if (cornerAccountScopeRef.current.email !== currentCornerEmail) {
    cornerAccountScopeRef.current = {
      email: currentCornerEmail,
      version: cornerAccountScopeRef.current.version + 1,
    };
  }

  const cornerDeleteLocksRef = useRef(new Set<string>());
  const [sessionResolved, setSessionResolved] = useState(false);
  useLayoutEffect(() => {
    bindAnalyticsAccount(sessionResolved ? currentUser?.id : undefined);
    return () => bindAnalyticsAccount();
  }, [sessionResolved, currentUser?.id]);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const retryRestore = useCallback(() => {
    setRestoreFailed(false);
    setRestoreAttempt(n => n + 1);
  }, []);

  useEffect(() => {
    if (!restoreFailed) return;
    window.addEventListener("online", retryRestore, { once: true });
    return () => window.removeEventListener("online", retryRestore);
  }, [restoreFailed, retryRestore]);
  const lunarSync = useLunarSync(sessionResolved ? currentUser?.id : undefined,
    sessionResolved ? currentUser?.email : undefined);
  const [preferenceClock] = useState(() => createPreferenceClock(getSessionGeneration));
  const [userSettings, setUserSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [pendingSave, setPendingSave] = useState<PendingSave | null>(null);
  const wishOwner = cornerAccountScopeRef.current.version;
  const regionalDrafts = useMemo(() =>
    new Map<string, { text: string; prayer: string }>(), [wishOwner]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!regionalDrafts.size) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [regionalDrafts]);
  const [ancestorDraft, setAncestorDraft] = useState<{
    owner: number; text: string; codes: string[]; requestId?: string;
  } | null>(null);
  const tributeDraft = ancestorDraft?.owner === wishOwner ? ancestorDraft : null;
  const tributeFlight = useRef<{
    owner: number; generation: number; id: string; promise: Promise<boolean>;
  } | null>(null);
  const activeTribute = tributeFlight.current;
  const pendingTributeSave = activeTribute && activeTribute.owner === wishOwner &&
    isSessionCurrent(activeTribute.generation) && activeTribute.id === tributeDraft?.requestId
    ? activeTribute.promise : undefined;
  const pendingTribute = pendingSave?.type === "wish" && pendingSave.item.category === "Tri ân gia tiên"
    ? pendingSave.item : null;
  const pendingGratitude = pendingSave?.type === "wish" && pendingSave.item.category === "Tri ân & Tưởng niệm"
    ? pendingSave.item : null;
  useLayoutEffect(() => {
    setAncestorDraft(old => old?.owner === wishOwner ? old : null);
  }, [wishOwner]);
  const hasTributeDraft = Boolean(tributeDraft?.text.trim() || pendingTribute);
  useEffect(() => {
    if (!hasTributeDraft) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasTributeDraft]);
  const rememberTribute = useCallback((text: string | null, codes: string[], requestId?: string) => {
    if (cornerAccountScopeRef.current.version !== wishOwner) return;
    setAncestorDraft(text?.trim() ? { owner: wishOwner, text, codes, requestId } : null);
    setPendingSave(old => old?.type === "wish" && old.item.category === "Tri ân gia tiên" ? null : old);
  }, [wishOwner]);
  const wishDraft = useRef<{
    owner: number; text: string; topic: WishTopic; mode: "journal" | "ephemeral"; requestId?: string;
  } | null>(null);
  const wishFlight = useRef<{ owner: number; id: string; promise: Promise<boolean> } | null>(null);
  const resumedWish = wishDraft.current?.owner === wishOwner ? wishDraft.current : null;
  const gratitudeDraft = useRef<{
    owner: number; text: string; saveMode: boolean; requestId?: string;
  } | null>(null);
  const gratitudeFlight = useRef<{ owner: number; id: string; promise: Promise<boolean> } | null>(null);
  const resumedGratitude = gratitudeDraft.current?.owner === wishOwner ? gratitudeDraft.current : null;
  useLayoutEffect(() => {
    if (wishDraft.current?.owner !== wishOwner) wishDraft.current = null;
    if (wishFlight.current?.owner !== wishOwner) wishFlight.current = null;
    if (gratitudeDraft.current?.owner !== wishOwner) gratitudeDraft.current = null;
    if (gratitudeFlight.current?.owner !== wishOwner) gratitudeFlight.current = null;
  }, [wishOwner]);
  const rememberWish = useCallback((text: string | null, topic: WishTopic,
    mode: "journal" | "ephemeral", requestId?: string) => {
    if (cornerAccountScopeRef.current.version !== wishOwner) return;
    wishDraft.current = text ? { owner: wishOwner, text, topic, mode, requestId } : null;
    // A returned form now owns its pending login handoff.
    setPendingSave(old =>
      old?.type === "wish" &&
      old.item.category !== "Tri ân gia tiên" &&
      old.item.category !== "Tri ân & Tưởng niệm"
        ? null
        : old,
    );
  }, [wishOwner]);
  const rememberGratitude = useCallback((text: string | null, saveMode: boolean, requestId?: string) => {
    if (cornerAccountScopeRef.current.version !== wishOwner) return;
    gratitudeDraft.current = text ? { owner: wishOwner, text, saveMode, requestId } : null;
    setPendingSave(old =>
      old?.type === "wish" && old.item.category === "Tri ân & Tưởng niệm" ? null : old,
    );
  }, [wishOwner]);
  const [isLoginImmersive, setIsLoginImmersive] = useState(false);

  useEffect(() => {
    let active = true;
    setSessionResolved(false);
    setRestoreFailed(false);
    const finishStartup = async () => {
      try {
        const result = await restoreSession();
        if (!active) return;

        if (result.status === "unavailable") {
          setRestoreFailed(true);
          return;
        }
        const user = result.user;
        const restoredDay = new Date().toDateString();
        const session = loadUserSessionState(user, restoredDay);
        const cornerData = await loadUserCornerData(user);
        if (!active) return;

        setCurrentUser(user);
        setUserCornerData(cornerData);
        setSelectedTopics(session.topics);
        setRecordedDay(session.checkedIn ? restoredDay : null);
        setSelectedMood(session.mood);
        setIsActionDone(session.actionDone);
        setCurrentSignalId(session.signalId);
        setPendingMoodCheckInId(session.checkInId || null);
        setAnalyzedSignal(null);
        setJournalText("");
        setPendingSave(null);

        if (user) {
          const initialPrefs = preferenceClock.snapshot();
          void loadUserPreferences()
            .then((preferences) => {
              if (!active) return;
              if (!initialPrefs.current()) return;
              setUserSettings(prev => ({
                ...prev, locale: preferences.settings.locale,
                ...initialPrefs.pick(preferences.settings),
              }));
              const remoteTheme = preferences.settings.theme;
              if (initialPrefs.current("theme") &&
                  (remoteTheme === "system" || remoteTheme === "light" || remoteTheme === "dark")) {
                setThemePreference(remoteTheme);
              }
              if (initialPrefs.current("topics")) {
                const confirmed = confirmedTopics(preferences.topics);
                if (confirmed) {
                  setSelectedTopics(confirmed);
                  cacheConfirmedTopics(user.email, confirmed);
                }
              }
            })
            .catch(() => {
              // Keep cached preferences if the server is temporarily unavailable.
            });

          void refreshCalendarNotes(user.email, () => active);
        }
        if (active) setSessionResolved(true);
      } catch {
        if (active) setRestoreFailed(true);
      }
    };

    void finishStartup();

    return () => {
      active = false;
    };
  }, [restoreAttempt]);


  useEffect(() => {
    if (screen !== "login") {
      setIsLoginImmersive(false);
    }
  }, [screen]);

  // Lưu và đồng bộ chủ đề yêu thích theo từng tài khoản
  const [selectedTopics, setSelectedTopics] = useState<string[]>(
    initialSession.topics,
  );

  // Check-in theo tài khoản
  // A new local day expires the check-in without restarting authentication.
  const [recordedDay, setRecordedDay] = useState<string | null>(
    initialSession.checkedIn ? todayDateString : null,
  );
  const isCheckedIn = recordedDay === todayDateString;
  const setIsCheckedIn = (checked: boolean) =>
    setRecordedDay(checked ? todayDateString : null);

  // Mood theo tài khoản
  const [selectedMood, setSelectedMood] = useState<MoodKey>(initialSession.mood);
  const [selectedContextKey, setSelectedContextKey] = useState<MoodContextKey>("general");
  const [analyzedSignal, setAnalyzedSignal] = useState<SignalData | null>(null);
  const [moodRequestNotice, setMoodRequestNotice] = useState<string | null>(
    null,
  );

  // Current signal theo tài khoản
  const [currentSignalId, setCurrentSignalId] = useState<string>(() => {
    return initialUrlSignalId || initialSession.signalId;
  });
  const [pendingMoodCheckInId, setPendingMoodCheckInId] = useState<
    string | null
  >(initialSession.checkInId);
  const moodResolutionRef = useRef<Promise<MoodSubmissionOutcome> | null>(null);
  const moodRequestControllerRef = useRef<AbortController | null>(null);
  const moodRequestVersionRef = useRef(0);
  const moodSubmittingRef = useRef(false);
  const [moodTurn] = useState(createMoodTurn);
  useEffect(() => () => moodTurn.reset(), [moodTurn, screen, currentUser?.email]);
  const [isMoodSubmitting, setIsMoodSubmitting] = useState(false);
  const moodSubmissionKeyRef = useRef<{
    fingerprint: string;
    key: string;
  } | null>(null);
  const activeResultIdempotencyKeyRef = useRef<string | null>(null);
  const resultSaveKeyRef = useRef<{ fingerprint: string; key: string } | null>(
    null,
  );
  const [saveGuard] = useState(createMoodSaveGuard);
  const [moodSaveStatus, setMoodSaveStatus] = useState<{
    version: number; generation: number; phase: "saving" | "retry";
  } | null>(null);
  const currentSavePhase = moodSaveStatus &&
    moodSaveStatus.version === moodRequestVersionRef.current &&
    isSessionCurrent(moodSaveStatus.generation) ? moodSaveStatus.phase : undefined;

  // Trạng thái hành động hoàn thành theo từng tài khoản
  const [isActionDone, setIsActionDone] = useState<boolean>(() =>
    readActionDone(
      initialUrlSignalId || initialSession.signalId,
      todayDateString,
      initialUser?.email,
    ),
  );

  useEffect(() => {
    setIsActionDone(
      readActionDone(
        pendingMoodCheckInId ||
          activeResultIdempotencyKeyRef.current ||
          currentSignalId,
        todayDateString,
        currentUser?.email,
      ),
    );
  }, [
    currentSignalId,
    pendingMoodCheckInId,
    currentUser?.email,
    todayDateString,
  ]);

  // Tách biệt dữ liệu Góc của tôi (tín hiệu, thẻ xăm, điều ước) theo từng tài khoản
  const [userCornerData, setUserCornerDataState] = useState<UserCornerData>({
    signals: [],
    xam: [],
    wishes: [],
  });

  const userCornerDataRef = useRef(userCornerData);
  const cornerDataVersionRef = useRef(0);

  const setUserCornerData = (action: SetStateAction<UserCornerData>) => {
    const next =
      typeof action === "function" ? action(userCornerDataRef.current) : action;

    // Đồng bộ ngay để các thao tác khác trong cùng lượt
    // không đọc lại danh sách cũ.
    userCornerDataRef.current = next;
    cornerDataVersionRef.current += 1;
    setUserCornerDataState(next);
  };
  const xamSaveLocks = useRef(new Set<string>());
  const xamClearVersion = useRef(0);
  const favoriteLocksRef = useRef(new Set<string>());
  const favoriteCacheQueueRef = useRef(Promise.resolve());

  const [cornerReload, setCornerReload] = useState(0);

  const [cornerLoadState, setCornerLoadState] = useState<{
    email: string | null;
    status: "idle" | "loading" | "ready" | "error";
  }>({
    email: null,
    status: "idle",
  });

  useEffect(() => {
    if (!sessionResolved) return;

    const scope = cornerAccountScopeRef.current;
    const email = currentUser?.email ?? null;

    if (!email) {
      const empty: UserCornerData = {
        signals: [],
        xam: [],
        wishes: [],
      };

      

      setUserCornerData(empty);
      setCornerLoadState({
        email: null,
        status: "idle",
      });

      return;
    }

    let active = true;

    const isCurrentRequest = () =>
      active && cornerAccountScopeRef.current === scope;

    setCornerLoadState({
      email,
      status: "loading",
    });

    const dataVersionAtStart = cornerDataVersionRef.current;

    void Promise.all([loadSavedSignals(), loadSavedXam(), loadSavedWishes()])
      .then(([signals, xam, wishes]) => {
        if (!isCurrentRequest()) return;

        if (cornerDataVersionRef.current !== dataVersionAtStart) {
          // Trong lúc tải, một thao tác khác đã đổi danh sách.
          // Không dùng phản hồi này để thay dữ liệu mới.
          setCornerReload((value) => value + 1);
          return;
        }

        const loaded: UserCornerData = {
          signals,
          xam,
          wishes,
        };

        setUserCornerData(loaded);

        setCornerLoadState({
          email,
          status: "ready",
        });
      })
      .catch(() => {
        if (!isCurrentRequest()) return;

        if (cornerDataVersionRef.current !== dataVersionAtStart) {
          setCornerReload((value) => value + 1);
          return;
        }

        setCornerLoadState({
          email,
          status: "error",
        });
      });

    return () => {
      active = false;
    };
  }, [sessionResolved, currentUser?.email, cornerReload]);

  const [openedSavedSignal, setOpenedSavedSignal] =
    useState<SavedSignalItem | null>(null);
  const [savedRecordId, setSavedRecordId] = useState<string | null>(
    initialUrlSavedId,
  );
  const [savedRecordNotice, setSavedRecordNotice] = useState<string | null>(
    null,
  );

  const handleOpenSavedSignal = (entryId: string) => {
    const entry = userCornerData.signals.find((item) => item.id === entryId);

    if (!entry) {
      toast.warning("Nội dung này không còn trong danh sách đã lưu.");
      return;
    }

    if (!currentUser) {
      returnScreenRef.current = "account";
      navigateTo("login");
      return;
    }
    setOpenedSavedSignal(entry);
    setSavedRecordId(entryId);
    setSavedRecordNotice(null);
    window.history.pushState(
      { screen: "result", savedId: entryId },
      "",
      `/result?savedId=${encodeURIComponent(entryId)}`,
    );
    setScreen("result");
  };

  useEffect(() => {
    setOpenedSavedSignal(null);
    setSavedRecordId(initialUrlSavedId);
  }, [currentUser?.email]);

  useEffect(() => {
    if (
      !sessionResolved ||
      !currentUser ||
      !savedRecordId ||
      openedSavedSignal?.contentStatus
    )
      return;
    let active = true;
    setSavedRecordNotice("Đang tải bản ghi đã lưu từ máy chủ…");
    void loadSavedSignalById(savedRecordId)
      .then(({ item, signal, contentStatus }) => {
        if (!active) return;
        setOpenedSavedSignal({
          ...item,
          signalSnapshot: signal,
          contentStatus,
        });
        setSavedRecordNotice(null);
        if (contentStatus === "withdrawn")
          toast.warning(
            "Nội dung của bản ghi này đã bị thu hồi; đang hiển thị trạng thái lưu trữ, không thay bằng nội dung khác.",
          );
      })
      .catch((error) => {
        if (!active) return;
        setOpenedSavedSignal(null);
        const message =
          error instanceof ApiError && error.status === 404
            ? "Bản ghi không tồn tại hoặc không thuộc tài khoản này."
            : "Chưa tải được kết quả đã lưu. Vui lòng thử lại.";
        setSavedRecordNotice(message);
        toast.error(message);
      });
    return () => {
      active = false;
    };
  }, [
    sessionResolved,
    currentUser?.email,
    savedRecordId,
    openedSavedSignal?.contentStatus,
  ]);

  const handleCloseSavedSignal = () => {
    setOpenedSavedSignal(null);
    setSavedRecordId(null);
    setSavedRecordNotice(null);
    if ((window.history.state as { savedId?: string } | null)?.savedId)
      window.history.back();
    else navigateTo("account");
  };

  // Active signal computed from currentSignalId
  const activeSignal = analyzedSignal?.id === currentSignalId ? analyzedSignal : null;
  const publishedSignal = activeSignal;

  useEffect(() => {
    if (screen !== "result" || savedRecordId) return;
    if (!currentSignalId.trim()) return;
    if (analyzedSignal?.id === currentSignalId) return;

    let active = true;

    void loadSignalById(currentSignalId)
      .then((signal) => {
        if (!active || signal.id !== currentSignalId) return;

        setAnalyzedSignal(signal);
        setSelectedMood(signal.mood);
        setSelectedContextKey(signal.contextKey || "general");
        setMoodRequestNotice(null);
      })
      .catch(() => {
        if (!active) return;

        setAnalyzedSignal(null);
        setMoodRequestNotice(
          "Chưa tải được kết quả. Nội dung có thể không còn khả dụng hoặc kết nối đang gặp vấn đề.",
        );
      });

    return () => {
      active = false;
    };
  }, [screen, currentSignalId, analyzedSignal?.id]);

  useEffect(() => {}, [currentUser?.email]);

  // Tài khoản và cài đặt yêu cầu đăng nhập.
  useEffect(() => {
    if (!sessionResolved) return;
    if (currentUser) return;

    const path = window.location.pathname.replace(/^\/+|\/+$/g, "");

    const protectedScreens = [
      "account",
      "settings",
      ...(savedRecordId ? ["result"] : []),
    ];

    const needsLogin =
      protectedScreens.includes(screen) || protectedScreens.includes(path);

    if (!needsLogin) return;

    returnScreenRef.current = savedRecordId ? "result"
      : path === "settings" || screen === "settings" ? "settings" : "account";

    setScreen("login");

    // Đồng bộ URL và tránh thêm một trang bị chặn
    // vào lịch sử điều hướng.
    window.history.replaceState({ screen: "login" }, "", "/login");

    window.scrollTo({
      top: 0,
      behavior: "auto",
    });
  }, [screen, currentUser, sessionResolved, savedRecordId]);

  useEffect(() => {
    try {
      localStorage.setItem(
        getAccountScopedKey("tltl-current-signal-id", currentUser?.email),
        currentSignalId,
      );
    } catch {}
  }, [currentSignalId, currentUser]);

  // Handle URL history sync & direct link / popstate reload with full context restoration
  useEffect(() => {
    // If opened directly on /result without ?signalId=..., ensure URL query param is normalized
    if (screen === "result" && !initialUrlSignalId && !savedRecordId && publishedSignal) {
      window.history.replaceState(
        { screen: "result", signalId: publishedSignal.id, mood: selectedMood },
        "",
        `/result?signalId=${publishedSignal.id}`,
      );
    }

    const handlePopState = (event: PopStateEvent) => {
      const path = window.location.pathname.replace(/^\/+|\/+$/g, "");
      const params = new URLSearchParams(window.location.search);

      if (path === "login" && currentUser && event.state?.fromKeo === true) {
        window.history.replaceState({ screen: "today" }, "", "/");
        setXinKeoDrawId(null);
        setScreen("today");
        return;
      }
      setXinKeoDrawId(path === "xinkeo" ? params.get("drawId") : null);

      if (
        path === "region-culture" ||
        path === "chau-van" ||
        path === "sea-prayer" ||
        path === "southern-culture"
      ) {
        setSelectedCultureRegion(getCultureRegionFromLocation());
      }

      const state = event.state as {
        screen?: NavScreen;
        signalId?: string;
        savedId?: string;
        articleId?: string;
        ritualId?: string;
        mood?: MoodKey;
      } | null;

      // Restore signal context
      const urlSignalId = params.get("signalId") || state?.signalId;
      const urlSavedId = params.get("savedId") || state?.savedId || null;
      setSavedRecordId(urlSavedId);
      if (urlSavedId) setOpenedSavedSignal(null);
      else setOpenedSavedSignal(null);
      if (urlSignalId) {
        setCurrentSignalId(urlSignalId);
      }

      // Restore article context
      const urlArticleId = params.get("articleId") || state?.articleId;
      if (urlArticleId) {
        setSelectedArticleId(urlArticleId);
      }

      // Restore ritual context
      const urlRitualId = params.get("ritualId") || state?.ritualId;
      if (urlRitualId) {
        setSelectedRitualId(urlRitualId);
      }

      // Restore calendar event context
      const urlEventId =
        params.get("eventId") || (state as { eventId?: string })?.eventId;
      if (urlEventId) {
        setSelectedCalendarEventId(urlEventId);
      }

      // Handle screen routing with guards for missing context
      if (
        ["account", "settings"].includes(path) &&
        !currentUser
      ) {
        setScreen("login");
      } else if (path === "loading") {
        // Direct hit or back to loading: do not trap in loading spinner
        setScreen(isCheckedIn ? "today" : "mood");
      } else if (path === "saved") {
        // Direct hit or back to saved without completed flow: route to today
        setScreen("today");
      } else if (path === "guest") {
        setScreen("today");
      } else if (
        [
          "today",
          "mood",
          "result",
          "account",
          "culture",
          "culture-detail",
          "culture-map",
          "region-culture",
          "chau-van",
          "sea-prayer",
          "southern-culture",
          "mood-journey",
          "notifications",
          "rituals",
          "ritual-detail",
          "calendar",
          "calendar-detail",
          "experience",
          "sanctuary",
          "ancestor-altar",
          "xinxam",
          "wish",
          "zen",
          "gratitude",
          "login",
          "register",
          "forgot",
          "reset-password",
          "xinkeo",
          "good-days",
          "horoscope",
          "astrology",
          "membership",
          "about",
          "settings",
        ].includes(path)
      ) {
        setScreen(path as NavScreen);
      } else {
        setScreen("today");
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [
    currentUser,
    isCheckedIn,
    activeSignal?.id,
    currentSignalId,
    selectedMood,
    selectedCultureRegion,
  ]);

  const NON_RETURN_SCREENS: NavScreen[] = [
    "login",
    "register",
    "forgot",
    "reset-password",
    "guest",
  ];
  const AUTH_PROTECTED_SCREENS: NavScreen[] = ["account", "settings"];

  const navigateTo = (
    newScreen: NavScreen,
    signalIdParam?: string,
    authenticatedUser?: UserProfile | null,
    cultureRegionParam?: CultureRegionSlug,
  ) => {
    let targetScreen = newScreen;
    const effectiveUser =
      authenticatedUser !== undefined
        ? authenticatedUser
        : currentUser;

    if (
      AUTH_PROTECTED_SCREENS.includes(targetScreen) &&
      !effectiveUser
    ) {
      returnScreenRef.current = targetScreen;
      targetScreen = "login";
    } else if (
      ["login", "register"].includes(targetScreen) &&
      !NON_RETURN_SCREENS.includes(screen)
    ) {
      returnScreenRef.current = screen;
    }
    let url = targetScreen === "today" ? "/" : `/${targetScreen}`;
    let resolvedSignalId = undefined;
    let resolvedArticleId = undefined;
    let resolvedRitualId = undefined;
    let resolvedEventId = undefined;
    const keepSavedRecord = targetScreen === "result" && Boolean(savedRecordId && !signalIdParam);

    if (targetScreen !== "result" || Boolean(signalIdParam)) {
      setSavedRecordId(null);
      setSavedRecordNotice(null);
      setOpenedSavedSignal(null);
    }

    if (targetScreen === "result") {
      if (!keepSavedRecord) {
        const resultId = signalIdParam?.trim() || publishedSignal?.id;
        if (!resultId) {
          targetScreen = "mood";
        } else {
          resolvedSignalId = resultId;
          setCurrentSignalId(resultId);
        }
      }
    }
    setScreen(targetScreen);
    url = targetScreen === "today" ? "/" : `/${targetScreen}`;
    if (targetScreen === "result") {
      url = keepSavedRecord
        ? `/result?savedId=${encodeURIComponent(savedRecordId!)}`
        : `/result?signalId=${encodeURIComponent(resolvedSignalId!)}`;
    } else if (targetScreen === "culture-detail") {
      resolvedArticleId =
        signalIdParam || selectedArticleId || "dinh-lang-bac-bo";
      url = `/culture-detail?articleId=${resolvedArticleId}`;
    } else if (targetScreen === "ritual-detail") {
      resolvedRitualId =
        signalIdParam || selectedRitualId || "chuan-bi-ngay-ram";
      url = `/ritual-detail?ritualId=${resolvedRitualId}`;
    } else if (targetScreen === "xinkeo") {
      const linkedDrawId = signalIdParam?.trim() || null;

      setXinKeoDrawId(linkedDrawId);

      url = linkedDrawId
        ? `/xinkeo?drawId=${encodeURIComponent(linkedDrawId)}`
        : "/xinkeo";
    } else if (targetScreen === "calendar-detail") {
      resolvedEventId =
        signalIdParam || selectedCalendarEventId || "le-soc-vong-ngay-ram";
      url = `/calendar-detail?eventId=${resolvedEventId}`;
    }

    if (targetScreen === "region-culture") {
      const region = cultureRegionParam || selectedCultureRegion;

      setSelectedCultureRegion(region);
      url = `/region-culture?region=${region}`;
    }

    if (
      targetScreen === "chau-van" ||
      targetScreen === "sea-prayer" ||
      targetScreen === "southern-culture"
    ) {
      const region: CultureRegionSlug =
        targetScreen === "chau-van"
          ? "north"
          : targetScreen === "sea-prayer"
            ? "central"
            : "south";

      setSelectedCultureRegion(region);
      url = `/${targetScreen}?region=${region}`;
    }

    const historyPayload = {
      ...(targetScreen === "login" && screen === "xinkeo" &&
        window.location.pathname === "/xinkeo" ? { fromKeo: true } : {}),
      screen: targetScreen,
      signalId: resolvedSignalId,
      savedId:
        targetScreen === "result" && !resolvedSignalId && keepSavedRecord
          ? savedRecordId || undefined
          : undefined,
      articleId: resolvedArticleId,
      ritualId: resolvedRitualId,
      eventId: resolvedEventId,
      mood: selectedMood,
    };

    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl === url) {
      window.history.replaceState(historyPayload, "", url);
    } else {
      window.history.pushState(historyPayload, "", url);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleAction = async (completed: boolean): Promise<boolean> => {
    if (moodTurn.busy() || (completed && !publishedSignal)) return false;
    const generation = getSessionGeneration();
    const version = moodRequestVersionRef.current;
    const stillCurrent = () => isSessionCurrent(generation) && version === moodRequestVersionRef.current;
    const checkInId =
      pendingMoodCheckInId ||
      activeResultIdempotencyKeyRef.current ||
      activeSignal?.id || currentSignalId;
    if (currentUser) {
      if (!pendingMoodCheckInId) {
        toast.error(
          "Chưa xác định được mã check-in để đồng bộ hành động. Trạng thái hiện tại được giữ.",
        );
        return false;
      }
      try {
        const updated = await updateMoodAction(pendingMoodCheckInId, completed);
        if (!stillCurrent()) return false;
        if (
          !isConfirmedActionUpdate(pendingMoodCheckInId, completed, updated)
        ) {
          toast.error(
            "Máy chủ chưa xác nhận đúng trạng thái hành động. Trạng thái hiện tại được giữ.",
          );
          return false;
        }
      } catch {
        if (!stillCurrent()) return false;
        toast.error(
          "Chưa đồng bộ được trạng thái hành động. Trạng thái hiện tại được giữ.",
        );
        return false;
      }
    }
    const key = getAccountScopedKey(
      "tltl-action-done-date",
      currentUser?.email,
    );

    let localSaved = true;
    try {
      if (completed) {
        localStorage.setItem(
          key,
          JSON.stringify({
            date: todayDateString,
            checkInId,
          }),
        );
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      localSaved = false;
    }

    if (!localSaved && !currentUser) {
      toast.error(
        "Chưa lưu được trạng thái hành động. Trạng thái hiện tại được giữ.",
      );
      return false;
    }
    setIsActionDone(completed);
    if (!localSaved) {
      toast.warning(
        currentUser
          ? "Máy chủ đã xác nhận hành động, nhưng chưa lưu được bản sao trên thiết bị này."
          : "Chưa lưu được trạng thái hành động trên thiết bị này. Hãy thử lại.",
      );
      return Boolean(currentUser);
    }

    return true;
  };

  const handleSubmitMood = async (contextKey: MoodContextKey) => {
    if (moodSubmittingRef.current) return;
    // Mỗi lần gửi cảm xúc là một lượt mới,
    // kể cả khi chọn lại cùng cảm xúc.
    setMoodRequestNotice(null);

    const fingerprint = JSON.stringify([
      currentUser?.email?.trim().toLowerCase() || "guest",
      selectedMood,
      contextKey,
      journalText.trim(),
    ]);
    if (moodSubmissionKeyRef.current?.fingerprint !== fingerprint) {
      moodSubmissionKeyRef.current = { fingerprint, key: crypto.randomUUID() };
    }
    const idempotencyKey = moodSubmissionKeyRef.current.key;
    moodSubmittingRef.current = true;
    setIsMoodSubmitting(true);

    const requestVersion = ++moodRequestVersionRef.current;
    const controller = new AbortController();
    moodRequestControllerRef.current?.abort();
    moodRequestControllerRef.current = controller;

    const request = currentUser
      ? createMoodCheckIn(
          {
            mood: selectedMood,
            contextKey,
            note: journalText.trim() || undefined,
            idempotencyKey,
          },
          { signal: controller.signal },
        ).then(
          (result): MoodSubmissionOutcome => ({
            signal: result.signal,
            checkInId: result.checkIn.id,
            notice: null,
            mood: selectedMood,
            contextKey,
          }),
        )
      : analyzeMoodSignal(
          { mood: selectedMood, contextKey },
          { signal: controller.signal },
        ).then(
          (result): MoodSubmissionOutcome => ({
            signal: result.signal,
            checkInId: null,
            notice: null,
            mood: selectedMood,
            contextKey,
          }),
        );

    let deadlineTimer = 0;
    const deadline = new Promise<MoodSubmissionOutcome>((resolve) => {
      deadlineTimer = window.setTimeout(() => {
        controller.abort();
        resolve({
          signal: null,
          checkInId: null,
          notice: currentUser
            ? "Máy chủ chưa xác nhận check-in kịp thời. Chưa lưu tâm sự và chưa có gợi mở để hiển thị."
            : "Máy chủ phản hồi chậm. Chưa có gợi mở để hiển thị; hãy thử lại khi kết nối ổn định.",
          mood: selectedMood,
          contextKey,
        });
      }, MOOD_REQUEST_DEADLINE_MS);
    });

    moodResolutionRef.current = Promise.race([
      request.catch(
        (error: unknown): MoodSubmissionOutcome => ({
          signal: null,
          checkInId: null,
          notice: currentUser
            ? getMoodContentUnavailableMessage(error) ||
              "Chưa kết nối được máy chủ. Check-in chưa được xác nhận lưu và chưa có gợi mở để hiển thị."
            : getMoodContentUnavailableMessage(error) ||
              "Chưa kết nối được máy chủ. Chưa có gợi mở để hiển thị; hãy thử lại sau.",
          mood: selectedMood,
          contextKey,
        }),
      ),
      deadline,
    ]).then((outcome) => {
      window.clearTimeout(deadlineTimer);
      if (requestVersion === moodRequestVersionRef.current) {
        if (outcome.checkInId) confirmJournal();
        setMoodRequestNotice(outcome.notice);
        moodSubmittingRef.current = false;
        setIsMoodSubmitting(false);
      }
      return outcome;
    });

    navigateTo("loading");
  };

  const replaceSignal = async (contextKey: MoodContextKey, refresh: boolean) => {
    if (!activeSignal || moodSubmittingRef.current || moodTurn.busy() || saveGuard.busy()) return;
    const generation = getSessionGeneration();
    const version = ++moodRequestVersionRef.current;
    const mood = activeSignal.mood;
    const input = { mood, contextKey, ...(refresh ? { excludeSignalId: activeSignal.id } : {}) };
    const email = currentUser?.email;
    const note = currentUser ? journalText.trim() || undefined : undefined;
    await moodTurn.run(
      JSON.stringify([generation, email, pendingMoodCheckInId, activeSignal.id, input, note]),
      MOOD_REQUEST_DEADLINE_MS,
      () => isSessionCurrent(generation) && version === moodRequestVersionRef.current,
      async (idempotencyKey, signal) => {
        if (currentUser) {
          const result = await createMoodCheckIn({ ...input, note, idempotencyKey }, { signal });
          return { signal: result.signal, id: result.checkIn.id };
        }
        const result = await analyzeMoodSignal(input, { signal });
        return { signal: result.signal, id: null };
      },
      ({ signal, id }, key) => {
        activeResultIdempotencyKeyRef.current = id ? null : key;
        resultSaveKeyRef.current = null;
        setPendingSave(previous => previous?.type === "signal" ? null : previous);
        if (id) confirmJournal();
        setPendingMoodCheckInId(id);
        setAnalyzedSignal(signal);
        setCurrentSignalId(signal.id);
        setSelectedContextKey(contextKey);
        setSelectedMood(mood);
        setIsActionDone(false);
        setIsCheckedIn(true);
        setMoodRequestNotice(null);
        try {
          localStorage.removeItem(getAccountScopedKey("tltl-action-done-date", email));
          localStorage.setItem(getAccountScopedKey("tltl-current-checkin-id", email), id || key);
          localStorage.setItem(getAccountScopedKey("tltl-current-signal-id", email), signal.id);
          localStorage.setItem(getAccountScopedKey("tltl-last-checkin-date", email), new Date().toDateString());
          localStorage.setItem(getAccountScopedKey("tltl-today-mood", email), mood);
        } catch {}
        if (window.location.pathname === "/result")
          window.history.replaceState({ ...window.history.state, screen: "result", signalId: signal.id, mood },
            "", "/result?signalId=" + encodeURIComponent(signal.id));
      },
      error => toast.error(getMoodContentUnavailableMessage(error) ||
        "Chưa đổi được gợi mở. Nội dung hiện tại vẫn được giữ. Bạn hãy thử lại."),
    );
  };

  const handleChangeSignalContext = (contextKey: MoodContextKey) => replaceSignal(contextKey, false);
  const handleRefreshSignal = async () => {
    if (activeSignal) await replaceSignal(activeSignal.contextKey || selectedContextKey, true);
  };

  const handleFinishLoading = () => {
    const requestVersion = moodRequestVersionRef.current;
    return (async () => {
      const outcome = await moodResolutionRef.current;
      if (requestVersion !== moodRequestVersionRef.current) return false;
      if (!outcome?.signal) {
        setMoodRequestNotice(
          outcome?.notice || "Chưa nhận được kết quả từ máy chủ. Hãy thử lại.",
        );
        return false;
      }

      const resultSignal = outcome.signal;
      const nextTurn = applyMoodTurnOutcome(
        {
          checkedIn: isCheckedIn,
          signalId: currentSignalId,
          checkInId: pendingMoodCheckInId,
          actionDone: isActionDone,
          mood: selectedMood,
          contextKey: selectedContextKey,
        },
        outcome,
        Boolean(currentUser),
      );
      resultSaveKeyRef.current = null;
      activeResultIdempotencyKeyRef.current =
        moodSubmissionKeyRef.current?.key || null;
      moodSubmissionKeyRef.current = null;
      const checkInId = outcome?.checkInId || null;
      setAnalyzedSignal(resultSignal);
      setCurrentSignalId(nextTurn.signalId);
      setPendingMoodCheckInId(nextTurn.checkInId);
      setSelectedContextKey(nextTurn.contextKey);
      setSelectedMood(nextTurn.mood);
      setIsActionDone(nextTurn.actionDone);
      if (checkInId || !currentUser) {
        try {
          localStorage.removeItem(
            getAccountScopedKey("tltl-action-done-date", currentUser?.email),
          );
          localStorage.setItem(
            getAccountScopedKey("tltl-current-checkin-id", currentUser?.email),
            checkInId ||
              activeResultIdempotencyKeyRef.current ||
              resultSignal.id,
          );
        } catch {}
      }
      setMoodRequestNotice(outcome?.notice || null);
      setIsCheckedIn(nextTurn.checkedIn);
      try {
        const email = currentUser?.email;
        if (!currentUser || checkInId) {
          localStorage.setItem(
            getAccountScopedKey("tltl-last-checkin-date", email),
            todayDateString,
          );
          localStorage.setItem(
            getAccountScopedKey("tltl-today-mood", email),
            selectedMood,
          );
        }
        localStorage.setItem(
          getAccountScopedKey("tltl-current-signal-id", email),
          resultSignal.id,
        );
      } catch {}
      navigateTo("result", resultSignal.id);
      return true;
    })();
  };

  const handleCancelMoodLoading = () => {
    moodRequestVersionRef.current += 1;
    moodSubmittingRef.current = false;
    setIsMoodSubmitting(false);
    moodRequestControllerRef.current?.abort();
    moodRequestControllerRef.current = null;
    moodResolutionRef.current = null;
    navigateTo("mood");
  };

  const handleSaveResult = async () => {
    if (moodTurn.busy() || saveGuard.busy()) return;
    if (!publishedSignal) {
      toast.error("Chưa có lời chiêm nghiệm được xuất bản để lưu.");
      return;
    }
    const generation = getSessionGeneration();
    const version = moodRequestVersionRef.current;
    resultSaveKeyRef.current = saveIdentity(resultSaveKeyRef.current, [
      currentUser?.email?.trim().toLowerCase() || "guest",
      activeSignal.id, journalText.trim(), isActionDone,
      activeSignal.contextKey || selectedContextKey, pendingMoodCheckInId,
      activeSignal.mood, activeSignal.resultToken,
    ], activeResultIdempotencyKeyRef.current);
    const idempotencyKey = resultSaveKeyRef.current.key;
    const createdAt = Date.now();
    const newEntry: SavedSignalItem & { idempotencyKey: string } = {
      id: crypto.randomUUID(),
      signalId: activeSignal.id,
      mood: activeSignal.mood,
      contextKey: activeSignal.contextKey || selectedContextKey,
      signalSnapshot: activeSignal,
      actionDone: isActionDone,
      createdAt,
      date: new Date(createdAt).toLocaleDateString("vi-VN"),
      journal: journalText.trim() || undefined,
      poemLine1: activeSignal.poem.line1,
      poemLine2: activeSignal.poem.line2,
      actionTitle: activeSignal.action.title,
      idempotencyKey,
      starred: false,
    };

    try {
      setIsCheckedIn(true);
      const email = currentUser?.email;
      localStorage.setItem(
        getAccountScopedKey("tltl-last-checkin-date", email),
        todayDateString,
      );
      localStorage.setItem(
        getAccountScopedKey("tltl-today-mood", email),
        selectedMood,
      );
      localStorage.setItem(
        getAccountScopedKey("tltl-current-signal-id", email),
        activeSignal.id,
      );
    } catch {}

    const ticket = saveGuard.begin(() =>
      isSessionCurrent(generation) && version === moodRequestVersionRef.current);
    if (!ticket) return;
    const saving = { version, generation, phase: "saving" } as const;
    setMoodSaveStatus(saving);
    try {
      if (!currentUser) {
        setPendingSave({ type: "signal", item: newEntry });
        navigateTo("login");
        return;
      }

      const remoteEntry = await saveSignal(activeSignal.id, {
        checkInId: pendingMoodCheckInId || undefined,
        note: journalText.trim() || undefined,
        actionDone: isActionDone,
        mood: activeSignal.mood,
        contextKey: activeSignal.contextKey || selectedContextKey,
        signalSnapshot: activeSignal,
        idempotencyKey,
      });
      if (!ticket.current()) return;
      if (!matchesMoodReceipt(remoteEntry, activeSignal.id, pendingMoodCheckInId, journalText)) {
        throw new Error("Unexpected mood save confirmation");
      }
      setUserCornerData((previous) => ({
        ...previous,
        signals: [
          remoteEntry,
          ...previous.signals.filter((entry) => entry.id !== remoteEntry.id),
        ],
      }));
      if (remoteEntry.id) confirmJournal();
      setPendingMoodCheckInId(remoteEntry.id);
      try {
        localStorage.setItem(
          getAccountScopedKey("tltl-current-checkin-id", currentUser?.email),
          remoteEntry.id,
        );
      } catch {}
      setPendingSave(null);
      resultSaveKeyRef.current = null;
      activeResultIdempotencyKeyRef.current = null;
      toast.success(
        "Đã lưu lời chiêm nghiệm vào hồ sơ của bạn.",
        "Lưu thành công",
      );
    } catch (error) {
      if (!ticket.current()) return;
      if (error instanceof ApiError && error.status === 404) {
        toast.error(
          "Nội dung này đã bị thu hồi hoặc không còn được phát hành. Kết quả đang mở vẫn được giữ.",
        );
      } else {
        if (!(error instanceof ApiError) || error.status === 0 || error.status === 408 ||
            error.status === 429 || error.status >= 500) {
          setMoodSaveStatus({ version, generation, phase: "retry" });
        }
        toast.error(
          "Chưa lưu được lời chiêm nghiệm. Kết quả và ghi chú vẫn được giữ để thử lại.",
        );
      }
    } finally {
      ticket.finish();
      setMoodSaveStatus(latest => latest === saving ? null : latest);
    }
  };

  const [guestIssue,setGuestIssue] = useState<{
    generation:number; email:string; item:SavedXinXamItem; topic:string;
    message:string; retry:boolean; busy:boolean;
  } | null>(null);
  const guestBusy = useRef(new Set<number>());
  const retryGuest = async () => {
    const issue=guestIssue;
    if (!issue || !issue.retry || issue.busy || guestBusy.current.has(issue.generation)) return;
    const {generation,email,item,topic}=issue;
    const scope=cornerAccountScopeRef.current;
    const version=xamClearVersion.current;
    const current=()=>isSessionCurrent(generation) && scope===cornerAccountScopeRef.current &&
      scope.email===email && version===xamClearVersion.current;
    if (!current()) return;
    guestBusy.current.add(generation);
    setGuestIssue({...issue,busy:true});
    try {
      const saved=confirmGuestDraw(item,await saveXam(guestRequest(item,topic)));
      if (!current()) return;
      setUserCornerData(prev=>({...prev,xam:mergeSavedDraw(prev.xam,saved)}));
      setGuestIssue(null);
      toast.success("Đã lưu quẻ số " + saved.stickNumber + " vào Góc của tôi.");
    } catch(error) {
      if(current()) setGuestIssue({...issue,busy:false,...guestFailure(error instanceof ApiError ? error.status : undefined)});
    } finally {
      guestBusy.current.delete(generation);
    }
  };

  const handleAuthenticated = async (
    name?: string,
    email?: string,
    role?: string,
    userId?: string,
  ) => {
    const authenticatedEmail = email?.trim().toLowerCase();
    if (!authenticatedEmail) {
      toast.error(
        "Không nhận được tài khoản đã xác thực từ máy chủ. Vui lòng đăng nhập lại.",
      );
      return;
    }
    const cachedProfile = loadStoredUser();
    const matchingProfile = cachedProfile?.email === authenticatedEmail ? cachedProfile : null;
    const userRole = role || matchingProfile?.role;
    const user: UserProfile = {
      id: userId || matchingProfile?.id,
      name: name?.trim() || authenticatedEmail.split("@")[0],
      email: authenticatedEmail,
      role: userRole,
    };

    saveStoredProfile(user);

    if (["ADMIN", "EDITOR"].includes(userRole?.toUpperCase() || "")) {
      const isAdmin = userRole?.toUpperCase() === "ADMIN";
      const destination = isAdmin ? "/admin" : "/editor";
      try {
        if (isAdmin)
          sessionStorage.setItem(
            "tltl_admin_just_logged_in",
            user.name || "Quản trị viên",
          );
      } catch {}
      toast.success(
        `Chào mừng ${isAdmin ? "Quản trị viên" : "biên tập viên"} ${user.name}! Đang chuyển vào không gian làm việc...`,
        "Đăng nhập thành công",
      );
      setTimeout(() => {
        window.location.href = destination;
      }, 750);
      return;
    }

    // Giữ nội dung đang chờ trước khi cập nhật state.
    const authGeneration = getSessionGeneration();
    const pending = pendingSave;
    setGuestIssue(null);
    let xamSaved = false;
    let retryPendingWish = false;
    let wishCacheFailed = false;

    const existingData = await loadUserCornerData(user);
    if (!isSessionCurrent(authGeneration)) return;

    const nextData: UserCornerData = {
      signals: [...existingData.signals],
      xam: [...existingData.xam],
      wishes: [...existingData.wishes],
    };
    let savedGuestCheckInId: string | null = null;

    // Save on the server before hydration so cached items use canonical IDs.
    try {
      if (pending?.type === "signal") {
        const item = await saveSignal(pending.item.signalId, {
          note: pending.item.journal,
          actionDone: pending.item.actionDone,
          mood: pending.item.mood,
          contextKey: pending.item.contextKey || "general",
          signalSnapshot: pending.item.signalSnapshot,
          idempotencyKey: pending.item.idempotencyKey,
        });
        nextData.signals = [
          item,
          ...nextData.signals.filter((entry) => entry.id !== item.id),
        ];
        savedGuestCheckInId = item.id;
      } else if (pending?.type === "xam") {
        try {
          const saved = confirmGuestDraw(pending.item,
            await saveXam(guestRequest(pending.item,pending.topic)));
          if (!isSessionCurrent(authGeneration)) return;
          nextData.xam = mergeSavedDraw(nextData.xam, saved);
          xamSaved = true;
        } catch (error) {
          if (!isSessionCurrent(authGeneration)) return;
          setGuestIssue({ generation:authGeneration, email:user.email, item:pending.item,
            topic:pending.topic, busy:false, ...guestFailure(error instanceof ApiError ? error.status : undefined) });
        }
      } else if (pending?.type === "wish") {
        const { content, category, id } = pending.item;
        const response = await saveWish(content, category, id);
        if (!isSessionCurrent(authGeneration)) return;
        const item = confirmedWish(response, id, content, category);
        nextData.wishes = [
          item,
          ...nextData.wishes.filter((entry) => entry.id !== item.id),
        ];
      }
    } catch (error) {
      if (!isSessionCurrent(authGeneration)) return;
      if (pending?.type !== "wish") {
        toast.error(
          error instanceof Error
            ? error.message
            : "Chưa lưu được nội dung đang chờ. Vui lòng thử lại.",
        );
      }
      if (pending?.type === "signal") {
        setCurrentUser(user);
        setUserCornerData(existingData);
        setPendingMoodCheckInId(null);
        setPendingSave(null);
        activeResultIdempotencyKeyRef.current = null;
        resultSaveKeyRef.current = saveIdentity(null, [
          user.email.trim().toLowerCase(), pending.item.signalId,
          pending.item.journal?.trim() || "", Boolean(pending.item.actionDone),
          pending.item.contextKey || "general", null, pending.item.mood,
          pending.item.signalSnapshot?.resultToken,
        ], pending.item.idempotencyKey);
        setAnalyzedSignal(pending.item.signalSnapshot || null);
        setCurrentSignalId(pending.item.signalId);
        setSelectedMood(pending.item.mood);
        setSelectedContextKey(pending.item.contextKey || "general");
        setJournalText(pending.item.journal || "");
        setIsActionDone(Boolean(pending.item.actionDone));
        navigateTo("result", pending.item.signalId, user);
      }
      if (pending?.type !== "wish") return;
      // Finish account initialization even if the wish needs a retry.
      retryPendingWish = true;
    }
    if (!isSessionCurrent(authGeneration)) return;
    if (pending?.type !== "xam" && !retryPendingWish) {
      const cached = await saveUserCornerData(user.email, nextData);
      wishCacheFailed = pending?.type === "wish" && !cached;
    }
    if (!isSessionCurrent(authGeneration)) return;
    saveStoredProfile(user);

    const userSession = loadUserSessionState(user, todayDateString);

    setCurrentUser(user);
    setUserCornerData(nextData);
    setSelectedTopics(userSession.topics);

    const initialPrefs = preferenceClock.snapshot();
    void loadUserPreferences()
      .then((preferences) => {

        if (!initialPrefs.current()) return;
        setUserSettings(prev => ({
          ...prev, locale: preferences.settings.locale,
          ...initialPrefs.pick(preferences.settings),
        }));
        const remoteTheme = preferences.settings.theme;
        if (initialPrefs.current("theme") &&
            (remoteTheme === "system" || remoteTheme === "light" || remoteTheme === "dark")) {
          setThemePreference(remoteTheme);
        }
        if (initialPrefs.current("topics")) {
          const confirmed = confirmedTopics(preferences.topics);
          if (confirmed) {
            setSelectedTopics(confirmed);
            cacheConfirmedTopics(user.email, confirmed);
          }
        }
      })
      .catch(() => {
        // Phiên đăng nhập vẫn hợp lệ; giữ tùy chọn cache để người dùng tiếp tục.
      });

    void refreshCalendarNotes(user.email);

    if (pending?.type === "signal") {
      const savedSignal = pending.item.signalSnapshot;
      if (!savedSignal) {
        setCurrentUser(user);
        setUserCornerData(nextData);
        toast.error(
          "Không thể khôi phục chính xác kết quả đang chờ lưu. Không tạo kết quả thay thế.",
        );
        return;
      }

      // Giữ đúng lượt chiêm nghiệm trước khi đăng nhập.
      setIsCheckedIn(true);
      setSelectedMood(savedSignal.mood);
      setCurrentSignalId(savedSignal.id);
      setJournalText(pending.item.journal || "");
      if (savedGuestCheckInId) setJournalRevision(null);

      try {
        localStorage.setItem(
          getAccountScopedKey("tltl-last-checkin-date", user.email),
          todayDateString,
        );

        localStorage.setItem(
          getAccountScopedKey("tltl-today-mood", user.email),
          savedSignal.mood,
        );

        localStorage.setItem(
          getAccountScopedKey("tltl-current-signal-id", user.email),
          savedSignal.id,
        );

        const actionKey = getAccountScopedKey(
          "tltl-action-done-date",
          user.email,
        );

        if (isActionDone) {
          localStorage.setItem(
            actionKey,
            JSON.stringify({
              date: todayDateString,
              checkInId: savedGuestCheckInId,
            }),
          );
        } else {
          localStorage.removeItem(actionKey);
        }
      } catch {
        // Nội dung đã lưu; trạng thái ngày có thể không
        // được khôi phục đầy đủ khi tải lại.
      }

      setPendingSave(null);
      setPendingMoodCheckInId(savedGuestCheckInId);
      if (savedGuestCheckInId) {
        try {
          localStorage.setItem(
            getAccountScopedKey("tltl-current-checkin-id", user.email),
            savedGuestCheckInId,
          );
        } catch {}
      }

      toast.success(
        "Chào mừng " +
          user.name +
          " trở lại! Lời chiêm nghiệm đã được lưu vào Góc của tôi.",
        "Đăng nhập thành công",
      );
      navigateTo("result", savedSignal.id, user);
      return;
    }

    // Đăng nhập thông thường hoặc lưu xăm/lời nguyện:
    // khôi phục trạng thái riêng của tài khoản.

    setIsCheckedIn(userSession.checkedIn);
    setSelectedMood(userSession.mood);
    setIsActionDone(userSession.actionDone);
    setCurrentSignalId(userSession.signalId);
    setJournalText("");
    if (pending?.type === "wish" && retryPendingWish) {
      returnScreenRef.current = null;
      setPendingSave(pending);
      navigateTo(
        pending.item.category === "Tri ân gia tiên"
          ? "ancestor-altar"
          : pending.item.category === "Tri ân & Tưởng niệm"
            ? "gratitude"
            : "wish",
        undefined,
        user,
      );
      toast.error("Đã đăng nhập nhưng chưa xác nhận được việc lưu. Lời viết vẫn ở đây để bạn thử lại.");
      return;
    }
    setPendingSave(null);

    if (pending?.type === "xam") {
      returnScreenRef.current = null;
      if (xamSaved) toast.success("Đã lưu quẻ số " + pending.item.stickNumber + " vào Góc của tôi.");
      navigateTo("account", undefined, user);
      return;
    }

    if (pending?.type === "wish") {
      returnScreenRef.current = null;

      if (wishCacheFailed) {
        toast.info("Đã lưu lời gửi gắm trên máy chủ. Thiết bị chưa cập nhật được bộ nhớ đệm.");
      } else {
        toast.success(
          "Lời gửi gắm đã được lưu vào Góc của tôi.",
          "Đăng nhập và lưu thành công",
        );
      }

      navigateTo("account", undefined, user);
      return;
    }

    toast.success(
      "Chào mừng " + user.name + " trở lại góc an yên!",
      "Đăng nhập thành công",
    );
    const targetScreen =
      returnScreenRef.current &&
      !NON_RETURN_SCREENS.includes(returnScreenRef.current)
        ? returnScreenRef.current
        : "today";
    returnScreenRef.current = null;
    // Reuse the original throw page, including its draw and session parameters.
    if (targetScreen === "xinkeo" && window.location.pathname === "/login" &&
        window.history.state?.fromKeo === true && window.history.length > 1) {
      window.history.back();
      return;
    }
    navigateTo(targetScreen, undefined, user);
  };

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const handleRequestLogout = () => {
    setShowLogoutConfirm(true);
  };

  const handleCancelLogout = () => {
    setShowLogoutConfirm(false);
  };

  const handleConfirmLogout = async () => {
    setShowLogoutConfirm(false);
    await handleLogout();
  };

  const logoutBusy = useRef(false);
  const handleLogout = async () => {
    if (logoutBusy.current) return;
    logoutBusy.current = true;
    try {
      const result = await logoutAccount();
      if (result.completedGeneration !== undefined && isSessionCurrent(result.completedGeneration)) finishLogout(result);
    } finally {
      logoutBusy.current = false;
    }
  };

  const handleSecurityComplete = (changed: boolean) => {
    beginSessionTransition();
    clearStoredUser();
    window.dispatchEvent(new CustomEvent("tltl:local-session", { detail: "logout" }));
    finishLogout({ serverRevoked: true, pushDetached: true }, changed
      ? "Đã đổi mật khẩu và đăng xuất tất cả thiết bị. Vui lòng đăng nhập lại."
      : "Đã đăng xuất tất cả thiết bị.");
    const generation = getSessionGeneration();
    void import("./data/pushService").then(service =>
      isSessionCurrent(generation) ? service.detachDevicePushForLogout(true) : true
    ).catch(() => false).then(ok => {
      if (!ok && isSessionCurrent(generation)) toast.warning("Chưa tắt được thông báo trên trình duyệt này.");
    });
  };

  const finishLogout = (logoutResult: {serverRevoked: boolean; pushDetached: boolean}, notice?: string) => {

    moodTurn.reset();
    saveGuard.reset();
    setGuestIssue(null);
    const guestSession = loadUserSessionState(null, todayDateString);

    setCurrentUser(null);
    setUserSettings(DEFAULT_USER_SETTINGS);

    setUserCornerData({
      signals: [],
      xam: [],
      wishes: [],
    });

    setOpenedSavedSignal(null);
    setSavedRecordId(null);
    setAnalyzedSignal(null);
    setPendingMoodCheckInId(null);
    moodRequestVersionRef.current += 1;
    moodRequestControllerRef.current?.abort();
    moodSubmittingRef.current = false;
    setIsMoodSubmitting(false);
    favoriteLocksRef.current.clear();

    setIsCheckedIn(guestSession.checkedIn);
    setSelectedMood(guestSession.mood);
    setSelectedTopics(guestSession.topics);
    setIsActionDone(guestSession.actionDone);
    setCurrentSignalId(guestSession.signalId);
    setPendingMoodCheckInId(guestSession.checkInId || null);
    activeResultIdempotencyKeyRef.current = null;
    moodSubmissionKeyRef.current = null;
    resultSaveKeyRef.current = null;
    moodResolutionRef.current = null;
    setSavedRecordNotice(null);

    setJournalText("");
    setPendingSave(null);

    // Truyền null rõ ràng để không dùng hồ sơ của lần render cũ.
    if (logoutResult.serverRevoked)
      toast.info(
        notice ?? "Phiên đăng nhập trên thiết bị này đã kết thúc.",
        "Đã đăng xuất",
      );
    else
      toast.warning(
        "Đã xóa phiên và dữ liệu nhạy cảm khỏi giao diện thiết bị này. Máy chủ chưa xác nhận thu hồi phiên vì kết nối bị gián đoạn.",
        "Đăng xuất chưa đồng bộ",
      );
    if (!logoutResult.pushDetached) {
      toast.warning(
        "Chưa xác nhận được việc ngừng thông báo trên trình duyệt này. Nếu dùng thiết bị chung, hãy chặn quyền thông báo của trang trong cài đặt trình duyệt.",
      );
    }
    navigateTo("today", undefined, null);
  };

  const handleUpdateProfile = async (updated: {
    name: string;
    email?: string;
  }): Promise<boolean> => {
    if (!currentUser) {
      return false;
    }

    const cleanName = updated.name.trim();

    if (!cleanName || cleanName.length > 120) {
      return false;
    }

    try {
      const generation = getSessionGeneration();
      const saved = await updateProfile(cleanName);
      if (!isSessionCurrent(generation) || saved.email !== currentUser.email.trim().toLowerCase()) return false;
      const updatedUser = { ...currentUser, ...saved };
      if (!saveStoredProfile(updatedUser)) toast.warning("Đã lưu tên trên máy chủ. Trình duyệt chưa lưu được hồ sơ.");
      setCurrentUser(updatedUser);
      return true;
    } catch {
      return false;
    }
  };

  const handleSaveTopics = async (topics: string[]): Promise<boolean> => {
    const nextTopics = sanitizeCulturalTopics(topics);
    if (!currentUser) {
      return false;
    }

    try {
      const attempt = preferenceClock.start("topics");
      const confirmed = confirmedTopics(await replaceTopics(nextTopics), nextTopics);
      if (!attempt.current("topics") || !confirmed) return false;
      setSelectedTopics(confirmed);
      cacheConfirmedTopics(currentUser.email, confirmed);
      return true;
    } catch {
      return false;
    }
  };

  const themeQueue = useRef<{
    owner: number;
    confirmed: typeof themePreference;
    tail: Promise<void>;
  } | null>(null);
  const [savingThemeFor, setSavingThemeFor] = useState<number | null>(null);

  const handleChangeTheme = async (
    theme: typeof themePreference,
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const owner = getSessionGeneration();
    const attempt = preferenceClock.start("theme");
    const queue = themeQueue.current?.owner === owner
      ? themeQueue.current
      : { owner, confirmed: themePreference, tail: Promise.resolve() };
    themeQueue.current = queue;
    setSavingThemeFor(owner);
    setThemePreference(theme);

    const task = queue.tail.then(async () => {
      if (!attempt.current("theme")) return false;
      try {
        const saved = await updateSettings({ theme });
        if (!isSessionCurrent(owner)) return false;
        if (saved.theme !== theme) throw new Error("Unexpected theme");
        queue.confirmed = saved.theme;
        setUserSettings(prev => ({ ...prev, theme: saved.theme }));
        return attempt.current("theme");
      } catch {
        if (attempt.current("theme")) {
          setThemePreference(queue.confirmed);
          toast.warning("Chưa xác nhận được giao diện mới. Hãy kiểm tra kết nối và thử lại.");
        }
        return false;
      }
    });
    const tail = task.then(() => undefined, () => undefined);
    queue.tail = tail;
    try {
      return await task;
    } finally {
      if (themeQueue.current === queue && queue.tail === tail) {
        themeQueue.current = null;
        setSavingThemeFor(null);
      }
    }
  };

  const handleChangeNotifications = async (
    key: NotificationKey, enabled: boolean,
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const attempt = preferenceClock.start(key);
    try {
      const saved = await updateSettings({ [key]: enabled });
      if (!attempt.current(key) || saved[key] !== enabled) return false;
      setUserSettings(prev => ({ ...prev, [key]: enabled }));
      return true;
    } catch {
      return false;
    }
  };

  const handleToggleTheme = () => {
    const nextTheme = dark ? "light" : "dark";
    if (currentUser) {
      void handleChangeTheme(nextTheme);
    } else {
      setThemePreference(nextTheme);
    }
  };

  const commitCornerData = async (
    updated: UserCornerData,
    showErrorAlert = true,
  ): Promise<boolean> => {
    if (!currentUser) return false;

    const saved = await saveUserCornerData(currentUser.email, updated);

    if (!saved) {
      if (showErrorAlert) {
        toast.error(
          "Chưa lưu được thay đổi. Nội dung trên màn hình vẫn được giữ nguyên. Bạn hãy thử lại.",
        );
      }

      return false;
    }

    setUserCornerData(updated);
    return true;
  };

  const deleteCornerItem = async (
    kind: "signals" | "xam" | "wishes",
    id: string,
    remove: (id: string) => Promise<unknown>,
  ): Promise<boolean> => {
    const scope = cornerAccountScopeRef.current;
    const email = scope.email;

    if (!email) return false;

    const lockId = `${scope.version}:${kind}:${id}`;

    if (cornerDeleteLocksRef.current.has(lockId)) {
      return false;
    }

    if (favoriteLocksRef.current.has(lockId)) {
      toast.info(
        "Mục này đang cập nhật yêu thích. Bạn hãy chờ hoàn tất rồi xóa.",
      );
      return false;
    }

    cornerDeleteLocksRef.current.add(lockId);

    const isCurrentAccount = () => cornerAccountScopeRef.current === scope;

    try {
      try {
        await remove(id);
      } catch (error) {
        // Mục đã được xóa trước đó cũng được coi là hoàn tất.
        if (!(error instanceof ApiError && error.status === 404)) {
          throw error;
        }
      }

      if (!isCurrentAccount()) return false;

      

      // Dùng cùng hàng đợi với cập nhật yêu thích để tránh
      // hai thao tác ghi đè bộ nhớ đệm của nhau.
      const cacheWrite = favoriteCacheQueueRef.current.then(async () => {
        if (!isCurrentAccount()) return;

        const current = userCornerDataRef.current;

        const updated: UserCornerData = {
          ...current,
          [kind]: current[kind].filter((item) => item.id !== id),
        };

        setUserCornerData(updated);

        let cached = false;

        try {
          cached = await saveUserCornerData(email!, updated);
        } catch {
          cached = false;
        }

        if (!cached) {
          try {
            localStorage.removeItem(getUserCornerStorageKey(email!));
          } catch {
            if (isCurrentAccount()) {
              toast.warning(
                "Đã xóa trên máy chủ, nhưng chưa dọn được bộ nhớ đệm trên thiết bị.",
              );
            }
          }
        }
      });

      favoriteCacheQueueRef.current = cacheWrite.then(
        () => undefined,
        () => undefined,
      );

      await cacheWrite;

      if (!isCurrentAccount()) return false;

      if (kind === "signals") {
        if (openedSavedSignal?.id === id) {
          setOpenedSavedSignal(null);
        }

        if (pendingMoodCheckInId === id) {
          setPendingMoodCheckInId(null);

          activeResultIdempotencyKeyRef.current = crypto.randomUUID();

          try {
            localStorage.removeItem(
              getAccountScopedKey("tltl-current-checkin-id", email),
            );
          } catch {
            // Bản ghi trên máy chủ đã được xóa.
          }
        }
      }

      return true;
    } catch (error) {
      if (isCurrentAccount()) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Chưa xác nhận được việc xóa. Bạn hãy tải lại danh sách để kiểm tra.",
        );
      }

      return false;
    } finally {
      cornerDeleteLocksRef.current.delete(lockId);
    }
  };
  const handleDeleteSignal = (id: string) =>
    deleteCornerItem("signals", id, deleteSavedSignal);
  const handleDeleteXam = (id: string) =>
    deleteCornerItem("xam", id, deleteSavedXam);
  const handleDeleteWish = (id: string) =>
    deleteCornerItem("wishes", id, deleteSavedWish);

  const handleToggleFavorite = async (
    kind: "signals" | "xam" | "wishes",
    id: string,
  ) => {
    const scope = cornerAccountScopeRef.current;
    const email = scope.email;

    if (!email) return;

    const lockId = `${scope.version}:${kind}:${id}`;

    if (favoriteLocksRef.current.has(lockId)) return;

    // Không cập nhật yêu thích khi chính mục này đang bị xóa.
    if (cornerDeleteLocksRef.current.has(lockId)) return;

    const entry = userCornerDataRef.current[kind].find(
      (item) => item.id === id,
    );

    if (!entry) return;

    favoriteLocksRef.current.add(lockId);

    const isCurrentAccount = () => cornerAccountScopeRef.current === scope;

    try {
      const nextStarred = !entry.starred;

      const remoteItem =
        kind === "signals"
          ? await updateSavedSignal(id, nextStarred)
          : kind === "xam"
            ? await updateSavedXam(id, nextStarred)
            : await updateSavedWish(id, nextStarred);

      if (!isCurrentAccount()) return;

      

      const remoteStarred = remoteItem.starred;

      if (typeof remoteStarred !== "boolean") {
        throw new Error(
          "Máy chủ chưa trả về trạng thái yêu thích hợp lệ. Bạn hãy tải lại danh sách để kiểm tra.",
        );
      }

      const cacheWrite = favoriteCacheQueueRef.current.then(async () => {
        if (!isCurrentAccount()) return;

        const current = userCornerDataRef.current;

        // Mục có thể đã bị xóa trong lúc chờ phản hồi.
        if (!current[kind].some((item) => item.id === id)) {
          return;
        }

        const updated: UserCornerData = {
          ...current,
          [kind]: current[kind].map((item) =>
            item.id === id ? { ...item, starred: remoteStarred } : item,
          ),
        };

        setUserCornerData(updated);

        let cached = false;

        try {
          cached = await saveUserCornerData(email!, updated);
        } catch {
          cached = false;
        }

        if (!cached) {
          // Tránh giữ cache cũ trái với trạng thái máy chủ.
          try {
            localStorage.removeItem(getUserCornerStorageKey(email!));
          } catch {
            // Không đổi kết quả đã được máy chủ xác nhận.
          }

          if (isCurrentAccount()) {
            toast.info(
              "Đã cập nhật yêu thích trên máy chủ, nhưng chưa lưu được bộ nhớ đệm trên thiết bị.",
            );
          }
        }
      });

      favoriteCacheQueueRef.current = cacheWrite.then(
        () => undefined,
        () => undefined,
      );

      await cacheWrite;
    } catch (error) {
      if (isCurrentAccount()) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Chưa xác nhận được thay đổi yêu thích. Bạn hãy tải lại danh sách để kiểm tra.",
        );
      }
    } finally {
      favoriteLocksRef.current.delete(lockId);
    }
  };

  const handleToggleStarSignal = (id: string) => {
    return handleToggleFavorite("signals", id);
  };

  const handleToggleStarXam = (id: string) => {
    return handleToggleFavorite("xam", id);
  };

  const handleToggleStarWish = (id: string) => {
    return handleToggleFavorite("wishes", id);
  };

  const handleSavePrivateWish = async (
    content: string,
    category: string,
    requestId: string = crypto.randomUUID(),
    signal?: AbortSignal,
  ): Promise<boolean> => {
    const cleanContent = content.trim();

    if (!cleanContent || cleanContent.length > 1000) {
      return false;
    }

    const scope = cornerAccountScopeRef.current;
    const email = scope.email;
    const createdAt = Date.now();

    if (!email) {
      const newWish: SavedWishItem = {
        id: requestId,
        category,
        content: cleanContent,
        createdAt,
        date: new Date(createdAt).toLocaleDateString("vi-VN"),
        sealed: true,
        starred: false,
      };

      setPendingSave({
        type: "wish",
        item: newWish,
      });

      navigateTo("login");
      return false;
    }

    const wishGeneration = getSessionGeneration();
    const isCurrentAccount = () => cornerAccountScopeRef.current === scope &&
      isSessionCurrent(wishGeneration);

    let remoteWish: SavedWishItem;

    try {
      const response = await saveWish(cleanContent, category, requestId, signal);
      if (!isCurrentAccount()) return false;
      remoteWish = confirmedWish(response, requestId, cleanContent, category);
    } catch (error) {
      if (isCurrentAccount()) {
        toast.error(
          signal?.aborted ? "Chờ xác nhận quá lâu. Hãy kiểm tra Góc của tôi trước khi thử lại."
            : error instanceof Error ? error.message
            : "Chưa xác nhận được việc lưu lời gửi gắm.",
        );
      }

      return false;
    }

    if (!isCurrentAccount()) return false;

    

    // Dùng cùng hàng đợi với xóa và yêu thích.
    const cacheWrite = favoriteCacheQueueRef.current.then(async () => {
      if (!isCurrentAccount()) return;

      const current = userCornerDataRef.current;

      const updated: UserCornerData = {
        ...current,
        wishes: [
          remoteWish,
          ...current.wishes.filter((item) => item.id !== remoteWish.id),
        ],
      };

      setUserCornerData(updated);

      let cached = false;

      try {
        cached = await saveUserCornerData(email!, updated);
      } catch {
        cached = false;
      }

      if (!cached) {
        try {
          localStorage.removeItem(getUserCornerStorageKey(email!));
        } catch {
          // BE đã xác nhận lưu.
        }

        if (isCurrentAccount()) {
          toast.info(
            "Đã lưu trên máy chủ, nhưng chưa lưu được bộ nhớ đệm trên thiết bị.",
          );
        }
      }
    });

    favoriteCacheQueueRef.current = cacheWrite.then(
      () => undefined,
      () => undefined,
    );

    await cacheWrite;

    return isCurrentAccount();
  };

  const handleSaveDayToCalendar = async (dayData: {
    title: string;
    day: number;
    month: number;
    year: number;
    note?: string;
  }): Promise<boolean | "remote" | "conflict"> => {
    try {
      const cleanNote = dayData.note?.trim() || "";
      const currentList = loadCalendarPersonalNotes(currentUser?.email);

      const existing = currentList.find(
        (note) =>
          note.title === dayData.title &&
          note.day === dayData.day &&
          note.month === dayData.month &&
          note.year === dayData.year,
      );
      if (existing && !currentUser) {
        const existingRecord = existing as typeof existing & { note?: string };
        const existingNote =
          existingRecord.note ??
          (existing.shortDesc === "Ngày dự định do bạn chọn."
            ? ""
            : existing.shortDesc);
        return existingNote === cleanNote ? true : "conflict";
      }

      const lunarInfo = getReliableLunarDate(
        dayData.day,
        dayData.month,
        dayData.year,
      );

      const newNote = {
        id: crypto.randomUUID(),
        title: dayData.title,
        typeLabel: "Ghi chú cá nhân",
        region: "Cá nhân",
        shortDesc: cleanNote || "Ngày dự định do bạn chọn.",
        lunarDate: lunarInfo
          ? `Ngày ${lunarInfo.lunarDay}/${lunarInfo.lunarMonth} âm lịch (${lunarInfo.canChiYear})`
          : "Chưa có thông tin âm lịch",
        day: dayData.day,
        month: dayData.month,
        year: dayData.year,
        type: "personal" as const,
        ...(cleanNote ? { note: cleanNote } : {}),
      };

      const savedNote = currentUser
        ? await saveCalendarNote({
            title: dayData.title,
            day: dayData.day,
            month: dayData.month,
            year: dayData.year,
            ...(cleanNote ? { note: cleanNote } : {}),
          })
        : newNote;
      if (currentUser) {
        if (
          !savedNote?.id ||
          savedNote.title !== dayData.title ||
          savedNote.day !== dayData.day ||
          savedNote.month !== dayData.month ||
          savedNote.year !== dayData.year
        ) {
          return false;
        }
        if (cornerAccountScopeRef.current.version !== wishOwner) return "remote";
      }
      const latest = loadCalendarPersonalNotes(currentUser?.email);
      const cachedNote = currentUser
        ? {
            ...savedNote,
            lunarDate: savedNote.lunarDate || newNote.lunarDate,
            shortDesc: savedNote.shortDesc || newNote.shortDesc,
            synced: true,
          }
        : savedNote;
      const nextList = [
        cachedNote,
        ...latest.filter((note) => note.id !== savedNote.id),
      ];
      const cached = saveCalendarPersonalNotes(currentUser?.email, nextList);
      return cached || (currentUser ? "remote" : false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        return "conflict";
      }
      return false;
    }
  };

  const currentDateLabel = new Date().toLocaleDateString("vi-VN");

  const isCurrentSignalSaved = Boolean(
    publishedSignal &&
    currentUser &&
    userCornerData.signals.some((entry) =>
      isSameSavedReflection(entry, {
        signalId: publishedSignal.id,
        date: currentDateLabel,
        journal: journalText,
      }),
    ),
  );

  const cornerHasCurrentResult =
    cornerLoadState.email === (currentUser?.email ?? null);

  const cornerReady =
    sessionResolved &&
    cornerHasCurrentResult &&
    cornerLoadState.status === "ready";

  const savedToday = screen === "today" && currentUser && cornerReady &&
    isCheckedIn && !publishedSignal && pendingMoodCheckInId && currentSignalId
    ? userCornerData.signals.find(entry =>
        entry.id === pendingMoodCheckInId &&
        entry.signalId === currentSignalId &&
        entry.contentStatus === "available" &&
        typeof entry.createdAt === "number" &&
        new Date(entry.createdAt).toDateString() === recordedDay &&
        entry.mood === selectedMood &&
        entry.signalSnapshot?.id === currentSignalId &&
        entry.signalSnapshot.mood === selectedMood &&
        entry.signalSnapshot.poem && entry.signalSnapshot.action)
    : undefined;

  const cornerFailed =
    sessionResolved &&
    cornerHasCurrentResult &&
    cornerLoadState.status === "error";

  const sidebarArea = [
    "account",
    "mood-journey",
    "notifications",
    "settings",
    "membership",
  ].includes(screen)
    ? "account"
    : [
          "culture",
          "culture-detail",
          "culture-map",
          "region-culture",
          "chau-van",
          "sea-prayer",
          "southern-culture",
          "rituals",
          "ritual-detail",
          "calendar",
          "calendar-detail",
          "good-days",
        ].includes(screen)
      ? "discover"
      : [
            "experience",
            "zen",
            "wish",
            "gratitude",
            "xinxam",
            "xinkeo",
            "sanctuary",
            "ancestor-altar",
            "horoscope",
            "astrology",
          ].includes(screen)
        ? "experience"
        : null;

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("tltl_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });

  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("tltl_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  }, []);

  if (!sessionResolved && (initialUser || restoreFailed || restoreAttempt > 0)) {
    return (
      <main className={`app-shell ${dark ? "dark" : ""} grid min-h-dvh place-items-center p-5`}>
        <section className="mx-auto my-auto w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-center text-ink shadow-sm">
          <p className="mb-3 font-display text-accent">Tin Lắm Tâm Linh</p>
          {restoreFailed ? (
            <>
              <h1 role="alert" className="font-display text-2xl font-semibold">Chưa thể xác nhận phiên đăng nhập</h1>
              <p className="my-4 text-sm leading-relaxed text-muted">
                Hãy kiểm tra kết nối và thử lại. Nếu máy chủ đang bận, bạn có thể thử lại sau ít phút.
              </p>
              <button type="button" onClick={retryRestore}
                className="min-h-11 rounded-xl bg-[#8f202b] px-6 py-3 font-semibold text-white focus-visible:outline-offset-4">
                Thử lại
              </button>
            </>
          ) : (
            <p role="status">Đang kiểm tra phiên đăng nhập…</p>
          )}
        </section>
      </main>
    );
  }

  return (
    <div
      className={`app-shell ${dark ? "dark" : ""} ${["login", "register", "forgot", "reset-password"].includes(screen) ? "lg:h-screen lg:max-h-screen lg:overflow-hidden" : ""}`}
    >
      <a href="#main-content" className="skip-to-content">
        Chuyển đến nội dung chính
      </a>
      {/* Universal Header - ẩn trên các màn Auth (login, register, forgot, reset-password) */}
      {!isLoginImmersive && !["login", "register", "forgot", "reset-password"].includes(screen) && (
        <AppHeader
          inboxKey={sessionResolved && currentUser?.id ? currentUser.id+":"+getSessionGeneration() : undefined}
          currentScreen={screen}
          onNavigate={navigateTo}
          dark={dark}
          onToggleDark={handleToggleTheme}
          onLoginClick={() => navigateTo("login")}
          onRegisterClick={() => navigateTo("register")}
          user={displayUser}
          onLogout={handleRequestLogout}
        />
      )}
      <NetworkStatusBanner />

      {/* Screen Router */}
      <div
        id="main-content"
        className={`app-screen-outlet ${["login", "register", "forgot", "reset-password"].includes(screen) ? "flex-1 min-h-0 lg:overflow-hidden" : ""}`}
      >
        <div
          className={
            sidebarArea
              ? `app-area-layout ${isSidebarCollapsed ? "app-area-layout--collapsed" : ""}`
              : undefined
          }
        >
          {sidebarArea && (
            <AppSectionSidebar
              area={sidebarArea}
              currentScreen={screen}
              onNavigate={navigateTo}
              user={displayUser}
              isCollapsed={isSidebarCollapsed}
              onToggleCollapse={toggleSidebar}
            />
          )}
          <div className={sidebarArea ? "app-area-layout__content" : undefined}>
            <Suspense fallback={<PageSkeleton />}>
              <ScreenFocus key={screen}>
                {screen === "about" && <AboutScreen onNavigate={navigateTo} />}

                {screen === "today" && (
                  <TodayScreen
                    guestHome={!currentUser}
                    accountId={currentUser?.id}
                    memberName={currentUser?.name}
                    currentUserEmail={currentUser?.email}
                    onOpenFullCalendar={() => navigateTo("calendar")}
                    signal={publishedSignal ?? savedToday?.signalSnapshot}
                    savedMessage={Boolean(savedToday)}
                    isCheckedIn={isCheckedIn}
                    checkInDay={recordedDay ?? undefined}
                    mood={selectedMood}
                    isActionDone={savedToday?.actionDone ?? isActionDone}
                    onSelectMoodClick={() => navigateTo("mood")}
                    onViewSignalDetails={() =>
                      savedToday ? handleOpenSavedSignal(savedToday.id) : publishedSignal
                        ? navigateTo("result", publishedSignal.id)
                        : navigateTo("mood")
                    }
                    selectedTopics={selectedTopics}
                    onGoToCulture={() => navigateTo("culture")}
                    onGoToExperience={() => navigateTo("experience")}
                    onGoToZen={() => navigateTo("zen")}
                    onGoToXinXam={() => navigateTo("xinxam")}
                    onGoToXinKeo={() => navigateTo("xinkeo")}
                    onGoToAncestorAltar={() => navigateTo("ancestor-altar")}
                    onGoToAstrology={() => navigateTo("astrology")}
                    onGoToMembership={() => navigateTo("membership")}
                    onGoToRituals={() => navigateTo("rituals")}
                    onGoToReminders={() => navigateTo("notifications")}
                    onGoToGratitude={() => navigateTo("gratitude")}
                    onGoToCultureMap={() => navigateTo("culture-map")}
                    onGoToAbout={() => navigateTo("about")}
                    onOpenArticle={(articleId) => navigateTo("culture-detail", articleId)}
                    onOpenRitual={(ritualId) => navigateTo("ritual-detail", ritualId)}
                    onOpenCalendarEvent={(eventId) => navigateTo("calendar-detail", eventId)}
                    onRegister={() => navigateTo("register")}
                    onLogin={() => navigateTo("login")}
                  />
                )}

                {screen === "mood" && (
                  <MoodCheckInScreen
                    selectedMood={selectedMood}
                    onSelectMood={setSelectedMood}
                    journalText={journalText}
                    onChangeJournal={setJournalText}
                    onBackToToday={() => navigateTo("today")}
                    onSubmit={handleSubmitMood}
                    isSubmitting={isMoodSubmitting}
                    isLoggedIn={Boolean(currentUser)}
                    contextKey={selectedContextKey}
                    onChangeContext={setSelectedContextKey}
                  />
                )}

                {screen === "loading" && (
                  <SignalLoadingScreen
                    requestNotice={moodRequestNotice}
                    onFinishLoading={handleFinishLoading}
                    onCancel={handleCancelMoodLoading}
                  />
                )}

                {screen === "result" && !savedRecordId && publishedSignal && (
                  <SignalResultScreen
                    journalText={journalText}
                    requestNotice={moodRequestNotice || undefined}
                    isLoggedIn={Boolean(currentUser)}
                    mood={selectedMood}
                    signal={publishedSignal}
                    isActionDone={isActionDone}
                    onToggleAction={handleToggleAction}
                    onGoToCompletion={() => navigateTo("saved")}
                    onSaveToAccount={handleSaveResult}
                    onRefreshSignal={handleRefreshSignal}
                    savePhase={currentSavePhase}
                    onGoToDiary={() => navigateTo("account")}
                    isSaved={isCurrentSignalSaved}
                    onChangeContext={(contextKey) =>
                      void handleChangeSignalContext(contextKey)
                    }
                    onOpenCultureArticle={(articleId) =>
                      navigateTo("culture-detail", articleId)
                    }
                  />
                )}

                {screen === "result" && !savedRecordId && !publishedSignal && (
                  <div
                    className="page-container max-w-3xl py-12 text-center"
                    role="status"
                  >
                    <h1 className="font-display text-2xl font-bold text-ink">
                      Chưa có gợi mở đã xuất bản
                    </h1>
                    <p className="mt-3 text-sm leading-relaxed text-muted">
                      Nội dung này không còn trong thư viện hiện hành hoặc chưa
                      tải được từ máy chủ.
                    </p>
                    <button
                      type="button"
                      className="mt-5 rounded-xl bg-action px-5 py-3 text-sm font-semibold text-on-action hover:bg-action-hover"
                      onClick={() => navigateTo("mood")}
                    >
                      Gửi check-in mới
                    </button>
                  </div>
                )}

                {screen === "result" && savedRecordId && savedRecordNotice && (
                  <div
                    className="page-container max-w-3xl py-12 text-center"
                    role="status"
                  >
                    <h1 className="font-display text-2xl font-bold text-ink">
                      Bản kết quả đã lưu
                    </h1>
                    <p className="mt-3 text-sm leading-relaxed text-muted">
                      {savedRecordNotice}
                    </p>
                    {savedRecordNotice !==
                      "Đang tải bản ghi đã lưu từ máy chủ…" && (
                      <button
                        type="button"
                        className="mt-5 rounded-xl bg-action px-5 py-3 text-sm font-semibold text-on-action hover:bg-action-hover"
                        onClick={handleCloseSavedSignal}
                      >
                        Quay lại
                      </button>
                    )}
                  </div>
                )}

                {screen === "experience" && (
                  <ExperienceScreen
                    accountId={currentUser?.id}
                    savedWishCount={userCornerData.wishes.length}
                    savedXamCount={userCornerData.xam.length}
                    onGoToXinXam={() => navigateTo("xinxam")}
                    onGoToWish={() => navigateTo("wish")}
                    onGoToZen={() => navigateTo("zen")}
                    onGoToGratitude={() => navigateTo("gratitude")}
                    onGoToXinKeo={() => navigateTo("xinkeo")}
                    onGoToHoroscope={() => navigateTo("horoscope")}
                    onGoToAstrology={() => navigateTo("astrology")}
                    onGoToAncestorAltar={() => navigateTo("ancestor-altar")}
                    onGoToMembership={() => navigateTo("membership")}
                    onGoToCulture={() => navigateTo("culture")}
                  />
                )}

                {(screen === "ancestor-altar" || screen === "sanctuary") && (
                  <AncestorAltarScreen
                    key={currentUser?.email ?? "guest"}
                    currentUserEmail={currentUser?.email}
                    onBack={() => navigateTo("experience")}
                    onGoToMembership={() => navigateTo("membership")}
                    onGoToDiary={() => navigateTo("account")}
                    savedTributes={userCornerData.wishes}
                    isLoggedIn={Boolean(currentUser)}
                    initialContent={tributeDraft?.text ?? pendingTribute?.content ?? ""}
                    initialCodes={tributeDraft?.codes}
                    initialRequestId={tributeDraft?.requestId ?? pendingTribute?.id}
                    onDraftChange={rememberTribute}
                    pendingSaveResult={pendingTributeSave}
                    onSaveTribute={(text, requestId) => {
                      const generation = getSessionGeneration();
                      const running = tributeFlight.current;
                      if (running && running.owner === wishOwner && running.generation === generation &&
                          running.id === requestId) return running.promise;
                      const controller = new AbortController();
                      const timeout = window.setTimeout(() => controller.abort(), 20_000);
                      const promise = handleSavePrivateWish(text, "Tri ân gia tiên", requestId, controller.signal)
                        .then(saved => {
                          if (!isSessionCurrent(generation) || cornerAccountScopeRef.current.version !== wishOwner) {
                            return false;
                          }
                          if (saved) setAncestorDraft(old =>
                            old?.owner === wishOwner && old.requestId === requestId ? null : old);
                          return saved;
                        })
                        .finally(() => {
                          window.clearTimeout(timeout);
                          if (tributeFlight.current?.promise === promise) tributeFlight.current = null;
                        });
                      tributeFlight.current = { owner: wishOwner, generation, id: requestId, promise };
                      return promise;
                    }}
                  />
                )}

                {screen === "culture" && (
                  <CultureScreen
                    onSelectArticle={(id) => {
                      setSelectedArticleId(id);
                      navigateTo("culture-detail", id);
                    }}
                    onGoToHome={() => navigateTo("today")}
                    onGoToCultureMap={() => navigateTo("culture-map")}
                  />
                )}

                {screen === "culture-map" && (
                  <CulturalMapScreen
                    onBackToCulture={() => navigateTo("culture")}
                    onSelectRegion={(region) => {
                      navigateTo(
                        "region-culture",
                        undefined,
                        undefined,
                        region,
                      );
                    }}
                  />
                )}

                {screen === "region-culture" && (
                  <RegionCultureScreen
                    region={selectedCultureRegion}
                    onBack={() => navigateTo("culture-map")}
                    onSelectArticle={(id) => {
                      setSelectedArticleId(id);
                      navigateTo("culture-detail", id);
                    }}
                    onGoToExperience={() => navigateTo("experience")}
                    onGoToRegionalExperience={(kind) => navigateTo(kind)}
                  />
                )}

                {(screen === "chau-van" ||
                  screen === "sea-prayer" ||
                  screen === "southern-culture") && (
                  <RegionalExperienceScreen
                    key={screen + ":" + wishOwner}
                    drafts={regionalDrafts}
                    currentUserEmail={displayUser?.email}
                    isLoggedIn={Boolean(currentUser)}
                    kind={screen as RegionalExperienceKind}
                    onNavigateRegion={(targetKind) => navigateTo(targetKind)}
                    onBack={() => {
                      const region: CultureRegionSlug =
                        screen === "chau-van"
                          ? "north"
                          : screen === "sea-prayer"
                            ? "central"
                            : "south";

                      navigateTo(
                        "region-culture",
                        undefined,
                        undefined,
                        region,
                      );
                    }}
                    onBackToCulture={() => navigateTo("culture")}
                    onGoToWish={() => navigateTo("wish")}
                    onGoToMembership={() => navigateTo("membership")}
                    onSaveToCorner={handleSavePrivateWish}
                    onGoToAccount={() => navigateTo("account")}
                    onGoToLogin={() => navigateTo("login")}
                    onSelectArticle={(id) => {
                      setSelectedArticleId(id);
                      navigateTo("culture-detail", id);
                    }}
                  />
                )}

                {screen === "culture-detail" && (
                  <CultureDetailScreen
                    articleId={selectedArticleId}
                    currentUserEmail={currentUser?.email}
                    onBackToCulture={() => navigateTo("culture")}
                    onGoToCultureMap={() => navigateTo("culture-map")}
                    onSelectRelatedArticle={(id) => {
                      setSelectedArticleId(id);
                      navigateTo("culture-detail", id);
                    }}
                    onGoToExperience={() => navigateTo("experience")}
                    onGoToRegionalExperience={(kind) => navigateTo(kind)}
                    onGoToRituals={() => navigateTo("rituals")}
                    onGoToMood={() => navigateTo("mood")}
                  />
                )}

                {screen === "xinxam" && (
                  <XinXamScreen
                    onGoToXinKeo={(drawId) => {
                      navigateTo("xinkeo", drawId);
                    }}
                    onBackToExperienceHome={() => navigateTo("experience")}
                    onGoToArticle={(articleId) => {
                      setSelectedArticleId(articleId);
                      navigateTo("culture-detail", articleId);
                    }}
                    onSaveToAccount={async (result) => {
                      const createdAt = Date.now();

                      const newXam: SavedXinXamItem = {
                        id: crypto.randomUUID(),
                        drawId: result.drawId,
                        resultToken: result.resultToken,
                        stickNumber: result.stickNumber,
                        fortuneType:
                          result.fortuneType || result.sealText || "Thượng Cát",
                        category: result.category || result.topic,
                        region: result.region,
                        quote: result.quote,
                        createdAt,
                        date: new Date(createdAt).toLocaleDateString("vi-VN"),
                        starred: false,
                      };

                      if (!currentUser) {
                        setPendingSave({
                          type: "xam",
                          item: newXam,
                          topic: result.topic,
                        });

                        navigateTo("login");
                        return false;
                      }

                      const drawId = result.drawId;
                      if (!drawId) return false;
                      const scope = cornerAccountScopeRef.current;
                      const generation = getSessionGeneration();
                      const version = xamClearVersion.current;
                      const current = () => isSessionCurrent(generation) &&
                        cornerAccountScopeRef.current === scope && version === xamClearVersion.current;
                      const email = currentUser.email;
                      return saveDrawOnce(
                        xamSaveLocks.current, JSON.stringify([generation, scope.version, version, drawId]),
                        drawId, current, () => saveXam(result),
                        async remote => {
                          const write = favoriteCacheQueueRef.current.then(async () => {
                            if (!current()) return;
                            const latest = userCornerDataRef.current;
                            const updated = { ...latest, xam: mergeSavedDraw(latest.xam, remote) };
                            setUserCornerData(updated);
                            let cached = false;
                            try { cached = await saveUserCornerData(email, updated); } catch {}
                            if (!cached && current()) {
                              try { localStorage.removeItem(getUserCornerStorageKey(email)); } catch {}
                              toast.warning("Đã lưu quẻ trên máy chủ. Chưa thể cập nhật bản lưu trên thiết bị.");
                            }
                          });
                          favoriteCacheQueueRef.current = write.catch(() => {});
                          await write;
                        },
                      );
                    }}
                    onGoToLogin={() => navigateTo("login")}
                    onGoToExplore={() => navigateTo("culture")}
                    onGoToWish={() => navigateTo("wish")}
                    onGoToDiary={() => navigateTo("account")}
                    onGoToMembership={() => navigateTo("membership")}
                    isLoggedIn={Boolean(currentUser)}
                    savedXamList={userCornerData.xam}
                  />
                )}

                {screen === "wish" && (
                  <WishScreen
                    key={JSON.stringify([wishOwner, currentUser?.id])}
                    lanternOwner={currentUser ? (currentUser.id ? "member:" + currentUser.id : null) : "guest"}
                    savedWishCount={userCornerData.wishes.length}
                    onGoToMembership={() => navigateTo("membership")}
                    onBackToExperience={() => navigateTo("experience")}
                    onGoToDiary={() => navigateTo("account")}
                    onGoToHome={() => navigateTo("today")}
                    onGoToExplore={() => navigateTo("culture")}
                    initialContent={resumedWish?.text ?? (pendingSave?.type === "wish" && !pendingTribute && !pendingGratitude
                      ? pendingSave.item.content : "")}
                    initialCategory={resumedWish?.topic ?? (pendingSave?.type === "wish" && !pendingTribute && !pendingGratitude
                      ? pendingSave.item.category : "Bình an")}
                    initialMode={resumedWish?.mode}
                    initialRequestId={resumedWish ? resumedWish.requestId :
                      pendingSave?.type === "wish" && !pendingTribute && !pendingGratitude ? pendingSave.item.id : undefined}
                    onDraftChange={rememberWish}
                    onSaveJournal={(text, topic, requestId) => {
                      const running = wishFlight.current;
                      if (running?.owner === wishOwner && running.id === requestId) {
                        return running.promise;
                      }
                      const promise = handleSavePrivateWish(text, topic, requestId)
                        .then(saved => {
                          const draft = wishDraft.current;
                          if (saved && draft?.owner === wishOwner && draft.requestId === requestId &&
                              draft.mode === "journal") wishDraft.current = null;
                          return saved;
                        })
                        .finally(() => {
                          if (wishFlight.current?.promise === promise) wishFlight.current = null;
                        });
                      wishFlight.current = { owner: wishOwner, id: requestId, promise };
                      return promise;
                    }}
                    isLoggedIn={Boolean(currentUser)}
                    currentUserEmail={currentUser?.email}
                  />
                )}

                {screen === "rituals" && (
                  <RitualGuideScreen
                    currentUserEmail={displayUser?.email}
                    onSelectRitual={(id) => {
                      setSelectedRitualId(id);
                      navigateTo("ritual-detail", id);
                    }}
                    onGoToCulture={() => navigateTo("culture")}
                    onGoToCalendar={() => navigateTo("calendar")}
                    onGoToAncestorAltar={() => navigateTo("ancestor-altar")}
                  />
                )}

                {screen === "ritual-detail" && (
                  <RitualDetailScreen
                    currentUserEmail={currentUser?.email}
                    ritualId={selectedRitualId}
                    onBackToRitualList={() => navigateTo("rituals")}
                    onSelectRelatedRitual={(id) => {
                      setSelectedRitualId(id);
                      navigateTo("ritual-detail", id);
                    }}
                    onGoToExperience={() => navigateTo("experience")}
                    onGoToRegionalExperience={(kind) => navigateTo(kind)}
                    onGoToAncestorAltar={() => navigateTo("ancestor-altar")}
                    onGoToGoodDay={() => navigateTo("good-days")}
                    onGoToZen={() => navigateTo("zen")}
                  />
                )}

                {screen === "zen" && (
                  <ZenScreen
                    currentUserEmail={currentUser?.email}
                    onBackToExperience={() => navigateTo("experience")}
                    onGoToHome={() => navigateTo("today")}
                    onGoToMood={() => navigateTo("mood")}
                  />
                )}

                {screen === "calendar" && (
                  <CulturalCalendarScreen
                    key={currentUser?.email || "guest"}
                    currentUserEmail={currentUser?.email}
                    onSelectEvent={(eventId) => {
                      setSelectedCalendarEventId(eventId);
                      navigateTo("calendar-detail", eventId);
                    }}
                    onGoToCulture={() => navigateTo("culture")}
                    onGoToHome={() => navigateTo("today")}
                    onGoToGoodDays={() => navigateTo("good-days")}
                    onGoToRituals={() => navigateTo("rituals")}
                    onGoToLogin={() => navigateTo("login")}
                  />
                )}

                {screen === "calendar-detail" && (
                  <EventDetailScreen
                    eventId={selectedCalendarEventId}
                    currentUserEmail={currentUser?.email}
                    onBackToCalendar={() => navigateTo("calendar")}
                    onGoToRituals={() => navigateTo("rituals")}
                    onGoToExplore={() => navigateTo("culture")}
                    onGoToHome={() => navigateTo("today")}
                  />
                )}

                {screen === "gratitude" && (
                  <GratitudeScreen
                    key={JSON.stringify([wishOwner, currentUser?.id])}
                    onBackToExperience={() => navigateTo("experience")}
                    onBackToHome={() => navigateTo("today")}
                    onGoToDiary={() => navigateTo("account")}
                    onGoToAncestorAltar={() => navigateTo("ancestor-altar")}
                    onGoToCulture={() => navigateTo("culture")}
                    user={currentUser}
                    savedGratitudeCount={
                      userCornerData.wishes.filter(
                        (item) => item.category === "Tri ân & Tưởng niệm",
                      ).length
                    }
                    initialContent={
                      resumedGratitude?.text ??
                      (pendingGratitude ? pendingGratitude.content : "")
                    }
                    initialSaveMode={
                      resumedGratitude
                        ? resumedGratitude.saveMode
                        : Boolean(pendingGratitude)
                    }
                    initialRequestId={
                      resumedGratitude
                        ? resumedGratitude.requestId
                        : pendingGratitude?.id
                    }
                    onDraftChange={rememberGratitude}
                    onSaveGratitude={(text, requestId) => {
                      const running = gratitudeFlight.current;
                      if (running?.owner === wishOwner && running.id === requestId) {
                        return running.promise;
                      }
                      const promise = handleSavePrivateWish(
                        text,
                        "Tri ân & Tưởng niệm",
                        requestId,
                      )
                        .then((saved) => {
                          const draft = gratitudeDraft.current;
                          if (
                            saved &&
                            draft?.owner === wishOwner &&
                            draft.requestId === requestId &&
                            draft.saveMode
                          ) {
                            gratitudeDraft.current = null;
                          }
                          return saved;
                        })
                        .finally(() => {
                          if (gratitudeFlight.current?.promise === promise) {
                            gratitudeFlight.current = null;
                          }
                        });
                      gratitudeFlight.current = {
                        owner: wishOwner,
                        id: requestId,
                        promise,
                      };
                      return promise;
                    }}
                  />
                )}

                {screen === "forgot" && (
                  <ForgotPasswordScreen
                    onBackToLogin={() => navigateTo("login")}
                  />
                )}

                {screen === "reset-password" && (
                  <ResetPasswordScreen
                    onBackToLogin={() => navigateTo("login")}
                  />
                )}

                {screen === "login" && (
                  <LoginScreen
                    onBack={() => {
                      if (pendingSave?.type === "signal") {
                        navigateTo("result", pendingSave.item.signalId);
                      } else if (pendingSave?.type === "xam") {
                        navigateTo("xinxam");
                      } else if (pendingSave?.type === "wish") {
                        if (pendingTribute) {
                          navigateTo("ancestor-altar");
                        } else if (pendingSave.item.category === "Tri ân & Tưởng niệm") {
                          navigateTo("gratitude");
                        } else {
                          navigateTo("wish");
                        }
                      } else {
                        const candidate = returnScreenRef.current;
                        const backTarget =
                          candidate &&
                          !NON_RETURN_SCREENS.includes(candidate) &&
                          !AUTH_PROTECTED_SCREENS.includes(candidate) &&
                          !(candidate === "result" && savedRecordId)
                            ? candidate
                            : "today";
                        returnScreenRef.current = null;
                        navigateTo(backTarget);
                      }
                    }}
                    onSuccess={handleAuthenticated}
                    onGoToRegister={() => navigateTo("register")}
                    onGoToForgotPassword={() => navigateTo("forgot")}
                    onImmersiveChange={setIsLoginImmersive}
                    pendingSignalMood={
                      pendingSave?.type === "signal"
                        ? `Tín hiệu "${pendingSave.item.mood}"`
                        : pendingSave?.type === "xam"
                          ? `Thẻ xăm số ${pendingSave.item.stickNumber} (${pendingSave.item.fortuneType})`
                          : pendingSave?.type === "wish"
                            ? `Điều ước ${pendingSave.item.category}`
                            : undefined
                    }
                  />
                )}

                {screen === "register" && (
                  <RegisterScreen
                    onBack={() => navigateTo("login")}
                    onGoToLogin={() => navigateTo("login")}
                    pendingSignalMood={
                      pendingSave?.type === "signal"
                        ? `Tín hiệu "${pendingSave.item.mood}"`
                        : pendingSave?.type === "xam"
                          ? `Thẻ xăm số ${pendingSave.item.stickNumber} (${pendingSave.item.fortuneType})`
                          : pendingSave?.type === "wish"
                            ? `Điều ước ${pendingSave.item.category}`
                            : undefined
                    }
                  />
                )}

                {screen === "saved" && publishedSignal && (
                  <CompletionScreen
                    signal={publishedSignal}
                    isActionDone={isActionDone}
                    isLoggedIn={Boolean(currentUser)}
                    isSaved={isCurrentSignalSaved}
                    onGoToHome={() => navigateTo("today")}
                    onGoToAccount={() => navigateTo("account")}
                    onViewSignal={() =>
                      navigateTo("result", publishedSignal.id)
                    }
                    onSaveToAccount={handleSaveResult}
                  />
                )}

                {screen === "saved" && !publishedSignal && (
                  <div
                    className="page-container max-w-3xl py-12 text-center"
                    role="status"
                  >
                    <h1 className="font-display text-2xl font-bold text-ink">
                      Chưa có kết quả để lưu
                    </h1>
                    <p className="mt-3 text-sm leading-relaxed text-muted">
                      Hãy gửi check-in và nhận lời gợi mở đã xuất bản trước.
                    </p>
                    <button
                      type="button"
                      className="mt-5 rounded-xl bg-action px-5 py-3 text-sm font-semibold text-on-action hover:bg-action-hover"
                      onClick={() => navigateTo("mood")}
                    >
                      Gửi check-in
                    </button>
                  </div>
                )}

                {screen === "account" && sessionResolved && currentUser && guestIssue &&
                  guestIssue.email === currentUser.email && isSessionCurrent(guestIssue.generation) && (
                  <section className="page-container max-w-2xl py-5">
                    <div className="rounded-2xl border border-line bg-surface p-5 text-ink">
                      <h2 className="font-semibold">Quẻ số {guestIssue.item.stickNumber} · {guestIssue.topic}</h2>
                      <p role="status" className="my-3 text-sm">{guestIssue.message}</p>
                      <details><summary className="cursor-pointer py-3">Xem lại bài thơ</summary>
                        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{guestIssue.item.quote}</p>
                      </details>
                      <div className="flex flex-wrap gap-3">
                        {guestIssue.retry && <button type="button" onClick={retryGuest} disabled={guestIssue.busy}
                          className="min-h-11 rounded-xl bg-action px-4 text-on-action hover:bg-action-hover disabled:opacity-60">
                          {guestIssue.busy ? "Đang lưu…" : "Thử lưu lại"}
                        </button>}
                        <button type="button" disabled={guestIssue.busy} className="min-h-11 px-3"
                          onClick={()=>setGuestIssue(null)}>Bỏ qua</button>
                      </div>
                    </div>
                  </section>
                )}
                {screen === "account" &&
                  (!sessionResolved || (currentUser && !cornerReady)) && (
                    <div className="page-container max-w-2xl py-12 text-center">
                      {cornerFailed ? (
                        <div role="alert">
                          <h1 className="text-xl font-semibold text-ink">
                            Chưa tải được Góc của tôi
                          </h1>

                          <p className="mt-3 text-sm leading-relaxed text-muted">
                            Chưa lấy được đầy đủ dữ liệu từ máy chủ. Đây không
                            phải xác nhận rằng danh sách của bạn trống.
                          </p>

                          <button
                            type="button"
                            className="mt-5 min-h-11 rounded-xl bg-action px-5 py-3 text-sm font-semibold text-on-action hover:bg-action-hover"
                            onClick={() => {
                              setCornerLoadState({
                                email: currentUser?.email ?? null,
                                status: "loading",
                              });
                              setCornerReload((value) => value + 1);
                            }}
                          >
                            Thử tải lại
                          </button>
                        </div>
                      ) : (
                        <p role="status" className="text-sm text-muted">
                          Đang tải Góc của tôi…
                        </p>
                      )}
                    </div>
                  )}

                {screen === "account" &&
                  sessionResolved &&
                  currentUser && cornerReady && (
                    <AccountScreen
                      key={currentUser?.email ?? "guest"}
                      currentUser={displayUser}
                      savedSignals={userCornerData.signals}
                      savedXamList={userCornerData.xam}
                      savedWishList={userCornerData.wishes}
                      onDeleteSignal={handleDeleteSignal}
                      onDeleteXam={handleDeleteXam}
                      onDeleteWish={handleDeleteWish}
                      onToggleStarSignal={handleToggleStarSignal}
                      onToggleStarXam={handleToggleStarXam}
                      onToggleStarWish={handleToggleStarWish}
                      onGoToSignalResult={handleOpenSavedSignal}
                      onGoToXinXam={() => navigateTo("xinxam")}
                      onGoToWish={() => navigateTo("wish")}
                      onGoToMood={() => navigateTo("mood")}
                      onGoToHome={() => navigateTo("today")}
                      onOpenCultureArticle={(id) => {
                        setSelectedArticleId(id);
                        navigateTo("culture-detail", id);
                      }}
                      onOpenRitualDetail={(id) => {
                        setSelectedRitualId(id);
                        navigateTo("ritual-detail", id);
                      }}
                    />
                  )}

                {screen === "mood-journey" && (
                  <MoodJourneyScreen
                    key={JSON.stringify([currentUser?.id,getSessionGeneration()])}
                    savedSignals={userCornerData.signals}
                    isLoggedIn={Boolean(currentUser)}
                    onBack={() => navigateTo("account")}
                    onGoToMood={() => navigateTo("mood")}
                    onGoToSignalResult={handleOpenSavedSignal}
                    onGoToLogin={() => navigateTo("login")}
                    onToggleFavorite={(id) => handleToggleFavorite("signals", id)}
                    onDeleteSignal={handleDeleteSignal}
                  />
                )}

                {screen === "notifications" && (
                  <NotificationScreen
                    key={currentUser?.id || 'guest'}
                    lunarSync={lunarSync}
                    currentUserEmail={currentUser?.email}
                    onBack={() => navigateTo("account")}
                    onGoToCalendar={() => navigateTo("calendar")}
                    onGoToLogin={() => navigateTo("login")}
                    onGoToSettings={() => navigateTo("settings")}
                    onGoToGoodDays={() => navigateTo("good-days")}
                  />
                )}

                {screen === "xinkeo" && (
                  <XinKeoScreen
                    key={`${currentUser?.email || "guest"}:${xinKeoDrawId || "standalone"}`}
                    drawId={xinKeoDrawId}
                    onGoToLogin={() => navigateTo("login")}
                    onGoToMembership={() => navigateTo("membership")}
                    isLoggedIn={Boolean(currentUser)}
                    onBackToExperience={() => navigateTo("experience")}
                    onGoToCulture={() => navigateTo("culture")}
                    onGoToHome={() => navigateTo("today")}
                  />
                )}

                {screen === "good-days" && (
                  <GoodDayScreen
                    key={wishOwner}
                    currentUserEmail={currentUser?.email}
                    onGoToLogin={() => navigateTo("login")}
                    onBackToCulture={() => navigateTo("culture")}
                    onGoToHome={() => navigateTo("today")}
                    onGoToCalendar={() => navigateTo("calendar")}
                    onGoToRituals={() => navigateTo("rituals")}
                    onSaveDayToCalendar={handleSaveDayToCalendar}
                  />
                )}

                {screen === "horoscope" && (
                  <HoroscopeScreen
                    key={currentUser?.email ?? "guest"}
                    currentUserEmail={currentUser?.email}
                    onGoToLogin={() => navigateTo("login")}
                    onGoToMembership={() => navigateTo("membership")}
                    onBackToExperience={() => navigateTo("experience")}
                    onGoToCulture={() => navigateTo("culture")}
                    onGoToHome={() => navigateTo("today")}
                  />
                )}

                {screen === "astrology" && (
                  <AstrologyHubScreen
                    onBackToExperience={() => navigateTo("experience")}
                    onGoToHoroscope={() => navigateTo("horoscope")}
                  />
                )}

                {screen === "membership" && (
                  <MembershipScreen
                    currentUserEmail={currentUser?.email}
                    onBackToHome={() => navigateTo("today")}
                    onGoToAccount={() => navigateTo("account")}
                    onGoToExperience={() => navigateTo("experience")}
                    onGoToLogin={() => navigateTo("login")}
                  />
                )}

                {screen === "settings" && currentUser && (
                  <SettingsScreen
                    key={currentUser?.email}
                    onSecurityComplete={handleSecurityComplete}
                    onBackToAccount={() => navigateTo("account")}
                    onGoToHome={() => navigateTo("today")}
                    themePreference={themePreference}
                    savingTheme={savingThemeFor === getSessionGeneration()}
                    onChangeTheme={handleChangeTheme}
                    selectedTopics={selectedTopics}
                    onChangeTopics={handleSaveTopics}
                    userSettings={userSettings}
                    onChangeNotifications={handleChangeNotifications}
                    user={displayUser}
                    onUpdateProfile={handleUpdateProfile}
                    onLogout={handleRequestLogout}
                    onClearPersonalContent={async (localOnly) => {
                      if (!currentUser) return "failed";
                      const generation = getSessionGeneration();
                      if (!localOnly) {
                        try {
                          await apiRequest("/users/me/personal-content", { method: "DELETE" });
                        } catch {
                          return "failed";
                        }
                      }
                      if (!isSessionCurrent(generation)) return "failed";
                      setGuestIssue(null);
                      xamClearVersion.current++;
                      moodTurn.reset();
                      saveGuard.reset();
                      resultSaveKeyRef.current = null;
                      activeResultIdempotencyKeyRef.current = null;
                      setPendingMoodCheckInId(null);
                      if (!localOnly) {
                        setUserCornerData({ signals: [], xam: [], wishes: [] });
                        setOpenedSavedSignal(null);
                        setJournalText("");
                        setPendingSave(null);
                        setIsCheckedIn(false);
                      }
                      try {
                        const consentCleared = !currentUser.id || setProductAnalyticsConsent(false);
                        clearPersonalStorage(currentUser.email);
                        if (!consentCleared) return "local";
                        return "done";
                      } catch {
                        return "local";
                      }
                    }}
                    onDeleteAccount={async (payload) => {
                      if (!currentUser) return { ok: false, error: "Bạn chưa đăng nhập." };
                      const email = currentUser.email;
                      const deleteGeneration = getSessionGeneration();
                      try {
                        await apiRequest("/users/me", {
                          method: "DELETE",
                          body: JSON.stringify(payload),
                        });
                      } catch (err) {
                        return {
                          ok: false,
                          error:
                            err instanceof Error
                              ? err.message
                              : "Không thể xóa tài khoản lúc này.",
                        };
                      }
                      if (!isSessionCurrent(deleteGeneration)) {
                        return { ok: true };
                      }
                      try {
                        setProductAnalyticsConsent(false);
                        clearPersonalStorage(email);
                      } catch {
                        // Browser storage cleanup is best-effort after server deletion succeeds.
                      }
                      beginSessionTransition();
                      setAccessToken(null);
                      clearStoredUser();
                      window.dispatchEvent(new CustomEvent("tltl:local-session", { detail: "logout" }));
                      finishLogout(
                        { serverRevoked: true, pushDetached: true },
                        "Tài khoản và toàn bộ dữ liệu liên quan đã được xóa vĩnh viễn.",
                      );
                      const postGeneration = getSessionGeneration();
                      void import("./data/pushService")
                        .then((service) =>
                          isSessionCurrent(postGeneration)
                            ? service.detachDevicePushForLogout(true)
                            : true,
                        )
                        .catch(() => false);
                      return { ok: true };
                    }}
                  />
                )}
              </ScreenFocus>
            </Suspense>
          </div>
        </div>
      </div>

      {/* Universal Footer - Ẩn trên các màn Auth (login, register, forgot, reset-password) */}
      {!["login", "register", "forgot", "reset-password"].includes(screen) && (
        <AppFooter onNavigate={navigateTo} />
      )}

      <SavedSignalDialog
        entry={openedSavedSignal}
        onClose={handleCloseSavedSignal}
      />
      <LogoutConfirmDialog
        open={showLogoutConfirm}
        userName={currentUser?.name}
        onConfirm={handleConfirmLogout}
        onCancel={handleCancelLogout}
      />
      <ToastContainer />
    </div>
  );
}
