import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import "./withdraw.css";

interface WithdrawModalProps {
  isOpen: boolean;
  itemTitle: string;
  itemTypeLabel?: string;
  kind?: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

const choices: Record<string, [string, ...string[]]> = {
  prayers: ["Văn khấn", "Bổ sung nguồn và vị trí trích dẫn", "Rà soát lời khấn", "Sửa nghi lễ liên kết", "Làm rõ hoàn cảnh sử dụng"],
  rituals: ["Nghi lễ", "Sửa trình tự hành lễ", "Bổ sung lễ vật cần chuẩn bị", "Cập nhật ảnh minh họa", "Kiểm tra nguồn tư liệu"],
  culture: ["Kho văn hóa", "Bổ sung nguồn tư liệu", "Kiểm tra thông tin văn hóa", "Sửa chú thích ảnh", "Rà soát bố cục bài viết"],
  calendar: ["Lịch sự kiện", "Đính chính ngày diễn ra", "Kiểm tra ngày âm lịch", "Sửa địa điểm tổ chức", "Bổ sung nguồn sự kiện"],
  xam: ["Danh mục xin xăm", "Đối chiếu nguyên văn quẻ", "Rà soát lời giải", "Kiểm tra số quẻ", "Bổ sung nguồn trích dẫn"],
  signals: ["Lời chiêm nghiệm", "Điều chỉnh giọng văn", "Làm rõ thông điệp", "Rà soát cách diễn đạt", "Sửa lỗi chính tả"],
};

export function WithdrawModal(props: WithdrawModalProps) {
  return props.isOpen ? <Withdrawal key={props.kind + "/" + props.itemTitle} {...props} /> : null;
}

function Withdrawal({ kind, itemTitle, itemTypeLabel, onClose, onConfirm }: WithdrawModalProps) {
  const [label, ...options] = choices[kind || (itemTypeLabel === "lời chiêm nghiệm" ? "signals" : "")] ||
    [itemTypeLabel || "Nội dung", "Bổ sung thông tin", "Sửa lỗi chính tả"];
  const modal = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const lock = useRef(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const note = reason.trim();
  const n = note.length;
  const valid = n >= 8 && n <= 500;
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    input.current?.focus({preventScroll:true});
    return () => el.close();
  }, []);
  function close() { if (!lock.current) onClose(); }
  function change(value: string) { setReason(value); setError(""); }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await onConfirm(note);
      onClose();
    } catch (err) {
      lock.current = false;
      setBusy(false);
      setError(err instanceof Error && err.message ? err.message : "Chưa rút được bài. Hãy thử lại.");
    }
  }
  return (
    <dialog ref={modal} className="wd-dialog" aria-labelledby="wd-title" aria-describedby="wd-info"
      onCancel={e => { e.preventDefault(); close(); }}
      onKeyDown={e => e.stopPropagation()}>
      <form onSubmit={submit}>
        <header>
          <div><small>{label}</small><h2 id="wd-title">Rút yêu cầu duyệt?</h2></div>
          <button type="button" aria-label="Đóng" disabled={busy} onClick={close}><X size={20}/></button>
        </header>
        <div className="wd-body">
          <strong>{itemTitle}</strong>
          <p id="wd-info">Bài sẽ rời hàng chờ duyệt và trở về Bản nháp. Bạn có thể chỉnh sửa rồi gửi duyệt lại.</p>
          <div role="group" aria-label="Gợi ý lý do">
            <b>Gợi ý lý do</b>
            <div className="wd-options">{options.map(option => {
              const used = reason.includes(option);
              return <button type="button" key={option} disabled={busy || used}
                onClick={() => { change(note ? note + ". " + option : option); input.current?.focus(); }}>
                {used ? "✓ " : "+ "}{option}
              </button>;
            })}</div>
          </div>
          <label htmlFor="wd-note">Lý do rút bài (bắt buộc)</label>
          <textarea ref={input} id="wd-note" required rows={3} readOnly={busy} value={reason}
            placeholder="Nhập lý do hoặc chọn gợi ý ở trên…" aria-describedby="wd-guide wd-count"
            aria-invalid={!!reason && !valid} onChange={e => change(e.target.value)}/>
          <div id="wd-guide">Từ 8 đến 500 ký tự, bỏ qua khoảng trắng ở hai đầu.</div>
          <div id="wd-count" aria-live="polite">{n}/500 ký tự
            {n < 8 ? " · Cần thêm " + (8-n) + " ký tự" : n > 500 ? " · Cần bớt " + (n-500) + " ký tự" : ""}
          </div>
        </div>
        <footer>
          {error && <div role="alert">{error}</div>}
          <div><button type="button" disabled={busy} onClick={close}>Hủy bỏ</button>
          <button type="submit" disabled={!valid || busy}><RotateCcw size={16}/>{busy ? "Đang rút bài…" : "Xác nhận rút bài"}</button></div>
        </footer>
      </form>
    </dialog>
  );
}
