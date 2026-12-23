import { ReadingBalance } from "./ReadingBalance";
import { useEffect, useRef, useState } from "react";
import { apiRequest, ApiError, isSessionCurrent } from "../lib/api";
import { parseReading, readingError, watchReading } from "../lib/xamReading";

type Props = { drawId: string; generation: number; topic: string; question?: string };

export function XamReading(props: Props) {
  return <ReadingPanel key={JSON.stringify([props.generation, props.drawId, props.topic, props.question])} {...props} />;
}

function ReadingPanel({ drawId, generation, topic, question }: Props) {
  const pending = useRef<AbortController | null>(null);
  const [slow, setSlow] = useState(false);
  const [limited, setLimited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof readingError>>();
  const [reading, setReading] = useState<ReturnType<typeof parseReading>>();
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
      const data = await apiRequest<unknown>(`/reflections/xin-xam/${drawId}/interpretation`, {
        method: "POST", signal: controller.signal,
        body: JSON.stringify({ topic, question: question?.trim() || undefined }),
      });
      if (current()) {
        const sections = parseReading(data);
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
      <ReadingBalance generation={generation} busy={busy} />
      {!reading && <p className="text-sm text-muted">Khi bạn bấm yêu cầu, máy chủ có thể gửi nội dung thẻ, chủ đề và câu hỏi cho dịch vụ AI, rồi lưu lời giải cùng lượt rút.</p>}
      <div role="status" className="text-sm text-muted">
        {busy ? (slow ? "AI đang cần thêm thời gian. Bạn có thể đọc tiếp thẻ xăm trong lúc chờ." : "Đang luận giải…")
          : limited ? "AI chưa đủ căn cứ để liên hệ thẻ với câu hỏi này." : error?.message || (reading ? "AI đã phản hồi. Bạn nên đối chiếu với hoàn cảnh thực tế." : "")}
      </div>
      {error && <p className="text-sm text-ink">Bạn vẫn có thể đọc bài thơ và ý nghĩa gốc của thẻ này.</p>}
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
        <button type="button" disabled={busy} onClick={request}
          className="min-h-11 rounded-full bg-action px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? "Đang xử lý…" : error ? "Thử lại luận giải" : "Yêu cầu AI luận giải"}
        </button>
      )}
    </section>
  );
}
