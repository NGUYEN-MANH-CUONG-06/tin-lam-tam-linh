import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, LogIn } from "lucide-react";
import { apiRequest, getSessionGeneration, isSessionCurrent } from "../lib/api";
import { MOODS_LIST } from "../data/moodCatalog";
import { buildMoodBreakdown } from "../data/moodJourneyHelpers";
import { useLocalDay } from "../hooks/useLocalDay";
import { historyAnchor, historyCounts, historyWindow } from "../lib/moodHistory";
import {
  rangeLabel,
  shiftPeriod,
  startOfPeriod,
  type Period,
} from "../lib/moodPeriod";

type History = {
  summary: {
    total: number;
    byMood: { mood: string; count: number }[];
    byDay: { day: string; count: number }[];
  };
  items: {
    id: string;
    mood: string;
    createdAt: string;
    note: string | null;
    actionDone: boolean;
  }[];
  pagination: { pageSize: number; page: number; pages: number; total: number };
};

const stamp = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "medium",
  timeStyle: "short",
});

const control =
  "min-h-10 rounded-xl border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:border-accent/45 disabled:opacity-40 cursor-pointer";

export function MoodHistoryPanel({
  isLoggedIn,
  onGoToLogin,
}: {
  isLoggedIn: boolean;
  onGoToLogin?: () => void;
}) {
  const today = useLocalDay(true);
  const [period, setPeriod] = useState<Period>("week");
  const [past, setPast] = useState<string | null>(null);
  const anchor = past ?? today;
  const current = startOfPeriod(anchor, period) >= startOfPeriod(today, period);
  const [mood, setMood] = useState("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data: (History & { days: number; first: number; end: number }) | null;
  }>();
  const params = new URLSearchParams({
    period,
    anchor,
    page: String(page),
    pageSize: "20",
  });
  if (mood) params.set("mood", mood);
  const query = params.toString();
  const generation = getSessionGeneration();
  const key = JSON.stringify([generation, query, reload]);
  const data = result?.key === key ? result.data : undefined;

  useEffect(() => {
    if (!isLoggedIn) return;
    const controller = new AbortController();
    const valid = () => !controller.signal.aborted && isSessionCurrent(generation);
    apiRequest<History>("/mood/check-ins/history?" + query, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((value) => {
        if (!valid()) return;
        const { pageSize, total, pages } = value.pagination;
        const { target, first, end } = historyWindow(page, pageSize, total);
        if (page !== target) {
          setPage(target);
          return;
        }
        const days = historyCounts(value.summary, mood, total);
        if (
          value.pagination.page !== page ||
          pageSize !== 20 ||
          pages !== Math.ceil(total / pageSize) ||
          value.items.length !== (total ? end - first + 1 : 0) ||
          value.items.some(
            (item) =>
              !Number.isFinite(Date.parse(item.createdAt)) ||
              (mood && item.mood !== mood),
          )
        ) {
          throw new Error("Invalid history page");
        }
        setResult({ key, data: { ...value, days, first, end } });
      })
      .catch(() => {
        if (valid()) setResult({ key, data: null });
      });
    return () => controller.abort();
  }, [isLoggedIn, generation, key, query, page, mood]);

  const listTitle = useRef<HTMLHeadingElement>(null);
  const returnToList = useRef(false);
  useEffect(() => {
    if (!returnToList.current || data === undefined) return;
    returnToList.current = false;
    listTitle.current?.focus({ preventScroll: true });
    listTitle.current?.scrollIntoView({ block: "start" });
  }, [data]);

  function changePage(next: number) {
    returnToList.current = true;
    setPage(next);
  }

  function move(delta: -1 | 1) {
    returnToList.current = false;
    const next = shiftPeriod(anchor, period, delta, today);
    setPast(next === today ? null : next);
    setPage(1);
  }

  const breakdown = data
    ? buildMoodBreakdown(data.summary.byMood, data.summary.total)
    : [];

  return (
    <section
      className="mb-8 min-w-0 rounded-3xl border border-line bg-surface p-5 sm:p-6 text-ink shadow-xs"
      aria-labelledby="mood-history-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
            Theo dõi nhịp cảm xúc
          </span>
          <h2
            id="mood-history-title"
            className="font-display text-xl font-bold text-ink"
          >
            Tổng kết cảm xúc
          </h2>
        </div>

        {isLoggedIn && (
          <div className="flex gap-2" role="group" aria-label="Khoảng thời gian">
            {(["week", "month"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={period === value}
                onClick={() => {
                  returnToList.current = false;
                  setPast(historyAnchor(past, today, value));
                  setPeriod(value);
                  setPage(1);
                }}
                className={`journey-chip ${value === period ? "journey-chip--active" : ""}`}
              >
                {value === "week" ? "Theo tuần" : "Theo tháng"}
              </button>
            ))}
          </div>
        )}
      </div>

      {!isLoggedIn ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-soft/50 p-4">
          <p className="text-sm text-muted">
            Đăng nhập để xem lịch sử cảm xúc và tổng kết tuần/tháng của bạn.
          </p>
          {onGoToLogin && (
            <button
              type="button"
              onClick={onGoToLogin}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 py-2 text-xs font-semibold text-on-action hover:bg-action-hover transition-colors cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Đăng nhập ngay</span>
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-[44px_1fr_44px] items-center gap-2">
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-ink hover:border-accent hover:text-accent transition-colors cursor-pointer !min-h-0"
              aria-label="Khoảng trước"
              onClick={() => move(-1)}
            >
              <ArrowLeft size={16} />
            </button>
            <span
              className="min-w-0 text-center text-sm font-semibold text-ink text-balance"
              aria-live="polite"
            >
              {rangeLabel(anchor, period)}
            </span>
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-ink hover:border-accent hover:text-accent transition-colors disabled:opacity-35 cursor-pointer !min-h-0"
              aria-label="Khoảng sau"
              disabled={current}
              onClick={() => move(1)}
            >
              <ArrowRight size={16} />
            </button>
          </div>

          {!current && (
            <div className="mt-1 text-center">
              <button
                type="button"
                className="text-xs font-semibold text-accent hover:underline cursor-pointer !min-h-0 py-1.5"
                onClick={() => {
                  returnToList.current = false;
                  setPast(null);
                  setPage(1);
                }}
              >
                Về {period === "week" ? "tuần" : "tháng"} này
              </button>
            </div>
          )}

          {data && (
            <div className="mt-4 rounded-2xl border border-line/80 bg-surface-soft/55 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-sm text-ink">
                  {data.summary.total} lượt ghi nhận · {data.days} ngày có ghi nhận
                </p>
                <span className="text-xs text-muted">Giờ Việt Nam (UTC+7)</span>
              </div>

              {breakdown.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  {breakdown.map((entry) => (
                    <div key={entry.mood} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className="text-ink font-semibold">
                          {entry.mood}
                        </span>
                        <span className="text-muted tabular-nums">
                          {entry.count} lượt · {entry.percent}%
                        </span>
                      </div>
                      <div className="journey-mood-bar-track" aria-hidden="true">
                        <div
                          className="journey-mood-bar-fill"
                          style={{ width: `${entry.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-xs text-muted leading-relaxed">
                Tính mọi lượt check-in trong khoảng thời gian này, kể cả khi bạn
                chưa lưu lời gợi mở. Bộ lọc chỉ áp dụng cho danh sách bên dưới.
              </p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
            <h3
              ref={listTitle}
              tabIndex={-1}
              className="scroll-mt-28 font-display text-base font-bold text-ink"
            >
              Lịch sử cảm xúc
            </h3>
            <select
              aria-label="Lọc lịch sử theo cảm xúc"
              className={control + " w-full min-w-0 sm:w-auto"}
              value={mood}
              onChange={(e) => {
                returnToList.current = false;
                setMood(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Mọi cảm xúc</option>
              {MOODS_LIST.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.name}
                </option>
              ))}
            </select>
          </div>

          {data === undefined ? (
            <div
              role="status"
              aria-label="Đang tải lịch sử cảm xúc"
              className="mt-4 space-y-3 animate-pulse"
            >
              <div className="h-20 rounded-2xl bg-surface-soft" />
              {Array.from({ length: 3 }, (_, idx) => (
                <div
                  key={idx}
                  className="h-14 rounded-xl border border-line bg-surface-soft/50"
                />
              ))}
            </div>
          ) : data === null ? (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger flex flex-wrap items-center justify-between gap-2"
            >
              <span>Chưa tải được lịch sử cảm xúc.</span>
              <button
                type="button"
                className="font-semibold underline cursor-pointer !min-h-0"
                onClick={() => setReload((n) => n + 1)}
              >
                Thử lại
              </button>
            </div>
          ) : (
            <>
              <p role="status" className="mt-2.5 text-xs text-muted">
                {data.pagination.total > 0
                  ? `Hiển thị ${data.first}–${data.end} trong ${data.pagination.total} lượt`
                  : "0 lượt"}
                {mood && ` · ${mood}`}
              </p>

              {data.items.length ? (
                <ul className="mt-2 divide-y divide-line">
                  {data.items.map((item) => (
                    <li key={item.id} className="min-w-0 py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-full border border-accent/20 bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
                          {item.mood}
                        </span>
                        <time
                          dateTime={item.createdAt}
                          className="text-xs text-muted tabular-nums"
                        >
                          {stamp.format(new Date(item.createdAt))}
                        </time>
                      </div>
                      {item.actionDone && (
                        <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-success">
                          <CheckCircle2
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Đã hoàn thành hành động gợi ý</span>
                        </p>
                      )}
                      {item.note && (
                        <details className="text-sm mt-1">
                          <summary
                            className="min-h-9 cursor-pointer py-1.5 text-xs font-semibold text-accent"
                            aria-label={
                              "Tâm sự ngày " +
                              stamp.format(new Date(item.createdAt))
                            }
                          >
                            Tâm sự của bạn
                          </summary>
                          <p className="max-w-prose whitespace-pre-wrap rounded-xl border border-line bg-surface-soft p-3 text-sm leading-relaxed text-ink [overflow-wrap:anywhere]">
                            {item.note}
                          </p>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-line bg-surface-soft/45 p-5 text-center text-sm text-muted">
                  <p>
                    {mood
                      ? "Không có lượt ghi nhận phù hợp."
                      : "Bạn chưa ghi nhận cảm xúc trong khoảng này."}
                  </p>
                  {mood && (
                    <button
                      type="button"
                      className="mt-2 font-semibold text-accent underline cursor-pointer !min-h-0"
                      onClick={() => {
                        setMood("");
                        setPage(1);
                      }}
                    >
                      Bỏ lọc
                    </button>
                  )}
                </div>
              )}

              {data.pagination.pages > 1 && (
                <div
                  role="navigation"
                  aria-label="Phân trang lịch sử cảm xúc"
                  className="mt-4 grid grid-cols-2 items-center gap-2 sm:flex sm:justify-between"
                >
                  <button
                    type="button"
                    className={control}
                    disabled={page <= 1}
                    onClick={() => changePage(page - 1)}
                  >
                    Trang trước
                  </button>
                  <span className="order-first col-span-2 text-center text-xs font-medium text-muted sm:order-none tabular-nums">
                    Trang {page} / {data.pagination.pages}
                  </span>
                  <button
                    type="button"
                    className={control}
                    disabled={page >= data.pagination.pages}
                    onClick={() => changePage(page + 1)}
                  >
                    Trang sau
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
