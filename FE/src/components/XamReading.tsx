import { ReadingBalance } from "./ReadingBalance";
import { useEffect, useRef, useState } from "react";
import { apiRequest, ApiError, isSessionCurrent } from "../lib/api";
import { canReadDraw, parseReading, readingError, watchReading } from "../lib/xamReading";

type Props = {
  drawId: string;
  generation: number;
  topic: string;
  question?: string;
  onGoToMembership?: () => void;
};

export function XamReading(props: Props) {
  return <ReadingPanel key={JSON.stringify([props.generation, props.drawId, props.topic, props.question])} {...props} />;
}

type KeoProps = {
  sessionId: string;
  throwId: string;
  generation: number;
  initialReading?: unknown;
  onGoToMembership?: () => void;
};

export function KeoReading(props: KeoProps) {
  const readingAiEnabled = import.meta.env.VITE_READING_AI_ENABLED === "true";
  if (
    !canReadDraw(import.meta.env.PROD, true, props.sessionId, readingAiEnabled) ||
    !canReadDraw(import.meta.env.PROD, true, props.throwId, readingAiEnabled)
  ) return null;
  return <ReadingPanel key={JSON.stringify([props.generation, props.sessionId, props.throwId])} {...props} />;
}

function ReadingPanel(props: Props | KeoProps) {
  const { generation } = props;
  const keo = "throwId" in props;
  const initialData = keo ? props.initialReading : undefined;
  const pending = useRef<AbortController | null>(null);
  const [slow, setSlow] = useState(false);
  const [limited, setLimited] = useState(
    () => (initialData as { status?: string } | null | undefined)?.status === "INSUFFICIENT_EVIDENCE",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof readingError>>();
  const [reading, setReading] = useState<ReturnType<typeof parseReading> | undefined>(() => {
    if (!initialData) return undefined;
    try {
      return parseReading(initialData, keo ? "KEO" : "XAM");
    } catch {
      return undefined;
    }
  });
  useEffect(() => () => {
    pending.current?.abort();
    pending.current = null;
  }, []);

  const request = async () => {
    if (pending.current || reading || !isSessionCurrent(generation)) return;
    const controller = new AbortController();
    pending.current = controller;
    const current = () => pending.current === controller && isSessionCurrent(generation);
    setSlow(false);
    setBusy(true);
    const stop = watchReading(controller, () => {
      if (current()) setSlow(true);
    }, () => {
      if (!current()) return;
      pending.current = null;
      setBusy(false);
      setError(readingError(504));
    });
    setError(undefined);
    try {
      const endpoint = keo
        ? `/reflections/xin-keo/sessions/${props.sessionId}/throws/${props.throwId}/interpretation`
        : `/reflections/xin-xam/${props.drawId}/interpretation`;
      const data = await apiRequest<unknown>(endpoint, {
        method: "POST", signal: controller.signal,
        body: JSON.stringify(keo ? {} : { topic: props.topic, question: props.question?.trim() || undefined }),
      });
      if (current()) {
        const sections = parseReading(data, keo ? "KEO" : "XAM");
        setLimited((data as {status?: string}).status === "INSUFFICIENT_EVIDENCE");
        setReading(sections);
      }
    } catch (e) {
      if (current()) setError(e instanceof ApiError
        ? readingError(e.status, e.errors?.find(item => item.code?.startsWith("READING_"))?.code)
        : readingError(502));
    } finally {
      stop();
      if (current()) setBusy(false);
      if (pending.current === controller) pending.current = null;
    }
  };

  if (!isSessionCurrent(generation)) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-accent/30 bg-accent/5 p-5">
      <h3 className="font-display text-xl text-ink">Góc nhìn từ AI</h3>
      <ReadingBalance
        generation={generation}
        busy={busy}
        onGoToMembership={props.onGoToMembership}
      />
      {!reading && <p className="text-sm text-muted">{keo ? "Khi bạn yêu cầu, máy chủ có thể gửi tâm nguyện và hai mặt keo cho dịch vụ AI. Lời giải mới được lưu thành công sẽ dùng 1 lượt. Xem lại lời giải đã lưu không tốn lượt." : "Khi bạn bấm yêu cầu, máy chủ có thể gửi nội dung thẻ, chủ đề và câu hỏi cho dịch vụ AI, rồi lưu lời giải cùng lượt rút."}</p>}
      <div role="status" className="text-sm text-muted">
        {busy ? (slow ? (keo ? "AI đang xử lý lượt gieo. Bạn có thể xem lại hai mặt keo trong lúc chờ." : "AI đang cần thêm thời gian. Bạn có thể đọc tiếp thẻ xăm trong lúc chờ.") : "Đang luận giải…")
          : limited ? (keo ? "AI chưa đủ căn cứ để liên hệ lượt gieo với tâm nguyện này." : "AI chưa đủ căn cứ để liên hệ thẻ với câu hỏi này.") : error?.message || (reading ? "AI đã phản hồi. Bạn nên đối chiếu với hoàn cảnh thực tế." : "")}
      </div>
      {error && <p className="text-sm text-ink">{keo ? "Bạn vẫn có thể xem lại kết quả và ý nghĩa của lượt gieo." : "Bạn vẫn có thể đọc bài thơ và ý nghĩa gốc của thẻ này."}</p>}
      {reading?.map(([title, text], index) => index === 0 ? (
        <div key={title} className="space-y-2">
          <h4 className="font-semibold text-accent">{title}</h4>
          <p className="whitespace-pre-line break-words leading-relaxed">{text}</p>
        </div>
      ) : (
        <details key={title} className="border-t border-line">
          <summary className="cursor-pointer py-3 font-semibold text-accent focus-visible:outline-accent">{title}</summary>
          <p className="whitespace-pre-line break-words leading-relaxed pb-2">{text}</p>
        </details>
      ))}
      {!reading && (!error || error.retry) && (
        <button
          type="button"
          disabled={busy}
          onClick={request}
          className="tltl-btn-primary disabled:opacity-55 disabled:cursor-not-allowed"
        >
          {busy ? "Đang xử lý…" : error ? "Thử lại luận giải" : "Yêu cầu AI luận giải"}
        </button>
      )}
    </section>
  );
}
