import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, LoaderCircle } from "lucide-react";
import { apiRequest, getSessionGeneration, isSessionCurrent } from "../lib/api";
import { MOODS_LIST } from "../data/moodCatalog";
import { useLocalDay } from "../hooks/useLocalDay";
import { historyAnchor, historyCounts, historyWindow } from "../lib/moodHistory";
import { rangeLabel, shiftPeriod, startOfPeriod, type Period } from "../lib/moodPeriod";

type History = {
  summary: {total:number; byMood:{mood:string;count:number}[]; byDay:{day:string;count:number}[]};
  items: {id:string;mood:string;createdAt:string;note:string|null;actionDone:boolean}[];
  pagination: {pageSize:number;page:number;pages:number;total:number};
};
const stamp = new Intl.DateTimeFormat("vi-VN", {timeZone:"Asia/Ho_Chi_Minh",dateStyle:"medium",timeStyle:"short"});
const control = "min-h-11 rounded-xl border border-line px-3 text-sm text-ink disabled:opacity-40";
export function MoodHistoryPanel({isLoggedIn}:{isLoggedIn:boolean}) {
  const today=useLocalDay(true);
  const [period,setPeriod]=useState<Period>("week");
  const [past,setPast]=useState<string|null>(null);
  const anchor=past??today;
  const current=startOfPeriod(anchor,period)>=startOfPeriod(today,period);
  const [mood,setMood]=useState("");
  const [page,setPage]=useState(1);
  const [reload,setReload]=useState(0);
  const [result,setResult]=useState<{key:string;data:(History & {days:number;first:number;end:number})|null}>();
  const params=new URLSearchParams({period,anchor,page:String(page),pageSize:"20"});
  if(mood)params.set("mood",mood);
  const query=params.toString();
  const generation=getSessionGeneration();
  const key=JSON.stringify([generation,query,reload]);
  const data=result?.key===key?result.data:undefined;
  useEffect(()=>{
    if(!isLoggedIn)return;
    const controller=new AbortController();
    const valid=()=>!controller.signal.aborted&&isSessionCurrent(generation);
    apiRequest<History>("/mood/check-ins/history?"+query,{signal:controller.signal,cache:"no-store"})
      .then(value=>{
        if(!valid())return;
        const {pageSize,total,pages}=value.pagination;
        const {target,first,end}=historyWindow(page,pageSize,total);
        if(page!==target){setPage(target);return}
        const days=historyCounts(value.summary,mood,total);
        if(value.pagination.page!==page || pageSize!==20 || pages!==Math.ceil(total/pageSize) ||
          value.items.length!==(total ? end-first+1 : 0) ||
          value.items.some(item=>!Number.isFinite(Date.parse(item.createdAt)) || (mood && item.mood!==mood)))
          throw new Error("Invalid history page");
        setResult({key,data:{...value,days,first,end}});
      })
      .catch(()=>{if(valid())setResult({key,data:null})});
    return ()=>controller.abort();
  },[isLoggedIn,generation,key,query,page,mood]);
  const listTitle = useRef<HTMLHeadingElement>(null);
  const returnToList = useRef(false);
  useEffect(() => {
    if (!returnToList.current || data === undefined) return;
    returnToList.current = false;
    listTitle.current?.focus({preventScroll:true});
    listTitle.current?.scrollIntoView({block:"start"});
  }, [data]);
  function changePage(next:number) {
    returnToList.current = true;
    setPage(next);
  }
  function move(delta:-1|1){
    returnToList.current=false;
    const next=shiftPeriod(anchor,period,delta,today);
    setPast(next===today?null:next);
    setPage(1);
  }
  return <section className="mb-10 min-w-0 rounded-3xl border border-line bg-surface p-4 sm:p-7 text-ink" aria-labelledby="mood-history-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="mood-history-title" className="font-display text-xl font-semibold">Tổng kết cảm xúc</h2>
      {isLoggedIn&&<div className="flex gap-2" role="group" aria-label="Khoảng thời gian">
        {(["week","month"] as const).map(value=><button key={value} type="button" aria-pressed={period===value}
          onClick={()=>{returnToList.current=false;setPast(historyAnchor(past,today,value));setPeriod(value);setPage(1)}}
          className={control+(value===period?" bg-accent-soft text-accent border-accent":"")}>
          {value==="week"?"Theo tuần":"Theo tháng"}
        </button>)}
      </div>}
    </div>
    {!isLoggedIn?<p className="mt-3 text-sm text-muted">Đăng nhập để xem lịch sử cảm xúc của bạn.</p>:<>
      <div className="mt-4 grid grid-cols-[44px_1fr_44px] items-center gap-1">
        <button type="button" className={control} aria-label="Khoảng trước" onClick={()=>move(-1)}><ArrowLeft size={16}/></button>
        <span className="min-w-0 text-center text-sm font-medium text-balance" aria-live="polite">{rangeLabel(anchor,period)}</span>
        <button type="button" className={control} aria-label="Khoảng sau" disabled={current} onClick={()=>move(1)}><ArrowRight size={16}/></button>
      </div>
      {!current&&<button type="button" className="min-h-11 text-sm text-accent" onClick={()=>{returnToList.current=false;setPast(null);setPage(1)}}>Về {period==="week"?"tuần":"tháng"} này</button>}
      {data&&<div className="mt-3 rounded-2xl bg-surface-soft p-4">
        <p className="font-semibold">{data.summary.total} lượt ghi nhận · {data.days} ngày có ghi nhận</p>
        <div className="flex flex-wrap gap-2">{data.summary.byMood.filter(x=>x.count>0).map(x=>
          <span key={x.mood} className="mt-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm">{x.mood} · {x.count}</span>)}</div>
        <p className="mt-2 text-xs text-muted">Tính mọi lượt ghi nhận theo giờ Việt Nam, kể cả khi bạn chưa lưu lời gợi mở. Bộ lọc chỉ áp dụng cho danh sách bên dưới.</p>
      </div>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <h3 ref={listTitle} tabIndex={-1} className="scroll-mt-28 font-semibold">Lịch sử cảm xúc</h3>
        <select aria-label="Lọc lịch sử theo cảm xúc" className={control+" w-full min-w-0 bg-surface sm:w-auto"} value={mood} onChange={e=>{returnToList.current=false;setMood(e.target.value);setPage(1)}}>
          <option value="">Mọi cảm xúc</option>
          {MOODS_LIST.map(x=><option key={x.key} value={x.key}>{x.name}</option>)}
        </select>
      </div>
      {data===undefined?<p role="status" className="mt-4 flex gap-2 text-sm"><LoaderCircle size={16} className="animate-spin"/>Đang tải lịch sử…</p>
        :data===null?<div role="alert" className="mt-4 text-sm">Chưa tải được lịch sử cảm xúc. <button type="button" className="min-h-11 text-accent underline" onClick={()=>setReload(n=>n+1)}>Thử lại</button></div>
        :<>
          <p role="status" className="mt-2 text-sm text-muted">
            {data.pagination.total>0 ? `Hiển thị ${data.first}–${data.end} trong ${data.pagination.total} lượt` : "0 lượt"}
            {mood && ` · ${mood}`}
          </p>
          {data.items.length?<ul className="mt-2 divide-y divide-line">{data.items.map(item=>
            <li key={item.id} className="min-w-0 py-4">
              <div className="flex flex-wrap justify-between gap-2"><strong>{item.mood}</strong><time dateTime={item.createdAt} className="text-sm text-muted">{stamp.format(new Date(item.createdAt))}</time></div>
              {item.actionDone&&<p className="mt-1 text-sm text-muted">Đã hoàn thành hành động gợi ý</p>}
              {item.note&&<details className="text-sm"><summary className="min-h-11 cursor-pointer py-3 font-medium text-accent" aria-label={"Tâm sự ngày "+stamp.format(new Date(item.createdAt))}>Tâm sự của bạn</summary>
                <p className="max-w-prose whitespace-pre-wrap rounded-xl bg-surface-soft p-3 text-base leading-7 [overflow-wrap:anywhere]">{item.note}</p></details>}
            </li>)}</ul>:<p className="mt-4 rounded-xl bg-surface-soft p-4 text-center text-sm leading-6 text-muted">{mood?"Không có lượt ghi nhận phù hợp.":"Bạn chưa ghi nhận cảm xúc trong khoảng này."}
              {mood&&<button type="button" className="mx-auto block min-h-11 px-3 font-semibold text-accent underline" onClick={()=>{setMood("");setPage(1)}}>Bỏ lọc</button>}</p>}
          {data.pagination.pages>1&&<div role="navigation" aria-label="Phân trang lịch sử cảm xúc" className="mt-3 grid grid-cols-2 items-center gap-2 sm:flex sm:justify-between">
            <button type="button" className={control} disabled={page<=1} onClick={()=>changePage(page-1)}>Trang trước</button>
            <span className="order-first col-span-2 text-center text-sm sm:order-none">Trang {page} / {data.pagination.pages}</span>
            <button type="button" className={control} disabled={page>=data.pagination.pages} onClick={()=>changePage(page+1)}>Trang sau</button>
          </div>}
        </>}
    </>}
  </section>;
}
