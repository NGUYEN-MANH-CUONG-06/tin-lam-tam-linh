import React, { Suspense, useEffect, useRef, useState } from "react";
import { UnverifiedImage } from "../components/UnverifiedImage";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Crown,
  ExternalLink,
  Feather,
  Flower2,
  Heart,
  Home,
  Lightbulb,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import "../styles/WishScreen.css";
import { SchoolSupportNotice } from "../components/SchoolSupportNotice";
import {
  WISH_RELEASE_SESSION_KEY,
  WISH_RELEASE_SCENE_VERSION,
  type ReleasedLanternWish,
} from "../data/wishReleaseSession";
import {
  loadRoyalLanternCount,
  useRoyalLantern,
} from "../data/inventoryService";
import {
  SAMPLE_WISHES,
  WISH_TOPICS,
  formatRoyalLanternBalance,
  getRoyalLanternRequestKey,
  getWishCompanionContent,
  type WishMode,
  type WishTopic,
} from "../data/wishScreenData";

export type { WishMode, WishTopic } from "../data/wishScreenData";

const SouthernRiverScene = React.lazy(() =>
  import("../components/SouthernRiverScene").then((module) => ({
    default: module.SouthernRiverScene,
  })),
);

interface RestoredLanternSession {
  wishes: ReleasedLanternWish[];
  label: string | null;
}

function clearLanternSession(): boolean {
  try {
    sessionStorage.removeItem(WISH_RELEASE_SESSION_KEY);
    return true;
  } catch {
    return false;
  }
}

function storeLanternSession(owner: string | null, wishes: ReleasedLanternWish[], label: string) {
  if (!owner) return clearLanternSession();
  try {
    sessionStorage.setItem(
      WISH_RELEASE_SESSION_KEY,
      JSON.stringify({
        owner,
        sceneVersion: WISH_RELEASE_SCENE_VERSION,
        wishes,
        label,
      }),
    );
    return true;
  } catch {
    clearLanternSession();
    return false;
  }
}

function readWishReleaseForCurrentRoute(owner: string | null): RestoredLanternSession {
  if (window.location.pathname.replace(/\/$/, "") !== "/wish") {
    return { wishes: [], label: null };
  }
  try {
    const saved = sessionStorage.getItem(WISH_RELEASE_SESSION_KEY);
    const parsed: unknown = saved ? JSON.parse(saved) : null;
    if (typeof parsed === "object" && parsed !== null) {
      const session = parsed as {
        sceneVersion?: unknown;
        owner?: unknown;
        wishes?: unknown;
        wish?: unknown;
        label?: unknown;
      };
      if (
        !owner ||
        session.owner !== owner ||
        session.sceneVersion !== WISH_RELEASE_SCENE_VERSION
      ) {
        sessionStorage.removeItem(WISH_RELEASE_SESSION_KEY);
        return { wishes: [], label: null };
      }
      const wishes = Array.isArray(session.wishes)
        ? session.wishes.flatMap((entry): ReleasedLanternWish[] => {
            if (typeof entry === "string" && entry.trim()) {
              return [{ text: entry, royal: false }];
            }
            if (typeof entry !== "object" || entry === null) return [];
            const record = entry as {
              text?: unknown;
              wish?: unknown;
              royal?: unknown;
            };
            const text =
              typeof record.text === "string" ? record.text : record.wish;
            return typeof text === "string" && text.trim()
              ? [{ text, royal: record.royal === true }]
              : [];
          })
        : typeof session.wish === "string" && session.wish.trim()
          ? [{ text: session.wish, royal: false }]
          : [];
      return {
        wishes,
        label: typeof session.label === "string" ? session.label : null,
      };
    }
  } catch {
    clearLanternSession();
  }
  return { wishes: [], label: null };
}

interface WishScreenProps {
  onBackToExperience: () => void;
  onGoToDiary: () => void;
  onGoToHome: () => void;
  onGoToExplore: () => void;
  onGoToMembership?: () => void;
  onSaveJournal?: (
    text: string,
    topic: WishTopic,
    requestId: string,
  ) => boolean | Promise<boolean>;
  isLoggedIn?: boolean;
  savedWishCount?: number;
  initialContent?: string;
  initialCategory?: string;
  initialMode?: WishMode;
  initialRequestId?: string;
  onDraftChange?: (content: string | null, category: WishTopic, mode: WishMode, requestId?: string) => void;
  currentUserEmail?: string;
  lanternOwner?: string | null;
}

const TOPIC_ICON_MAP: Record<WishTopic, React.ReactNode> = {
  "Bình an": <Feather className="h-3.5 w-3.5" aria-hidden="true" />,
  "Gia đạo": <Home className="h-3.5 w-3.5" aria-hidden="true" />,
  "Công danh": <Compass className="h-3.5 w-3.5" aria-hidden="true" />,
  "Tình duyên": <Heart className="h-3.5 w-3.5" aria-hidden="true" />,
};

class LanternSceneBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          role="status"
          className="flex min-h-80 flex-col items-center justify-center gap-3 p-6 text-center text-stone-200"
        >
          <p className="font-semibold">Chưa mở được cảnh hoa đăng.</p>
          <p className="max-w-md text-sm leading-relaxed">
            Bạn vẫn có thể đọc lời vừa viết ở phía trên. Nội dung chưa được lưu
            vào tài khoản. Bạn có thể viết lời khác hoặc trở về Trang chủ.
          </p>
        </div>
      );
    }

    return this.props.children;
  }
}

export const WishScreen: React.FC<WishScreenProps> = ({
  onBackToExperience,
  onGoToDiary,
  onGoToHome,
  onGoToExplore,
  onGoToMembership,
  onSaveJournal,
  isLoggedIn = false,
  savedWishCount = 0,
  initialContent = "",
  initialCategory = "Bình an",
  initialMode = "journal",
  initialRequestId,
  onDraftChange,
  currentUserEmail,
  lanternOwner = null,
}) => {
  // Keep the just-released lantern available when this tab reloads /wish.
  const [restoredLanternSession] = useState(() => readWishReleaseForCurrentRoute(lanternOwner));
  const [clearFailed, setClearFailed] = useState(false);

  useEffect(() => {
    return () => {
      if (window.location.pathname.replace(/\/$/, "") !== "/wish") {
        try {
          sessionStorage.removeItem(WISH_RELEASE_SESSION_KEY);
        } catch {
          // Ignore storage removal errors.
        }
      }
    };
  }, []);

  const [viewState, setViewState] = useState<"form" | "variantA" | "variantB">(
    !initialContent.trim() && restoredLanternSession.wishes.length > 0 ? "variantB" : "form",
  );

  const [content, setContent] = useState(initialContent);
  const [topic, setTopic] = useState<WishTopic>(
    () => WISH_TOPICS.find((value) => value === initialCategory) ?? "Bình an",
  );
  const [mode, setMode] = useState<WishMode>(initialMode);
  const [lanternStyle, setLanternStyle] = useState<"standard" | "royal">("standard");
  const [royalLanternCount, setRoyalLanternCount] = useState<number | null>(null);
  const [lastSavedWish, setLastSavedWish] = useState<{
    content: string;
    topic: WishTopic;
  } | null>(null);
  const [hasActuallySaved, setHasActuallySaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const wishInput = useRef<HTMLTextAreaElement>(null);
  const submitLockRef = useRef(false);
  const saveAttemptRef = useRef<{
    requestId: string;
    content: string;
    topic: WishTopic;
  } | null>(
    initialRequestId
      ? { requestId: initialRequestId, content: initialContent.trim(), topic }
      : null,
  );
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Đồng bộ số lượt Đèn Hoàng Gia thật từ BE (/inventory)
  useEffect(() => {
    if (!isLoggedIn || !currentUserEmail) {
      setRoyalLanternCount(null);
      return;
    }

    let active = true;
    const syncBalance = () => {
      void loadRoyalLanternCount()
        .then((count) => {
          if (active) setRoyalLanternCount(count);
        })
        .catch(() => {
          if (active) setRoyalLanternCount(null);
        });
    };

    syncBalance();
    window.addEventListener("tltl:commerce-updated", syncBalance);
    return () => {
      active = false;
      window.removeEventListener("tltl:commerce-updated", syncBalance);
    };
  }, [isLoggedIn, currentUserEmail]);

  const [pendingLanternWishes, setPendingLanternWishes] = useState(
    restoredLanternSession.wishes,
  );
  const pendingLanternWishesRef = useRef(restoredLanternSession.wishes);
  const [pendingLanternWishLabel, setPendingLanternWishLabel] = useState<string | null>(
    restoredLanternSession.label,
  );

  React.useLayoutEffect(() => {
    const keep = viewState === "form" && !hasActuallySaved && content.trim();
    const prior = saveAttemptRef.current;
    const same = prior && prior.content === content.trim() && prior.topic === topic;
    onDraftChange?.(keep ? content : null, topic, mode, same ? prior.requestId : undefined);
  }, [content, topic, mode, viewState, hasActuallySaved, onDraftChange]);

  const hasUnsentWish = viewState === "form" && !hasActuallySaved && Boolean(content.trim());

  useEffect(() => {
    if (!hasUnsentWish) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsentWish]);

  const leaveWishForm = () => {
    if (submitLockRef.current) return;
    if (
      hasUnsentWish &&
      !window.confirm(
        "Lời gửi gắm chưa được gửi. Bạn có muốn bỏ nội dung này và quay lại Trải nghiệm?",
      )
    ) {
      wishInput.current?.focus();
      return;
    }
    onDraftChange?.(null, topic, mode);
    onBackToExperience();
  };

  const clearWishText = () => {
    if (submitLockRef.current) return;
    if (
      !hasUnsentWish ||
      window.confirm("Xóa toàn bộ lời đang viết? Bạn không thể hoàn tác thao tác này.")
    ) {
      setContent("");
      setSaveError("");
    }
    wishInput.current?.focus();
  };

  const [showSample, setShowSample] = useState(false);
  const sample = SAMPLE_WISHES[topic];
  const withSample = content.trim()
    ? content + (content.endsWith("\n") ? "" : "\n") + sample
    : sample;
  const tooLong = withSample.length > 1000;
  const alreadyAdded = content.trimEnd().endsWith(sample);
  const resultTitle = useRef<HTMLHeadingElement>(null);
  const previousView = useRef(viewState);

  useEffect(() => {
    if (previousView.current === viewState) return;
    previousView.current = viewState;
    if (viewState === "form") {
      setShowSample(false);
      wishInput.current?.focus();
    } else {
      resultTitle.current?.focus({ preventScroll: true });
    }
  }, [viewState]);

  const handleApplySample = () => {
    if (submitLockRef.current || tooLong || alreadyAdded) return;
    setContent(withSample);
    setShowSample(false);
    setSaveError("");
    wishInput.current?.focus();
  };

  const handleWriteAnother = () => {
    if (isSubmitting) return;
    submitLockRef.current = false;
    saveAttemptRef.current = null;

    setContent("");
    setHasActuallySaved(false);
    setLastSavedWish(null);
    setSaveError("");
    setViewState("form");

    window.scrollTo({
      top: 0,
      behavior: "auto",
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitLockRef.current) return;
    setSaveError("");

    const cleanContent = content.trim();
    if (!cleanContent) {
      setSaveError("Bạn hãy viết lời gửi gắm trước khi tiếp tục.");
      return;
    }
    if (cleanContent.length > 1000) {
      setSaveError("Lời gửi gắm tối đa 1000 ký tự.");
      return;
    }

    if (mode === "ephemeral") {
      if (lanternStyle === "standard") {
        const nextWishes = [
          ...pendingLanternWishesRef.current,
          { text: cleanContent, royal: false },
        ];
        storeLanternSession(lanternOwner, nextWishes, topic);
        pendingLanternWishesRef.current = nextWishes;
        setPendingLanternWishes(nextWishes);
        setPendingLanternWishLabel(topic);
        setContent("");
        setHasActuallySaved(false);
        submitLockRef.current = false;
        setViewState("variantB");
        window.scrollTo({ top: 0, behavior: "auto" });
        return;
      }

      if (!isLoggedIn || !currentUserEmail) {
        setSaveError(
          "Hãy đăng nhập để dùng Đèn Hoàng Gia trong kho. Đèn An Yên vẫn miễn phí.",
        );
        return;
      }
      if (royalLanternCount === 0) {
        setSaveError(
          "Bạn chưa còn lượt Đèn Hoàng Gia. Hãy chọn Đèn An Yên miễn phí hoặc ghé Cửa hàng để bổ sung.",
        );
        return;
      }

      submitLockRef.current = true;
      setIsSubmitting(true);
      const storageKey = getRoyalLanternRequestKey(currentUserEmail);

      try {
        let requestId = sessionStorage.getItem(storageKey);
        if (
          !requestId ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            requestId,
          )
        ) {
          requestId = crypto.randomUUID();
        }
        sessionStorage.setItem(storageKey, requestId);

        const receipt = await useRoyalLantern(requestId);
        if (!mountedRef.current) return;

        const nextWishes = [
          ...pendingLanternWishesRef.current,
          { text: cleanContent, royal: true },
        ];
        storeLanternSession(lanternOwner, nextWishes, topic);
        pendingLanternWishesRef.current = nextWishes;
        setPendingLanternWishes(nextWishes);
        setPendingLanternWishLabel(topic);
        sessionStorage.removeItem(storageKey);

        if (!receipt.replayed) {
          setRoyalLanternCount((prev) => (prev !== null ? Math.max(0, prev - 1) : prev));
          window.dispatchEvent(new CustomEvent("tltl:commerce-updated"));
        }

        setContent("");
        setHasActuallySaved(false);
        setViewState("variantB");
        window.scrollTo({ top: 0, behavior: "auto" });
      } catch (reason) {
        if (mountedRef.current) {
          setSaveError(
            reason instanceof Error
              ? reason.message
              : "Chưa hoàn tất lượt Đèn Hoàng Gia. Hãy thử lại trong cùng tab.",
          );
        }
      } finally {
        submitLockRef.current = false;
        if (mountedRef.current) {
          setIsSubmitting(false);
        }
      }
      return;
    }

    if (!onSaveJournal) {
      setSaveError("Chức năng lưu chưa sẵn sàng trong phiên này.");
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      let attempt = saveAttemptRef.current;
      if (
        !attempt ||
        attempt.content !== cleanContent ||
        attempt.topic !== topic
      ) {
        attempt = {
          requestId: crypto.randomUUID(),
          content: cleanContent,
          topic,
        };
        saveAttemptRef.current = attempt;
        onDraftChange?.(content, topic, mode, attempt.requestId);
      }

      const saved = await onSaveJournal(
        attempt.content,
        attempt.topic,
        attempt.requestId,
      );

      if (!mountedRef.current) return;

      if (saved !== true) {
        if (isLoggedIn) {
          setSaveError(
            "Chưa xác nhận được việc lưu. Bạn có thể thử lại với lời viết hiện tại.",
          );
        }
        return;
      }

      setLastSavedWish({ content: attempt.content, topic: attempt.topic });
      setHasActuallySaved(true);
      setViewState("variantA");
      window.scrollTo({ top: 0, behavior: "auto" });
    } catch {
      if (mountedRef.current) {
        setSaveError(
          "Chưa nhận được xác nhận. Nội dung vẫn ở đây. Hãy kiểm tra kết nối rồi thử lại.",
        );
      }
    } finally {
      submitLockRef.current = false;
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const companion = getWishCompanionContent(mode);
  const royalBalance = formatRoyalLanternBalance(isLoggedIn, royalLanternCount);
  const savedDisplayText = lastSavedWish?.content ?? content.trim();
  const savedDisplayTopic = lastSavedWish?.topic ?? topic;
  const submitDisabled =
    isSubmitting ||
    !content.trim() ||
    (mode === "ephemeral" &&
      lanternStyle === "royal" &&
      (!isLoggedIn || royalLanternCount === 0));

  return (
    <div className="screen-shell">
      <main
        className={`page-container ${
          viewState === "variantB" ? "wish-release-page" : "max-w-6xl py-5 sm:py-6"
        }`}
      >
        {/* =========================================================================
            VIEW 1: FORM SOẠN LỜI NGUYỆN
           ========================================================================= */}
        {viewState === "form" && (
          <div className="space-y-5">
            {/* Header gọn đồng bộ Màn 1–3 */}
            <header className="space-y-2">
              <nav aria-label="Đường dẫn" className="flex items-center gap-2 text-xs text-muted">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={leaveWishForm}
                  className="hover:text-accent cursor-pointer transition-colors"
                >
                  Trải nghiệm
                </button>
                <span aria-hidden="true">/</span>
                <span aria-current="page" className="font-semibold text-accent">
                  Lời nguyện hoa đăng
                </span>
              </nav>

              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1">
                  <h1
                    tabIndex={-1}
                    className="wish-page-title font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink"
                  >
                    Lời nguyện & Gửi gắm tâm tư
                  </h1>
                  <p className="max-w-2xl text-xs sm:text-sm leading-relaxed text-muted">
                    Lưu riêng vào sổ tay tài khoản để đọc lại, hoặc thả theo ánh
                    hoa đăng buông xả trên sông nước 3D.
                  </p>
                </div>

                {isLoggedIn && savedWishCount > 0 && (
                  <button
                    type="button"
                    onClick={onGoToDiary}
                    className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    <span>Đã lưu {savedWishCount} lời nguyện · Góc của tôi</span>
                  </button>
                )}
              </div>
            </header>

            {/* Bố cục 2 cột: Trái Form (7) · Phải Thẻ đồng hành (5) */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8 pb-8">
              <div className="lg:col-span-7">
                <form
                  onSubmit={handleSubmit}
                  className="space-y-5"
                  aria-busy={isSubmitting}
                >
                  <fieldset
                    disabled={isSubmitting}
                    className="min-w-0 space-y-5 border-0 p-0"
                  >
                    {/* Card 1: Giấy dó viết tâm nguyện */}
                    <div className="wish-parchment-box">
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="wish-content"
                          className="font-display text-base font-semibold text-ink"
                        >
                          Lời gửi gắm của bạn
                        </label>

                        <button
                          type="button"
                          aria-expanded={showSample}
                          aria-controls="wish-sample-preview"
                          onClick={() => setShowSample((open) => !open)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/6 cursor-pointer"
                        >
                          <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{showSample ? "Ẩn gợi ý" : "Xem gợi ý"}</span>
                        </button>
                      </div>

                      <div
                        id="wish-sample-preview"
                        hidden={!showSample}
                        className="mb-3 rounded-xl border border-line bg-surface-soft/50 p-3.5 text-sm text-ink"
                      >
                        <div aria-live="polite" aria-atomic="true">
                          <p className="text-xs font-semibold text-accent">
                            Gợi ý cho chủ đề {topic}
                          </p>
                          <p className="mt-1 leading-relaxed">{sample}</p>
                        </div>
                        <button
                          type="button"
                          onClick={handleApplySample}
                          disabled={tooLong || alreadyAdded}
                          className="mt-2 inline-flex min-h-11 items-center text-xs font-semibold text-accent underline disabled:opacity-55 cursor-pointer"
                        >
                          {content.trim() ? "Thêm vào cuối lời viết" : "Dùng lời gợi ý"}
                        </button>
                        {(alreadyAdded || tooLong) && (
                          <p role="status" className="text-xs text-muted">
                            {alreadyAdded
                              ? "Lời gợi ý này đã có ở cuối bài."
                              : "Thêm gợi ý sẽ vượt quá 1.000 ký tự. Bạn vẫn có thể đọc để tham khảo."}
                          </p>
                        )}
                      </div>

                      <p
                        id="wish-content-help"
                        className="mb-2.5 text-xs sm:text-sm leading-relaxed text-muted"
                      >
                        Hãy giãi bày tự nhiên và tránh nhập thông tin cá nhân nhạy cảm.
                      </p>

                      <textarea
                        id="wish-content"
                        ref={wishInput}
                        rows={5}
                        required
                        maxLength={1000}
                        value={content}
                        onChange={(event) => {
                          setContent(event.target.value);
                          setSaveError("");
                        }}
                        aria-describedby="wish-content-help wish-content-count"
                        placeholder="Hôm nay, mình mong…"
                        className="wish-parchment-textarea"
                      />

                      <SchoolSupportNotice text={content} />

                      <div className="mb-4 mt-1 flex items-center justify-between gap-2 text-xs text-muted">
                        <span
                          id="wish-content-count"
                          className="font-mono tabular-nums"
                        >
                          {content.length}/1000 ký tự
                        </span>

                        <button
                          type="button"
                          disabled={!content.length}
                          onClick={clearWishText}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-muted transition-colors hover:text-accent disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Xóa nội dung</span>
                        </button>
                      </div>

                      {/* Chọn chủ đề */}
                      <div className="border-t border-line pt-4">
                        <span
                          id="wish-topic-label"
                          className="mb-2.5 block text-xs font-semibold text-ink"
                        >
                          Chọn chủ đề
                        </span>
                        <div
                          role="group"
                          aria-labelledby="wish-topic-label"
                          className="flex flex-wrap items-center gap-2"
                        >
                          {WISH_TOPICS.map((t) => {
                            const isActive = topic === t;
                            return (
                              <button
                                key={t}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() => setTopic(t)}
                                className={`wish-topic-pill ${
                                  isActive ? "wish-topic-pill--active" : ""
                                }`}
                              >
                                {TOPIC_ICON_MAP[t]}
                                <span>{t}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Chọn hình thức gửi gắm */}
                    <fieldset className="space-y-3 border-0 p-0">
                      <legend className="font-display text-base font-semibold text-ink">
                        Hình thức gửi gắm
                      </legend>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label
                          className={`wish-mode-card ${
                            mode === "journal" ? "wish-mode-card--active" : ""
                          }`}
                        >
                          <input
                            type="radio"
                            name="wish-mode"
                            value="journal"
                            checked={mode === "journal"}
                            onChange={() => {
                              setMode("journal");
                              setSaveError("");
                            }}
                            className="sr-only"
                          />
                          <div className="flex w-full items-start gap-3">
                            <div
                              className={`wish-mode-icon-badge ${
                                mode === "journal" ? "wish-mode-icon-badge--journal" : ""
                              }`}
                            >
                              <BookOpen className="h-4.5 w-4.5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-display text-sm font-semibold text-ink">
                                  Lưu vào Góc của tôi
                                </span>
                                <span
                                  className={`wish-mode-radio-indicator ${
                                    mode === "journal" ? "wish-mode-radio-indicator--active" : ""
                                  }`}
                                />
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-muted">
                                {isLoggedIn
                                  ? "Đọc lại, đánh dấu hoặc xóa bất cứ lúc nào."
                                  : "Đăng nhập để lưu vào sổ tay cá nhân."}
                              </p>
                              <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-accent">
                                <Lock className="h-3 w-3" aria-hidden="true" />
                                <span>Nhật ký riêng tư</span>
                              </div>
                            </div>
                          </div>
                        </label>

                        <label
                          className={`wish-mode-card ${
                            mode === "ephemeral" ? "wish-mode-card--active" : ""
                          }`}
                        >
                          <input
                            type="radio"
                            name="wish-mode"
                            value="ephemeral"
                            checked={mode === "ephemeral"}
                            onChange={() => {
                              setMode("ephemeral");
                              setSaveError("");
                            }}
                            className="sr-only"
                          />
                          <div className="flex w-full items-start gap-3">
                            <div
                              className={`wish-mode-icon-badge ${
                                mode === "ephemeral" ? "wish-mode-icon-badge--ephemeral" : ""
                              }`}
                            >
                              <Flower2 className="h-4.5 w-4.5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-display text-sm font-semibold text-ink">
                                  Thả hoa đăng buông xả
                                </span>
                                <span
                                  className={`wish-mode-radio-indicator ${
                                    mode === "ephemeral" ? "wish-mode-radio-indicator--active" : ""
                                  }`}
                                />
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-muted">
                                Gửi lên dòng sông 3D, không lưu vào lịch sử tài khoản.
                              </p>
                              <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                                <Sparkles className="h-3 w-3" aria-hidden="true" />
                                <span>Sông hoa đăng 3D</span>
                              </div>
                            </div>
                          </div>
                        </label>
                      </div>

                      {/* Chọn loại đèn ngay ở lần thả đầu tiên khi chọn mode hoa đăng */}
                      {mode === "ephemeral" && (
                        <div className="space-y-2.5 rounded-2xl border border-line bg-surface-soft/35 p-3.5">
                          <span className="block text-xs font-semibold text-ink">
                            Loại hoa đăng
                          </span>
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <label
                              className={`wish-lantern-tier-card ${
                                lanternStyle === "standard"
                                  ? "wish-lantern-tier-card--active"
                                  : ""
                              }`}
                            >
                              <input
                                type="radio"
                                name="form-lantern-style"
                                checked={lanternStyle === "standard"}
                                onChange={() => {
                                  setLanternStyle("standard");
                                  setSaveError("");
                                }}
                                className="sr-only"
                              />
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                                  <Flower2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                                  <span>Đèn An Yên</span>
                                </span>
                                <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  Miễn phí
                                </span>
                              </div>
                              <p className="text-[11px] leading-relaxed text-muted">
                                Sen hồng mộc mạc, ánh nến ấm và gợn sóng nhẹ.
                              </p>
                            </label>

                            <label
                              className={`wish-lantern-tier-card wish-lantern-tier-card--royal ${
                                lanternStyle === "royal"
                                  ? "wish-lantern-tier-card--active"
                                  : ""
                              }`}
                            >
                              <input
                                type="radio"
                                name="form-lantern-style"
                                checked={lanternStyle === "royal"}
                                onChange={() => {
                                  setLanternStyle("royal");
                                  setSaveError("");
                                }}
                                className="sr-only"
                              />
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                                  <Crown className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                                  <span>Đèn Hoàng Gia</span>
                                </span>
                                <span className="rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200 tabular-nums">
                                  {royalBalance.badge}
                                </span>
                              </div>
                              <p className="text-[11px] leading-relaxed text-muted">
                                Sen đỏ ánh vàng kèm hiệu ứng khai hoa riêng trên sông.
                              </p>
                            </label>
                          </div>

                          {lanternStyle === "royal" && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/8 px-3 py-2 text-xs text-ink">
                              <span className="text-muted">{royalBalance.hint}</span>
                              {royalBalance.needsTopUp && onGoToMembership && (
                                <button
                                  type="button"
                                  onClick={onGoToMembership}
                                  className="inline-flex min-h-9 items-center gap-1 font-semibold text-accent underline underline-offset-2 cursor-pointer"
                                >
                                  <span>Mở Cửa hàng & Gói hội viên</span>
                                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Trust banner */}
                      <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-soft/50 px-3.5 py-2.5 text-xs leading-relaxed text-muted">
                        <ShieldCheck
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                        <span>
                          {mode === "journal"
                            ? "Nếu dùng chung thiết bị, hãy đăng xuất sau khi lưu để giữ riêng tư."
                            : "Trình duyệt có thể tạm giữ lời viết trong tab hiện tại để khôi phục hoa đăng khi bạn tải lại trang."}
                        </span>
                      </div>
                    </fieldset>

                    {saveError && (
                      <p role="alert" className="text-sm font-medium text-danger">
                        {saveError}
                      </p>
                    )}

                    {/* Hàng nút thống nhất Design System */}
                    <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={leaveWishForm}
                        className="tltl-btn-secondary"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Quay lại Trải nghiệm</span>
                      </button>

                      <button
                        type="submit"
                        disabled={submitDisabled}
                        className="tltl-btn-primary disabled:opacity-55 disabled:cursor-not-allowed"
                      >
                        <span>
                          {isSubmitting
                            ? "Đang gửi gắm…"
                            : mode === "journal"
                              ? isLoggedIn
                                ? "Lưu lời gửi gắm"
                                : "Đăng nhập và lưu"
                              : lanternStyle === "royal"
                                ? "Thả đèn hoàng gia"
                                : "Thả hoa đăng buông xả"}
                        </span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </fieldset>
                </form>
              </div>

              {/* Cột phải: Thẻ đồng hành chuyển đổi mượt theo chế độ, ảnh thoáng sạch */}
              <aside className="self-start lg:col-span-5 lg:sticky lg:top-24">
                <div className="wish-companion-card">
                  <div className="wish-companion-media">
                    {companion.verifiedRegistry ? (
                      <UnverifiedImage
                        src={companion.image}
                        alt={companion.alt}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <img
                        src={companion.image}
                        alt={companion.alt}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    )}
                    <div className="wish-companion-scrim" aria-hidden="true" />
                    <span className="wish-companion-caption">{companion.caption}</span>
                  </div>

                  <div className="space-y-3.5 p-5 sm:p-6">
                    <span className="inline-flex items-center rounded-full border border-line bg-surface-soft/70 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                      {companion.badge}
                    </span>

                    <h2 className="font-display text-lg font-semibold text-ink">
                      {companion.title}
                    </h2>

                    <p className="text-sm leading-relaxed text-muted">
                      {companion.description}
                    </p>

                    <details className="border-t border-line pt-3">
                      <summary className="flex min-h-10 cursor-pointer items-center justify-between text-sm font-semibold text-ink transition-colors hover:text-accent">
                        <span>Gợi ý hướng dòng suy nghĩ</span>
                        <span className="text-xs text-muted" aria-hidden="true">▾</span>
                      </summary>
                      <ul className="mt-2 list-disc space-y-2 pl-5 text-xs sm:text-sm leading-relaxed text-muted">
                        {companion.prompts.map((prompt) => (
                          <li key={prompt}>{prompt}</li>
                        ))}
                      </ul>
                    </details>

                    <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-soft/45 p-3 text-xs leading-relaxed text-muted">
                      <Flower2
                        className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                        aria-hidden="true"
                      />
                      <span>{companion.footerNote}</span>
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* =========================================================================
            VIEW 2: VARIANT A — XÁC NHẬN ĐÃ LƯU
           ========================================================================= */}
        {viewState === "variantA" && (
          <div className="space-y-6 pb-8">
            <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <button
                type="button"
                onClick={onBackToExperience}
                className="min-h-10 hover:text-accent cursor-pointer"
              >
                Trải nghiệm
              </button>
              <span aria-hidden="true">/</span>
              <button
                type="button"
                onClick={handleWriteAnother}
                className="min-h-10 hover:text-accent cursor-pointer"
              >
                Lời nguyện hoa đăng
              </button>
              <span aria-hidden="true">/</span>
              <span aria-current="page" className="font-semibold text-accent">
                Đã lưu
              </span>
            </nav>

            <header className="mx-auto max-w-2xl text-center space-y-2.5">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>

              <h1
                ref={resultTitle}
                tabIndex={-1}
                className="wish-page-title font-display text-2xl sm:text-3xl font-semibold text-ink"
              >
                Đã lưu vào Góc của tôi
              </h1>
              <p className="text-sm leading-relaxed text-muted">
                Lời gửi gắm đã được lưu riêng trong tài khoản của bạn. Bạn có
                thể đọc lại, đánh dấu hoặc xóa bất cứ khi nào cần.
              </p>
            </header>

            <article className="wish-result-card mx-auto max-w-2xl space-y-5">
              {savedDisplayText && (
                <blockquote className="wish-saved-quote">
                  “{savedDisplayText}”
                </blockquote>
              )}

              <div className="grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-3">
                <div className="rounded-xl border border-line bg-surface-soft/45 p-3">
                  <div className="text-[11px] font-medium text-muted">Chủ đề</div>
                  <div className="mt-0.5 text-sm font-semibold text-accent">{savedDisplayTopic}</div>
                </div>
                <div className="rounded-xl border border-line bg-surface-soft/45 p-3">
                  <div className="text-[11px] font-medium text-muted">Nơi lưu</div>
                  <div className="mt-0.5 text-sm font-semibold text-ink">Góc của tôi</div>
                </div>
                <div className="rounded-xl border border-line bg-surface-soft/45 p-3">
                  <div className="text-[11px] font-medium text-muted">Độ dài</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
                    {savedDisplayText.length} ký tự
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-soft/35 p-3.5 text-xs leading-relaxed text-muted">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <p>
                  {hasActuallySaved
                    ? "Nội dung được mã hóa khi lưu trữ để chỉ hiển thị lại trong tài khoản của bạn (chưa áp dụng mã hóa đầu cuối)."
                    : "Bản ghi được giữ riêng tư trong tài khoản của bạn."}
                </p>
              </div>
            </article>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
              <button
                type="button"
                onClick={onGoToDiary}
                className="tltl-btn-primary"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>Xem trong Góc của tôi</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleWriteAnother}
                className="tltl-btn-secondary"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Viết lời khác</span>
              </button>

              <button
                type="button"
                onClick={onGoToHome}
                className="tltl-btn-ghost justify-center"
              >
                Trở về Trang chủ
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            VIEW 3: VARIANT B — SÔNG HOA ĐĂNG 3D
           ========================================================================= */}
        {viewState === "variantB" && (
          <div className="pb-8">
            <div className="wish-release-topbar">
              <nav aria-label="Đường dẫn" className="wish-release-breadcrumb">
                <button
                  type="button"
                  onClick={onBackToExperience}
                  className="min-h-10 hover:text-accent cursor-pointer"
                >
                  Trải nghiệm
                </button>
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  onClick={handleWriteAnother}
                  className="min-h-10 hover:text-accent cursor-pointer"
                >
                  Lời nguyện hoa đăng
                </button>
                <span aria-hidden="true">/</span>
                <span aria-current="page" className="font-semibold text-accent">
                  Đã thả hoa đăng
                </span>
              </nav>

              <span className="wish-release-private">
                <Lock aria-hidden="true" />
                <span>Không lưu vào tài khoản</span>
              </span>
            </div>

            <header className="wish-release-hero">
              <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-accent/25 bg-accent/10 text-accent">
                <Flower2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 ref={resultTitle} tabIndex={-1} className="wish-page-title wish-release-title">
                  Lời nguyện đã được thả
                </h1>
                <p className="wish-release-subtitle">
                  Ánh hoa đăng đang trôi nhẹ theo dòng sông Nam Bộ mang theo lời
                  chúc an lành bạn vừa gửi.
                </p>
              </div>
            </header>

            <section className="wish-release-stage" aria-label="Cảnh sông hoa đăng">
              <div className="wish-release-scene-frame">
                <LanternSceneBoundary>
                  <Suspense
                    fallback={
                      <div
                        role="status"
                        className="flex min-h-80 items-center justify-center p-6 text-sm text-stone-200"
                      >
                        Đang chuẩn bị cảnh hoa đăng…
                      </div>
                    }
                  >
                    <SouthernRiverScene
                      key={currentUserEmail || "guest"}
                      initialWishes={pendingLanternWishes}
                      currentUserEmail={currentUserEmail}
                      onGoToMembership={onGoToMembership}
                      onWishReleased={(wish) => {
                        const nextWishes = [
                          ...pendingLanternWishesRef.current,
                          wish,
                        ];
                        pendingLanternWishesRef.current = nextWishes;
                        setPendingLanternWishes(nextWishes);
                        setPendingLanternWishLabel("Tâm nguyện riêng");
                        storeLanternSession(lanternOwner, nextWishes, "Tâm nguyện riêng");
                      }}
                    />
                  </Suspense>
                </LanternSceneBoundary>
              </div>
            </section>

            <section className="wish-release-details">
              {pendingLanternWishes.length > 0 && (
                <article className="wish-release-wish">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Thiệp hoa đăng trong phiên này</span>
                    </span>
                    <span className="rounded-full border border-line bg-surface-soft/70 px-2.5 py-0.5 text-[11px] font-medium text-ink">
                      {pendingLanternWishLabel ?? topic}
                    </span>
                  </div>

                  <div className="wish-release-wishes">
                    {pendingLanternWishes.map((wish, index) => (
                      <div
                        key={`${index}-${wish.text}`}
                        className={`wish-release-entry ${
                          wish.royal ? "wish-release-entry--royal" : "wish-release-entry--standard"
                        }`}
                      >
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            wish.royal
                              ? "border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-200"
                              : "border-accent/25 bg-accent/8 text-accent"
                          }`}
                        >
                          {wish.royal ? (
                            <Crown className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Flower2 className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{wish.royal ? "Hoa đăng hoàng gia" : "Hoa đăng an yên"}</span>
                        </span>
                        <blockquote className="wish-release-wish-quote">
                          “{wish.text}”
                        </blockquote>
                      </div>
                    ))}
                  </div>

                  <p className="mt-3 border-t border-line pt-3 text-xs italic text-muted">
                    Tâm niệm phát khởi, hòa theo ánh nến xuôi dòng buông xả muộn phiền.
                  </p>
                </article>
              )}
            </section>

            <div className="mb-4 text-center">
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-1.5 px-3 text-xs font-semibold text-muted underline underline-offset-4 transition-colors hover:text-accent cursor-pointer"
                onClick={() => {
                  if (
                    !window.confirm(
                      "Xóa tất cả lời hoa đăng trong tab này và trở về ô viết? Thao tác này không hoàn lại lượt đèn đã dùng.",
                    )
                  ) {
                    return;
                  }
                  if (!clearLanternSession()) {
                    setClearFailed(true);
                    return;
                  }
                  setClearFailed(false);
                  pendingLanternWishesRef.current = [];
                  setPendingLanternWishes([]);
                  setPendingLanternWishLabel(null);
                  handleWriteAnother();
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xóa lời hoa đăng trong tab này</span>
              </button>
              {clearFailed && (
                <p role="alert" className="mt-1 text-xs text-danger">
                  Chưa thể xóa dữ liệu trong tab. Hãy kiểm tra quyền lưu trữ của trình duyệt rồi thử lại.
                </p>
              )}
            </div>

            <div className="wish-release-actions">
              <button
                type="button"
                onClick={handleWriteAnother}
                className="tltl-btn-primary"
              >
                <Flower2 className="h-4 w-4" aria-hidden="true" />
                <span>Thả thêm một ước nguyện</span>
              </button>

              <button
                type="button"
                onClick={onGoToHome}
                className="tltl-btn-secondary"
              >
                <span>Trở về Trang chủ</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              {onGoToExplore && (
                <button
                  type="button"
                  onClick={onGoToExplore}
                  className="tltl-btn-ghost"
                >
                  <span>Khám phá văn hóa 3 miền</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <p className="wish-release-aftercare">
              Hãy dành vài phút tĩnh lặng, lắng nghe nhịp thở và ngắm nhìn ánh đèn trôi xa.
            </p>
          </div>
        )}
      </main>
    </div>
  );
};
