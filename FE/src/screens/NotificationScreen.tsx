import { useState, useEffect } from "react";
import { loadPushKey } from "../data/pushService";
import { isSessionCurrent } from "../lib/api";
import { reminderStatus, type Delivery } from "../lib/reminderStatus";
import { MemorialPanel } from "../components/MemorialPanel";
import { milestones, type Anniversary } from "../lib/memorialForm";
import type { useLunarSync } from "../hooks/useLunarSync";
import {
  ArrowLeft,
  Clock,
  Flower2,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Card } from "../components/ui/card";
import { useReminderOverview } from "../hooks/useReminderOverview";
import { useReminderSettings } from "../hooks/useReminderSettings";

interface NotificationScreenProps {
  lunarSync: ReturnType<typeof useLunarSync>;
  currentUserEmail?: string;
  onBack: () => void;
  onGoToCalendar: () => void;
}

export function NotificationScreen({
  lunarSync,
  currentUserEmail,
  onBack,
  onGoToCalendar,
}: NotificationScreenProps) {
  const settings = useReminderSettings(currentUserEmail);
  const [delivery,setDelivery]=useState<Delivery | null>();
  useEffect(()=>{
    if(!currentUserEmail)return;
    let live=true, seq=0;
    const refresh=async()=>{
      if(document.hidden)return;
      const request=++seq;
      try{
        const result=await loadPushKey();
        if(live && request===seq && isSessionCurrent(result.generation))setDelivery(result.delivery??null);
      }catch{if(live && request===seq)setDelivery(null)}
    };
    void refresh();
    document.addEventListener("visibilitychange",refresh);
    return ()=>{live=false;document.removeEventListener("visibilitychange",refresh)};
  },[currentUserEmail]);

  const { upcoming: local } = useReminderOverview(currentUserEmail);
  const [rows,setRows]=useState<Anniversary[]>([]);
  const upcoming=[...local,...milestones(rows)].sort((a,b)=>a.daysAway-b.daysAway);

  return (
    <div className="screen-shell">
      <main className="page-container max-w-4xl">
        {/* Top Breadcrumb Nav */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 text-xs text-stone-600 dark:text-stone-400">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 hover:text-amber-800 dark:hover:text-amber-300 font-medium cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Quay lại Góc của tôi</span>
          </button>

          <Badge
            variant="outline"
            className="text-xs px-3 py-0.5 border-amber-500/40 text-amber-800 dark:text-amber-300 bg-amber-500/10 font-medium self-start sm:self-auto"
          >
            ✦ UỐNG NƯỚC NHỚ NGUỒN · VẸN TRÒN ĐẠO HIẾU
          </Badge>
        </div>

        {/* Hero Magazine Section */}
        <section className="mb-8 p-6 sm:p-8 rounded-3xl border border-amber-500/30 bg-gradient-to-br from-surface via-surface to-amber-500/[0.04] shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-amber-500/10 to-transparent pointer-events-none rounded-bl-full" />

          <div className="relative z-10 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-amber-800 dark:text-amber-300">
                CHUÔNG NHẮC NẾP NHÀ
              </span>
              <span className="text-xs text-stone-400">·</span>
              <span className="text-xs text-stone-500">Giữ Gìn Đạo Hiếu</span>
            </div>

            <h1 className="page-title font-display text-2xl sm:text-3xl font-bold text-ink">
              Nhắc Lịch Văn Hóa & Nếp Nhà
            </h1>

            <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed max-w-2xl">
              “Chim có tổ, người có tông”. Đặt lời nhắc những dịp sóc vọng và tiết lễ quan trọng
              để gia đình chủ động chuẩn bị, gìn giữ nếp sinh hoạt văn hóa.
            </p>
          </div>
        </section>

        <p role="status">{lunarSync.status}</p>
        {lunarSync.pending.map(key => (
          <button key={key} type="button" className="underline p-2" disabled={lunarSync.busy}
            onClick={() => void lunarSync.sync({key, enabled:true})}>
            Lưu nhắc {key === "firstDay" ? "Mùng Một" : "ngày Rằm"} vào tài khoản
          </button>
        ))}

        <div className="space-y-6">
          <section id="inbox-lunar" tabIndex={-1} className="p-6 rounded-3xl border border-line bg-surface shadow-xs">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-line">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-800 dark:text-amber-300">
                  <Flower2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base sm:text-lg text-ink">
                    Nhắc chu kỳ Sóc Vọng (Hàng tháng)
                  </h2>
                  <p className="text-xs text-stone-500">
                    {currentUserEmail ? reminderStatus(delivery,"lunar") : "Lựa chọn chỉ lưu trên trình duyệt này. Đăng nhập để đồng bộ lịch."}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-surface-soft border border-line cursor-pointer hover:border-amber-500/40 transition-colors">
                <input
                  type="checkbox"
                  disabled={lunarSync.busy}
                  checked={settings.firstDay}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    void lunarSync.sync({ key: "firstDay", enabled: checked });
                  }}
                  className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                />
                <div>
                  <span className="font-bold text-ink block">Mùng Một (Lễ Sóc)</span>
                  <span className="text-stone-500 text-[11px] leading-relaxed">
                    Nhắc thay chén nước thanh tịnh, thắp nén hương trầm cầu tháng mới bình an.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-surface-soft border border-line cursor-pointer hover:border-amber-500/40 transition-colors">
                <input
                  type="checkbox"
                  disabled={lunarSync.busy}
                  checked={settings.fullMoon}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    void lunarSync.sync({ key: "fullMoon", enabled: checked });
                  }}
                  className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                />
                <div>
                  <span className="font-bold text-ink block">Ngày Rằm (Lễ Vọng)</span>
                  <span className="text-stone-500 text-[11px] leading-relaxed">
                    Nhắc ngày trăng tròn sum họp gia đình, dâng hoa quả tươi và ăn bữa cơm chay nhẹ nhàng.
                  </span>
                </div>
              </label>
            </div>
          </section>


          {currentUserEmail && <MemorialPanel status={reminderStatus(delivery,"memorial")} rows={rows} onRows={setRows}/>}
          {/* Card 3: Sự kiện trong 60 ngày tới */}
          <section className="p-6 rounded-3xl border border-line bg-surface shadow-xs">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-line">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-700" />
                <h2 className="font-display font-bold text-base sm:text-lg text-ink">
                  Dấu Mốc Trong 60 Ngày Tới
                </h2>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl border-line text-xs"
                onClick={onGoToCalendar}
              >
                Mở lịch văn hóa toàn diện →
              </Button>
            </div>

            {upcoming.length === 0 ? (
              <p className="text-xs text-stone-500 py-3">
                Chưa có lời nhắc nào trong 60 ngày tới. Bạn có thể bật nhắc ngày Sóc Vọng hoặc xem lịch văn hóa.
              </p>
            ) : (
              <ul className="divide-y divide-line text-xs">
                {upcoming.map((item) => (
                  <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <p className="font-bold text-ink text-sm">{item.title}</p>
                      <p className="text-stone-500 mt-0.5">
                        {item.date.toLocaleDateString("vi-VN")}
                      </p>
                    </div>
                    <Badge variant="outline" className="border-amber-500/30 text-amber-800 dark:text-amber-300 bg-amber-500/10 font-medium">
                      {item.daysAway === 0 ? "Hôm nay" : `Còn ${item.daysAway} ngày`}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
