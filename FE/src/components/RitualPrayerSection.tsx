import { useState } from "react";
import { useScreenWakeLock } from "../hooks/useScreenWakeLock";
import type { RitualPrayer } from "../data/ritualData";
import { Button } from "./ui/button";
import { BookOpen, Copy, Check, Sparkles } from "lucide-react";

interface Props {
  prayers?: RitualPrayer[];
}

export function RitualPrayerSection({ prayers = [] }: Props) {
  const [selectedId, setSelectedId] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [copying, setCopying] = useState(false);
  const [readingMode, setReadingMode] = useState(false);
  const wakeStatus = useScreenWakeLock(readingMode);
  const [fontSize, setFontSize] = useState<"normal" | "large" | "xlarge">("large");

  const approvedPrayers = prayers.filter(
    (prayer) =>
      prayer.title.trim() &&
      prayer.paragraphs.some((paragraph) => paragraph.trim()) &&
      prayer.metadata.contentKind === "editorial" &&
      prayer.metadata.editorialStatus === "approved" &&
      prayer.metadata.quotationVerified &&
      ["confirmed", "public-domain"].includes(
        prayer.metadata.usageRights?.status ?? "unknown"
      ) &&
      prayer.metadata.sources.some((source) =>
        Boolean(source.url || source.bibliographicReference) &&
        Boolean(source.locator)
      )
  );
  const available = approvedPrayers.length
    ? approvedPrayers
    : prayers.filter(
        (prayer) =>
          prayer.title.trim() &&
          prayer.paragraphs.some((paragraph) => paragraph.trim())
      );
  const isHardcodedFallback = approvedPrayers.length === 0 && available.length > 0;

  const selected =
    available.find((prayer) => prayer.id === selectedId) ?? available[0];
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const copyPrayer = async () => {
    if (!selected || copying) return;

    setCopying(true);
    setCopyStatus("");
    setCopyState("idle");

    try {
      await navigator.clipboard.writeText(
        [selected.title, ...selected.paragraphs].join("\n\n")
      );
      setCopyState("copied");
      setCopyStatus("Đã sao chép toàn bộ bài văn khấn.");
      setTimeout(() => {
        setCopyStatus("");
        setCopyState("idle");
      }, 3500);
    } catch {
      setCopyState("error");
      setCopyStatus(
        "Chưa sao chép được. Bạn có thể bôi đen văn bản để sao chép trực tiếp."
      );
      setTimeout(() => {
        setCopyStatus("");
        setCopyState("idle");
      }, 4000);
    } finally {
      setCopying(false);
    }
  };

  const getFontSizeClass = () => {
    switch (fontSize) {
      case "normal":
        return "text-[15px] sm:text-[16px] leading-[2.0]";
      case "xlarge":
        return "text-[19px] sm:text-[21px] leading-[2.2]";
      case "large":
      default:
        return "text-[17px] sm:text-[18px] leading-[2.1]";
    }
  };

  return (
    <section
      aria-labelledby="ritual-prayer-title"
      className={`my-8 rounded-3xl border p-5 sm:p-7 shadow-xs relative overflow-hidden ${
        readingMode
          ? "dark border-amber-400/30 bg-[#1c1917] text-stone-100"
          : "border-line bg-surface-soft/55"
      }`}
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={readingMode}
          className={`min-h-11 rounded-lg border px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            readingMode
              ? "border-amber-400/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
              : "border-line bg-surface text-ink hover:bg-surface-soft"
          }`}
          onClick={() => {
            const next = !readingMode;
            setReadingMode(next);
            setFontSize(next ? "xlarge" : "large");
          }}
        >
          {readingMode ? "Thoát chế độ đọc trang nghiêm" : "Đọc trang nghiêm · giữ màn hình sáng"}
        </button>
        {(["normal", "large", "xlarge"] as const).map((sz) => (
          <button
            key={sz}
            type="button"
            aria-pressed={fontSize === sz}
            onClick={() => setFontSize(sz)}
            className={`min-h-11 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              fontSize === sz
                ? readingMode
                  ? "border-amber-400 bg-amber-500/25 text-amber-100"
                  : "border-accent bg-accent-soft text-accent"
                : readingMode
                  ? "border-stone-700 text-stone-300 hover:bg-stone-800"
                  : "border-line text-muted hover:bg-surface-soft"
            }`}
          >
            {sz === "normal" ? "Cỡ vừa" : sz === "large" ? "Cỡ lớn" : "Rất lớn"}
          </button>
        ))}
      </div>
      {readingMode && <p role="status" className="mb-3 text-sm text-amber-200/90">{wakeStatus}</p>}
      {/* Subtle corner ornament */}
      <div
        className="absolute top-0 right-0 w-32 h-32 bg-accent/5 rounded-full blur-2xl pointer-events-none"
        aria-hidden="true"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-line/60">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-accent-soft border border-accent/20 text-accent flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div>
            <h2
              id="ritual-prayer-title"
              className={`font-display text-lg sm:text-xl font-bold ${readingMode ? "text-stone-100" : "text-ink"}`}
            >
              Văn khấn Nôm tham khảo
            </h2>
            <p className={`text-xs ${readingMode ? "text-stone-300" : "text-muted"}`}>
              {isHardcodedFallback
                ? "Văn khấn tham khảo theo nếp nhà Việt — gia chủ có thể tùy chỉnh theo lòng thành."
                : "Chỉ hiển thị nội dung đã được duyệt và có quyền sử dụng"}
            </p>
          </div>
        </div>

      </div>

      {!selected ? (
        <div className="py-8 text-center">
          <p className="text-sm leading-relaxed text-muted max-w-md mx-auto">
            Hiện chưa có bài văn khấn đủ điều kiện để xuất bản. Gia chủ vẫn có thể dùng checklist và tự khấn nguyện theo lòng thành.
          </p>
        </div>
      ) : (
        <>
          {/* Tabs for Multiple Prayers */}
          {available.length > 1 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {available.map((prayer) => {
                const isActive = prayer.id === selected.id;
                return (
                  <button
                    key={prayer.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(prayer.id);
                      setCopyStatus("");
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                      isActive
                        ? "bg-action text-white shadow-sm border border-action"
                        : "bg-surface border border-line text-muted hover:text-ink hover:border-accent/40"
                    }`}
                  >
                    <span>{prayer.title}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Current Prayer Info */}
          <div className={`mt-5 p-4 rounded-2xl border ${readingMode ? "bg-stone-800/60 border-amber-400/20" : "bg-surface border-line"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase border ${readingMode ? "bg-amber-500/15 border-amber-400/25 text-amber-300" : "bg-accent-soft border-accent/25 text-accent"}`}>
                {selected.kind}
              </span>
              <span className={`text-xs flex items-center gap-1 ${readingMode ? "text-stone-300" : "text-muted"}`}>
                <Sparkles className={`w-3 h-3 ${readingMode ? "text-amber-300" : "text-accent"}`} />
                <span>Phạm vi: {selected.applicableTo}</span>
              </span>
            </div>

            <h3 className={`font-display text-base sm:text-lg font-bold ${readingMode ? "text-stone-100" : "text-ink"}`}>
              {selected.title}
            </h3>
          </div>

          {/* Prayer Body Content */}
          <div
            className={`mt-6 p-5 sm:p-7 rounded-2xl border font-serif tracking-wide space-y-4 shadow-inner ${
              readingMode
                ? "border-stone-700 bg-[#292524] text-stone-100"
                : "border-line/70 bg-surface/90 text-ink"
            } ${getFontSizeClass()}`}
          >
            {selected.paragraphs.map((paragraph, index) => (
              <p key={index} className="whitespace-pre-wrap break-words">
                {paragraph}
              </p>
            ))}
          </div>

          {selected.usageNote && (
            <div className={`mt-4 px-3 py-2 rounded-xl border text-xs leading-relaxed italic flex items-center gap-2 ${readingMode ? "bg-stone-800/80 border-stone-700 text-stone-300" : "bg-surface/60 border-line text-muted"}`}>
              <span className={`font-semibold not-italic shrink-0 ${readingMode ? "text-amber-300" : "text-accent"}`}>
                Lưu ý:
              </span>
              <span>{selected.usageNote}</span>
            </div>
          )}

          {/* Action Row */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={copying}
              onClick={copyPrayer}
              className={`gap-2 text-xs sm:text-sm font-semibold ${readingMode ? "border-amber-400/35 text-stone-100 hover:bg-amber-500/15" : "border-accent/30 text-ink hover:border-accent hover:bg-accent-soft/50"}`}
            >
              {copying ? (
                <span>Đang sao chép…</span>
              ) : copyState === "copied" ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500" />
                  <span className={readingMode ? "text-emerald-300" : "text-emerald-700 dark:text-emerald-300"}>
                    Đã sao chép!
                  </span>
                </>
              ) : (
                <>
                  <Copy className={`w-4 h-4 ${readingMode ? "text-amber-300" : "text-accent"}`} />
                  <span>Sao chép bài văn khấn</span>
                </>
              )}
            </Button>

            {copyStatus && (
              <p
                role={copyState === "error" ? "alert" : "status"}
                className={`text-xs font-medium animate-fade-in ${
                  copyState === "error"
                    ? readingMode
                      ? "text-rose-300"
                      : "text-rose-700 dark:text-rose-300"
                    : readingMode
                      ? "text-emerald-300"
                      : "text-emerald-700 dark:text-emerald-300"
                }`}
              >
                {copyStatus}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
