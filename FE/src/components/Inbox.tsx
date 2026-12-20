import {createPortal} from "react-dom";
import {useEffect,useRef,useState} from "react";
import {Bell,X,CheckCheck,Check,ArrowRight} from "lucide-react";
import {apiRequest,getSessionGeneration,isSessionCurrent} from "../lib/api";
import "../styles/Inbox.css";

type Item={id:string;title:string;message:string;created_at:string;is_read:boolean;target:"memorial"|"lunar"|null};
type Page={items:Item[];next:string|null;count:number};
const date=new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",dateStyle:"short",timeStyle:"short"});
export function Inbox({go}:{go:()=>void}){
  const modal=useRef<HTMLDialogElement>(null);
  const version=useRef(0);
  const [generation]=useState(getSessionGeneration);
  const [count,setCount]=useState(0);
  const [items,setItems]=useState<Item[]>([]);
  const [next,setNext]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  useEffect(()=>{
    async function poll(){
      if(document.hidden||modal.current?.open||!isSessionCurrent(generation))return;
      const n=++version.current;
      try{
        const data=await apiRequest<{count:number}>("/inbox/count");
        if(n===version.current&&isSessionCurrent(generation))setCount(data.count);
      }catch{/* Opening the dialog retries with visible feedback. */}
    }
    void poll();
    const timer=setInterval(poll,60000);
    document.addEventListener("visibilitychange",poll);
    return ()=>{version.current++;clearInterval(timer);document.removeEventListener("visibilitychange",poll)};
  },[generation]);
  async function update(after?:string,id?:string,visit?:Item["target"]){
    if(!isSessionCurrent(generation))return;
    const n=++version.current;
    const live=()=>version.current===n&&isSessionCurrent(generation);
    setBusy(true);setError(false);
    try{
      if(id){
        const res=await apiRequest<{count:number}>("/inbox/"+id+"/read",{method:"POST"});
        if(!live())return;
        setCount(res.count);
        setItems(old=>old.map(x=>id==="all"||id===x.id?{...x,is_read:true}:x));
        if(visit&&modal.current?.open){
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
        const page=await apiRequest<Page>("/inbox"+(after?"?after="+after:""));
        if(!live())return;
        setItems(old=>after?[...old,...page.items]:page.items);
        setNext(page.next);setCount(page.count);
      }
    }catch{if(live())setError(true)}
    finally{if(live())setBusy(false)}
  }
  return <>
    <button className="icon-control inbox-bell" aria-label={"Thông báo, "+count+" chưa đọc"} aria-haspopup="dialog"
      onClick={()=>{modal.current?.showModal();setItems([]);setNext(null);void update()}}>
      <Bell size={18}/>{count>0&&<span>{count>99?"99+":count}</span>}
    </button>
    {createPortal(<dialog ref={modal} className="inbox bg-surface text-ink" aria-labelledby="inbox-title">
      <header><h2 className="font-display" id="inbox-title">Thông báo</h2>
        <button aria-label="Đóng thông báo" onClick={()=>modal.current?.close()}><X size={19}/></button></header>
      <div className="inbox-tools"><span>{count} chưa đọc</span>
        <button disabled={busy||!count} onClick={()=>void update(undefined,"all")}><CheckCheck size={16}/>Đánh dấu tất cả đã đọc</button></div>
      <div className="inbox-list" aria-busy={busy}>
        {items.map(x=><article key={x.id} data-unread={!x.is_read}>
          <h3>{x.title}</h3><p>{x.message}</p>
          <time dateTime={x.created_at}>{date.format(new Date(x.created_at))} · Giờ Việt Nam</time>
          <div>{!x.is_read&&<button disabled={busy} onClick={()=>void update(undefined,x.id)}><Check size={15}/>Đánh dấu đã đọc</button>}
          {x.target&&<button disabled={busy} onClick={()=>void update(undefined,x.id,x.target)}>{x.target==="memorial"?"Xem ngày giỗ":"Xem lịch"}<ArrowRight size={15}/></button>}</div>
        </article>)}
        {error?<div role="alert">Chưa cập nhật được thông báo.<button onClick={()=>void update()}>Tải lại</button></div>:
        busy?<p role="status">Đang tải…</p>:!items.length?<p>Chưa có thông báo nào.</p>:
        next&&<button onClick={()=>void update(next)}>Xem thêm</button>}
      </div>
    </dialog>,document.body)}
  </>;
}
