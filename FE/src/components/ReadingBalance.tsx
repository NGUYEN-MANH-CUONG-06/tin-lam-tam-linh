import { useEffect, useState } from "react";
import { apiRequest, isSessionCurrent } from "../lib/api";
import { parseBalance, type Balance } from "../lib/readingBalance";

export function ReadingBalance({
  generation,
  busy,
  onGoToMembership,
}: {
  generation: number;
  busy: boolean;
  onGoToMembership?: () => void;
}) {
  if (!isSessionCurrent(generation)) return null;
  if (busy) {
    return (
      <p role="status" className="text-sm text-muted">
        Lượt sẽ được cập nhật sau khi xử lý.
      </p>
    );
  }
  return (
    <CurrentBalance
      key={generation}
      generation={generation}
      onGoToMembership={onGoToMembership}
    />
  );
}

function CurrentBalance({
  generation,
  onGoToMembership,
}: {
  generation: number;
  onGoToMembership?: () => void;
}) {
  const [value, setValue] = useState<Balance | null>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let closed = false;
    let seq = 0;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    const refresh = async () => {
      if (closed || !isSessionCurrent(generation)) return;
      const current = ++seq;
      window.clearTimeout(timer);
      controller?.abort();
      const request = new AbortController();
      controller = request;
      const valid = () =>
        !closed &&
        current === seq &&
        !request.signal.aborted &&
        isSessionCurrent(generation);
      setValue(undefined);
      timer = window.setTimeout(() => {
        if (!valid()) return;
        request.abort();
        setValue(null);
      }, 10000);
      try {
        const data = parseBalance(
          await apiRequest<unknown>("/reflections/reading-balance", {
            signal: request.signal,
            cache: "no-store",
          }),
        );
        if (!valid()) return;
        window.clearTimeout(timer);
        setValue(data);
        timer = window.setTimeout(
          refresh,
          Math.min(data.resetInMs + 500, data.pending ? 15000 : 86400000),
        );
      } catch {
        if (!valid()) return;
        window.clearTimeout(timer);
        setValue(null);
      }
    };

    const visible = () => {
      if (!document.hidden) void refresh();
    };
    const handleCommerceUpdated = () => {
      void refresh();
    };

    void refresh();
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("tltl:commerce-updated", handleCommerceUpdated);
    return () => {
      closed = true;
      controller?.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("tltl:commerce-updated", handleCommerceUpdated);
    };
  }, [generation, retry]);

  if (!isSessionCurrent(generation)) return null;
  if (!value) {
    return (
      <div className="text-sm text-muted">
        {value === null ? (
          <>
            Chưa tải được số lượt.{" "}
            <button
              type="button"
              className="underline cursor-pointer"
              onClick={() => setRetry((n) => n + 1)}
            >
              Tải lại hạn mức
            </button>
          </>
        ) : (
          "Đang xem số lượt hôm nay…"
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1 rounded-xl border border-accent/20 bg-surface/60 p-3 text-sm" role="status">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-ink">
          {value.tier === "TAM_AN" ? "Hội viên Tâm An" : "Tài khoản miễn phí"}
        </span>
        <strong className="tabular-nums text-accent">
          Còn {value.remaining}/{value.limit} lượt AI
        </strong>
      </div>
      <p className="text-muted">
        Dùng chung cho xin xăm và xin keo. Làm mới lúc 00:00 giờ Việt Nam.
      </p>
      {value.pending > 0 && (
        <p>Đang giữ {value.pending} lượt cho yêu cầu đang xử lý.</p>
      )}
      {!value.remaining && (
        <p>Bạn vẫn có thể xem lại lời luận đã lưu miễn phí.</p>
      )}
      {!value.remaining && !value.pending && value.tier === "FREE" && (
        onGoToMembership ? (
          <button
            type="button"
            onClick={onGoToMembership}
            className="inline-flex min-h-10 items-center font-semibold text-accent underline underline-offset-2 cursor-pointer"
          >
            Xem gói Tâm An · 10 lượt mỗi ngày →
          </button>
        ) : (
          <a
            href="/membership"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block py-2 font-semibold text-accent underline"
          >
            Xem gói Tâm An · 10 lượt mỗi ngày ↗
          </a>
        )
      )}
    </div>
  );
}
