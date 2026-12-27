import {createPortal} from "react-dom";
import {useEffect,useRef,useState} from "react";
import {Bell,X,CheckCheck,Check,ArrowRight} from "lucide-react";
import {apiRequest,getSessionGeneration,isSessionCurrent} from "../lib/api";
import "../styles/Inbox.css";

type Item={id:string;title:string;message:string;created_at:string;is_read:boolean;target:"memorial"|"lunar"|null};
type Page={items:Item[];next:string|null;count:number};
const date=new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",dateStyle:"short",timeStyle:"short"});
function validCount(value:number){
  return Number.isSafeInteger(value)&&value>=0;
}
function checkPage(page:Page,after?:string){
  if(!page||!validCount(page.count)||!Array.isArray(page.items)||
    page.items.some(x=>!x||typeof x.id!=="string"||!x.id||
      typeof x.title!=="string"||typeof x.message!=="string"||
      typeof x.created_at!=="string"||!Number.isFinite(Date.parse(x.created_at))||
      typeof x.is_read!=="boolean"||![null,"lunar","memorial"].includes(x.target))||
    (page.next!==null&&(!page.next||page.next===after||page.next!==page.items.at(-1)?.id)))throw Error();
}
async function inboxRequest<T>(controller:AbortController,path:string,init:RequestInit={}){
  const deadline=window.setTimeout(()=>controller.abort(),20_000);
  try{
    const stopped=new Promise<never>((_,reject)=>{
      controller.signal.addEventListener("abort",()=>reject(new Error("cancelled")),{once:true});
    });
    return await Promise.race([stopped,apiRequest<T>(path,{...init,signal:controller.signal})]);
  }finally{window.clearTimeout(deadline)}
}
export function Inbox({go}:{go:()=>void}){
  const modal=useRef<HTMLDialogElement>(null);
  const version=useRef(0);
  const [generation]=useState(getSessionGeneration);
  const [count,setCount]=useState(0);
  const [items,setItems]=useState<Item[]>([]);
  const [next,setNext]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const activeRequest=useRef<AbortController|null>(null);
  const pollRequest=useRef<AbortController|null>(null);
  const opening=useRef(0);
  const [slow,setSlow]=useState(false);
  const [retryAfter,setRetryAfter]=useState<string>();
  const channel=useRef<BroadcastChannel|null>(null);
  const [outdated,setOutdated]=useState(false);
  const syncPending=useRef(false);
  const refreshCount=useRef<()=>void>(()=>{});
  useEffect(()=>{
    let disposed=false;
    async function poll(){
      if(disposed||activeRequest.current||pollRequest.current||document.hidden||
         (modal.current?.open&&!syncPending.current)||!isSessionCurrent(generation))return;
      syncPending.current=false;
      const controller=new AbortController();
      pollRequest.current=controller;
      const n=version.current;
      try{
        const data=await inboxRequest<{count:number}>(controller,"/inbox/count");
        if(n===version.current&&isSessionCurrent(generation)&&validCount(data.count))setCount(data.count);
      }catch{/* Opening the dialog retries with visible feedback. */}
      finally{
        if(pollRequest.current===controller){
          pollRequest.current=null;
          if(syncPending.current)void poll();
        }
      }
    }
    refreshCount.current=()=>{if(syncPending.current)void poll()};
    try{
      channel.current=new BroadcastChannel("tltl-inbox-v1");
      channel.current.onmessage=event=>{
        if(disposed||event.data!=="refresh"||!isSessionCurrent(generation))return;
        syncPending.current=true;
        if(modal.current?.open)setOutdated(true);
        void poll();
      };
    }catch{
      // Keep visibility and interval polling when channels are unavailable.
    }
    void poll();
    const timer=setInterval(poll,60000);
    document.addEventListener("visibilitychange",poll);
    return ()=>{
      disposed=true;
      channel.current?.close();
      channel.current=null;
      version.current++;
      activeRequest.current?.abort();
      pollRequest.current?.abort();
      pollRequest.current=null;
      clearInterval(timer);document.removeEventListener("visibilitychange",poll)};
  },[generation]);
  async function update(after?:string,id?:string,visit?:Item["target"]){
    if(activeRequest.current||!isSessionCurrent(generation))return;
    pollRequest.current?.abort();
    const controller=new AbortController();
    activeRequest.current=controller;
    const origin=opening.current;
    const n=++version.current;
    const live=()=>version.current===n&&isSessionCurrent(generation);
    const warning=window.setTimeout(()=>{if(live())setSlow(true)},5000);
    setSlow(false);
    if(!id&&!after)setOutdated(false);
    setBusy(true);setError("");setRetryAfter(undefined);
    try{
      if(id){
        if(!visit||!items.some(item=>item.id===id&&item.is_read)){
        const res=await inboxRequest<{count:number}>(controller,"/inbox/"+id+"/read",{method:"POST"});
        if(!live())return;
        if(!validCount(res.count))throw Error();
        setCount(res.count);
        setItems(old=>old.map(x=>id==="all"||id===x.id?{...x,is_read:true}:x));
        try{channel.current?.postMessage("refresh")}catch{/* Polling remains available. */}
        }
        if(visit&&origin===opening.current&&modal.current?.open){
          modal.current.close();
          go();
          let tries=0;
          const focus=()=>{
            if(!live())return;
            const el=document.getElementById("inbox-"+visit);
            if(el){el.focus({preventScroll:true});el.scrollIntoView({block:"center"})}
            else if(++tries<40)setTimeout(focus,75);
          };
          setTimeout(focus,120);
        }
      }else{
        const page=await inboxRequest<Page>(controller,"/inbox"+(after?"?after="+encodeURIComponent(after):""));
        if(!live())return;
        checkPage(page,after);
        setItems(old=>{
          const merged=new Map((after?old:[]).map(item=>[item.id,item]));
          for(const item of page.items){
            const read=merged.get(item.id)?.is_read;
            merged.set(item.id,read&&!item.is_read?{...item,is_read:true}:item);
          }
          return Array.from(merged.values());
        });
        setNext(page.next);setCount(page.count);
      }
    }catch{
      if(live()){
        setRetryAfter(after);
        setError(after?"Chưa tải được trang tiếp theo.":id?
          "Chưa xác nhận được trạng thái đã đọc. Hãy tải lại để kiểm tra.":"Chưa tải được thông báo.");
      }
    }
    finally{
      window.clearTimeout(warning);
      if(activeRequest.current===controller)activeRequest.current=null;
      if(live()){setSlow(false);setBusy(false);refreshCount.current()}
    }
  }
  return <>
    <button className="icon-control inbox-bell" aria-label={"Thông báo, "+count+" chưa đọc"} aria-haspopup="dialog"
      onClick={()=>{if(modal.current?.open)return;
        opening.current++;
        modal.current?.showModal();
        if(activeRequest.current)return;
        setItems([]);setNext(null);void update()}}>
      <Bell size={18}/>{count>0&&<span>{count>99?"99+":count}</span>}
    </button>
    {createPortal(<dialog ref={modal} className="inbox bg-surface text-ink" aria-labelledby="inbox-title">
      <header><h2 className="font-display" id="inbox-title">Thông báo</h2>
        <button aria-label="Đóng thông báo" onClick={()=>modal.current?.close()}><X size={19}/></button></header>
      <div className="inbox-tools"><span role="status">{count} chưa đọc</span>
        <button disabled={busy||!count} onClick={()=>void update(undefined,"all")}><CheckCheck size={16}/>Đánh dấu tất cả đã đọc</button></div>
      {outdated&&<button className="inbox-sync" disabled={busy} onClick={()=>void update()}>
        Có thay đổi ở tab khác · Tải lại danh sách
      </button>}
      <div className="inbox-list" aria-busy={busy}>
        {items.map(x=><article key={x.id} data-unread={!x.is_read}>
          <h3>{!x.is_read&&<span className="sr-only">Chưa đọc · </span>}{x.title}</h3><p>{x.message}</p>
          <time dateTime={x.created_at}>{date.format(new Date(x.created_at))} · Giờ Việt Nam</time>
          <div>{!x.is_read&&<button disabled={busy} aria-label={"Đánh dấu đã đọc: "+x.title} onClick={()=>void update(undefined,x.id)}><Check size={15}/>Đánh dấu đã đọc</button>}
          {x.target&&<button disabled={busy} onClick={()=>void update(undefined,x.id,x.target)}>{x.target==="memorial"?"Xem ngày giỗ":"Xem lịch"}<ArrowRight size={15}/></button>}</div>
        </article>)}
        {error?<div role="alert">{error}
          {retryAfter&&<button onClick={()=>void update(retryAfter)}>Thử lại trang này</button>}
          <button onClick={()=>void update()}>{retryAfter?"Tải lại từ đầu":"Tải lại"}</button></div>:
        busy?<p role="status">{slow?"Máy chủ phản hồi chậm. Bạn có thể đóng hộp thông báo trong lúc chờ.":"Đang cập nhật…"}</p>:!items.length?<p>Chưa có thông báo nào.</p>:
        next&&<button onClick={()=>void update(next)}>Xem thêm</button>}
      </div>
    </dialog>,document.body)}
  </>;
}
