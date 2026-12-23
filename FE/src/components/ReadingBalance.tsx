import {useEffect, useState} from "react";
import {apiRequest,isSessionCurrent} from "../lib/api";
import {parseBalance, type Balance} from "../lib/readingBalance";

export function ReadingBalance({generation,busy}:{generation:number;busy:boolean}) {
  const [value,setValue]=useState<Balance|null>();
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if(busy || !isSessionCurrent(generation)) return;
    let closed=false, seq=0, timer:number|undefined, controller:AbortController|undefined;
    const refresh=async()=>{
      if(closed || !isSessionCurrent(generation)) return;
      const current=++seq;
      window.clearTimeout(timer);
      controller?.abort();
      controller=new AbortController();
      const valid=()=>!closed && current===seq && isSessionCurrent(generation);
      try {
        const data=parseBalance(await apiRequest<unknown>("/reflections/reading-balance",{signal:controller.signal,cache:"no-store"}));
        if(!valid())return;
        setValue(data);
        timer=window.setTimeout(refresh,Math.min(data.resetInMs+500,data.pending?15000:86400000));
      } catch {if(valid())setValue(null)}
    };
    const visible=()=>{if(!document.hidden)void refresh()};
    void refresh();
    document.addEventListener("visibilitychange",visible);
    return ()=>{closed=true;controller?.abort();window.clearTimeout(timer);document.removeEventListener("visibilitychange",visible)};
  },[generation,busy,retry]);
  if(!isSessionCurrent(generation))return null;
  if(busy)return <p className="text-sm text-muted">Lượt sẽ được cập nhật sau khi xử lý.</p>;
  if(!value)return <div className="text-sm text-muted">{value===null?<>Chưa tải được số lượt. <button type="button" className="underline" onClick={()=>setRetry(n=>n+1)}>Tải lại hạn mức</button></>:"Đang xem số lượt hôm nay…"}</div>;
  return <div className="space-y-1 rounded-xl border border-accent/20 p-3 text-sm" role="status">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-semibold text-ink">{value.tier==="TAM_AN"?"Hội viên Tâm An":"Tài khoản miễn phí"}</span>
      <strong className="text-accent">Còn {value.remaining}/{value.limit} lượt AI</strong>
    </div>
    <p className="text-muted">Dùng chung cho xin xăm và xin keo. Làm mới lúc 00:00 giờ Việt Nam.</p>
    {value.pending>0 && <p>Đang giữ {value.pending} lượt cho yêu cầu đang xử lý.</p>}
    {!value.remaining && <p>Bạn vẫn có thể xem lại lời luận đã lưu miễn phí.</p>}
    {!value.remaining && !value.pending && value.tier==="FREE" && <a href="/membership" target="_blank" rel="noopener noreferrer" className="inline-block py-2 font-semibold text-accent underline">Xem gói Tâm An · 10 lượt mỗi ngày ↗</a>}
  </div>;
}
