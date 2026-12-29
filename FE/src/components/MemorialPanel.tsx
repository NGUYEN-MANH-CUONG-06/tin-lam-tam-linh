import {useEffect,useRef,useState} from "react";
import {CalendarDays,Plus,X} from "lucide-react";
import {apiRequest,getSessionGeneration,isSessionCurrent} from "../lib/api";
import {blank,maximum,payload,type Entry,type Anniversary} from "../lib/memorialForm";
import "../styles/MemorialPanel.css";

const base="/memorial-anniversaries";
async function memorialRequest<T>(controller:AbortController,path:string,init:RequestInit={}){
  const timer=window.setTimeout(()=>controller.abort(),20_000);
  try{
    const stopped=new Promise<never>((_,reject)=>{
      controller.signal.addEventListener("abort",()=>reject(new Error("cancelled")),{once:true});
    });
    return await Promise.race([stopped,apiRequest<T>(path,{...init,signal:controller.signal})]);
  }finally{window.clearTimeout(timer)}
}
function validRow(x:Anniversary){
  return !!x && typeof x.id==="string" && !!x.id.trim() &&
    [x.fullName,x.relationship,x.note,x.time].every(v=>typeof v==="string") &&
    (x.calendar==="LUNAR"||x.calendar==="SOLAR") &&
    Number.isInteger(x.month)&&x.month>=1&&x.month<=12&&Number.isInteger(x.day)&&x.day>=1&&x.day<=maximum(x) &&
    Array.isArray(x.offsets)&&x.offsets.every(Number.isInteger) &&
    (!x.upcoming||typeof x.upcoming.date==="string");
}
function checkedRows(rows:Anniversary[]){
  if(!Array.isArray(rows)||!rows.every(validRow)||new Set(rows.map(x=>x.id)).size!==rows.length)throw Error();
  return rows;
}
function matches(a:Entry,b:Entry){
  return JSON.stringify(payload(a))===JSON.stringify(payload(b));
}
const dayMs=86_400_000;
const vietnamDay=()=>Math.floor((Date.now()+7*3600000)/dayMs);
function nextMemorial(date:string|undefined,today:number){
  if(!date || !/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
  const stamp=Date.parse(date+"T00:00:00Z");
  if(!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==date)return null;
  const days=stamp/dayMs-today;
  if(days<0)return null;
  return {label:days===0?"Hôm nay":days===1?"Ngày mai":"Còn "+days+" ngày",
    date,display:date.split("-").reverse().join("/")};
}
export function MemorialPanel({rows,onRows,status}:{status:string;rows:Anniversary[];onRows:(rows:Anniversary[])=>void}){
  const [today,setToday]=useState(vietnamDay);
  useEffect(()=>{
    const sync=()=>setToday(vietnamDay());
    const timer=window.setInterval(sync,30_000);
    document.addEventListener("visibilitychange",sync);
    return ()=>{
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",sync);
    };
  },[]);
  const [loading,load]=useState(true);
  const [failed,fail]=useState(false);
  const [refresh,reload]=useState(0);
  const [busy,lock]=useState(false);
  const [message,say]=useState("");
  const [error,warn]=useState("");
  const [draft,set]=useState<Entry>(blank);
  const [id,select]=useState("");
  const [deleting,remove]=useState(false);
  const modal=useRef<HTMLDialogElement>(null);
  const submitting=useRef(false);
  const generation=useRef(getSessionGeneration());
  const writing=useRef<AbortController|null>(null);
  const [uncertain,checkAgain]=useState(false);
  useEffect(()=>()=>writing.current?.abort(),[]);
  useEffect(()=>{
    const controller=new AbortController();
    let live=true;
    load(true);fail(false);
    memorialRequest<Anniversary[]>(controller,base).then(checkedRows).then(data=>{
      if(live && isSessionCurrent(generation.current))onRows(data);
    }).catch(()=>{if(live)fail(true)}).finally(()=>{if(live)load(false)});
    return ()=>{live=false;controller.abort()};
  },[refresh,onRows]);
  const initialEntry=useRef<Entry>(blank);
  const [editing,setEditing]=useState(false);
  const [confirmDiscard,setConfirmDiscard]=useState(false);
  const dirty=editing && !deleting &&
    JSON.stringify(payload(draft))!==JSON.stringify(payload(initialEntry.current));
  useEffect(()=>{
    if(!dirty)return;
    const beforeLeave=(event:BeforeUnloadEvent)=>{
      if(!modal.current?.open)return;
      event.preventDefault();
      event.returnValue="";
    };
    window.addEventListener("beforeunload",beforeLeave);
    return ()=>window.removeEventListener("beforeunload",beforeLeave);
  },[dirty]);
  function requestClose(){
    if(submitting.current)return;
    if(dirty){
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    modal.current?.close();
  }
  function forceClose(){
    if(submitting.current)return;
    setConfirmDiscard(false);
    modal.current?.close();
  }
  function open(x?:Anniversary,del=false){
    initialEntry.current=x?payload(x):blank;
    checkAgain(false);
    setConfirmDiscard(false);
    setEditing(!del);
    set(initialEntry.current);select(x?.id||"");remove(del);warn("");say("");
    modal.current?.showModal();
    modal.current?.querySelector(".mem-scroll")?.scrollTo(0,0);
  }
  async function save(){
    if(submitting.current || !isSessionCurrent(generation.current))return;
    if(!deleting && !draft.fullName.trim())return warn("Hãy nhập họ tên người được tưởng nhớ.");
    if(!deleting && draft.day>maximum(draft))return warn("Ngày không hợp lệ. Hãy chọn lại ngày.");
    submitting.current=true;lock(true);warn("");
    try{
      const controller=new AbortController();
      writing.current=controller;
      if(uncertain){
        const latest=checkedRows(await memorialRequest<Anniversary[]>(controller,base));
        if(!modal.current||!isSessionCurrent(generation.current))return;
        onRows(latest);
        const found=latest.find(x=>x.id===id);
        const confirmed=deleting?!found:id?found && matches(found,draft):
          latest.some(x=>!rows.some(old=>old.id===x.id)&&matches(x,draft));
        if(confirmed){
          say(deleting?"Ngày giỗ không còn trong danh sách.":"Danh sách đã có ngày giỗ khớp với nội dung bạn nhập.");
          modal.current.close();
        }else if(id && (!found||!matches(found,initialEntry.current))){
          warn("Ngày giỗ đã thay đổi hoặc bị xóa. Hãy đóng biểu mẫu để kiểm tra danh sách mới.");
        }else{
          checkAgain(false);
          warn("Chưa thấy thay đổi trong danh sách. Hãy kiểm tra trước khi gửi lại.");
        }
        return;
      }
      const result=await memorialRequest<Anniversary>(controller,base+(id?"/"+id:""),{
        method:deleting?"DELETE":id?"PUT":"POST",
        body:deleting?undefined:JSON.stringify(payload(draft))
      });
      if(!isSessionCurrent(generation.current)||!modal.current)return;
      if(!result?.id || (id && result.id!==id) || (!id && rows.some(x=>x.id===result.id)) ||
        (!deleting && (!validRow(result)||!matches(result,draft))))throw Error();
      onRows(deleting?rows.filter(r=>r.id!==id):id?rows.map(r=>r.id===id?result:r):[result,...rows]);
      say(deleting?"Đã xóa ngày giỗ.":"Đã lưu ngày giỗ vào tài khoản.");
      modal.current.close();
    }catch{
      if(modal.current && isSessionCurrent(generation.current)){
        checkAgain(true);
        warn("Chưa xác nhận được thay đổi. Chọn Kiểm tra danh sách để đối chiếu mà không gửi lại.");
      }
    }finally{writing.current=null;submitting.current=false;lock(false)}
  }
  const patch=(v:Partial<Entry>)=>{set({...draft,...v});warn("");setConfirmDiscard(false)};
  const lunar=draft.calendar==="LUNAR";
  const maxDay=maximum(draft);
  const invalidDay=draft.day>maxDay;
  const offsetChoices=[...new Set([7,3,1,0,...initialEntry.current.offsets,...draft.offsets])].sort((a,b)=>b-a);
  const reminderSummary=[...draft.offsets].sort((a,b)=>b-a)
    .map(n=>n?"trước "+n+" ngày":"đúng ngày giỗ").join(", ");
  const short=lunar?draft.day===30:draft.month===2&&draft.day===29;
  return <section id="inbox-memorial" tabIndex={-1} className="mem bg-surface border border-line rounded-3xl text-ink">
    <div className="mem-row">
      <div><h2 className="font-display"><CalendarDays size={20}/>Ngày giỗ gia đình</h2>
      <p>Lưu ngày giỗ theo âm lịch hoặc dương lịch để chuẩn bị cùng gia đình.</p></div>
      {!loading&&!failed&&<button className="mem-main" onClick={()=>open()}><Plus size={17}/>Thêm ngày giỗ</button>}
    </div>
    <div role="status" className={failed?"mem-error":loading?"":"mem-success"}>{loading?"Đang tải ngày giỗ…":failed?"Chưa tải được danh sách.":message}</div>
    {!loading&&!failed&&rows.length===0&&<div className="mem-empty">
      <strong>Chưa có ngày giỗ nào</strong>
      <p>Chọn “Thêm ngày giỗ” để lưu ngày tưởng nhớ người thân. Bạn có thể đặt lời nhắc sau.</p>
    </div>}
    {!loading&&!failed&&rows.map(x=>({x,next:nextMemorial(x.upcoming?.date,today)}))
      .sort((a,b)=>(a.next?.date||"z").localeCompare(b.next?.date||"z")).map(({x,next})=>
      <article key={x.id} className="mem-row">
        <div><h3 className="font-display">{x.fullName}</h3>
          <p>{x.relationship && x.relationship+" · "}{x.day}/{x.month} {x.calendar==="LUNAR"?"âm lịch":"dương lịch"}{x.preferLeap?" · Ưu tiên tháng nhuận":""}</p>
          {next?<div className="mem-next">
            <b>{next.label}</b>
            <time dateTime={next.date}>{next.display} dương lịch</time>
          </div>:<p>Chưa xác định kỳ tới. Chọn “Tải lại” để cập nhật.</p>}
          <p>{x.offsets.length?"Giờ nhắc "+x.time+" · "+[...x.offsets].sort((a,b)=>b-a).map(n=>n?"Trước "+n+" ngày":"Đúng ngày").join(", "):"Đã tắt nhắc"}</p>
          {x.note&&<details><summary>Ghi chú</summary><p className="mem-note">{x.note}</p></details>}
        </div>
        <div className="mem-actions"><button aria-label={"Sửa ngày giỗ của "+x.fullName} onClick={()=>open(x)}>Sửa</button>
          <button aria-label={"Xóa ngày giỗ của "+x.fullName} onClick={()=>open(x,true)}>Xóa</button></div>
      </article>)}
    <div className="mem-row mem-foot"><p>Giờ Việt Nam (UTC+7). {status}</p>
      <button disabled={loading} onClick={()=>{say("");reload(n=>n+1)}}>{failed?"Thử lại":"Tải lại"}</button></div>
    <dialog data-editor={!deleting} className="bg-surface text-ink" ref={modal} aria-labelledby="mem-title" onClose={()=>{setEditing(false);setConfirmDiscard(false)}} onCancel={e=>{e.preventDefault();requestClose()}}>
      <form onSubmit={e=>{e.preventDefault();void save()}}>
        <div className="mem-row"><h2 id="mem-title" className="font-display">{deleting?"Xóa ngày giỗ?":id?"Sửa ngày giỗ":"Thêm ngày giỗ"}</h2>
          <button type="button" aria-label="Đóng" disabled={busy} onClick={requestClose}><X size={18}/></button></div>
        {deleting?<p>Bạn muốn xóa lịch giỗ của <strong>{draft.fullName}</strong>? Thao tác này không thể hoàn tác.</p>:
        <>
        <p className="mem-notice">Lịch lặp lại hằng năm. {status}</p>
        <div className="mem-scroll" tabIndex={0}><fieldset disabled={busy||uncertain}>
          <div className="mem-group">
          <label>Họ và tên<input required maxLength={255} value={draft.fullName} onChange={e=>patch({fullName:e.target.value})}/></label>
          <label>Mối quan hệ (tùy chọn)<input maxLength={100} placeholder="Ví dụ, ông ngoại" value={draft.relationship} onChange={e=>patch({relationship:e.target.value})}/></label>
          <div className="mem-grid">{(["LUNAR","SOLAR"] as const).map(k=><button type="button" key={k} aria-pressed={draft.calendar===k}
            onClick={()=>patch({calendar:k,preferLeap:k==="LUNAR"&&draft.preferLeap})}>{k==="LUNAR"?"Âm lịch":"Dương lịch"}</button>)}</div>
          <div className="mem-grid">{(["day","month"] as const).map(k=><label key={k}>{k==="day"?"Ngày":"Tháng"}
            <select aria-invalid={k==="day"&&invalidDay}
              aria-describedby={k==="day"&&invalidDay?"mem-day-error":undefined} value={draft[k]} onChange={e=>patch({[k]:Number(e.target.value)})}>
              {Array.from({length:k==="day"?Math.max(draft.day,maxDay):12},(_,i)=><option key={i} disabled={k==="day"&&i+1>maxDay} value={i+1}>{i+1}</option>)}
            </select></label>)}</div>
          {invalidDay&&<p id="mem-day-error" role="alert">
            Tháng {draft.month} {lunar?"âm lịch":"dương lịch"} có tối đa {maxDay} ngày. Vui lòng chọn lại ngày.
          </p>}
          {lunar&&<label className="mem-check"><input type="checkbox" checked={draft.preferLeap} onChange={e=>patch({preferLeap:e.target.checked})}/>Ưu tiên tháng {draft.month} nhuận nếu có</label>}
          {lunar&&draft.preferLeap&&<p>Năm nào không có tháng {draft.month} nhuận, ngày giỗ sẽ theo tháng {draft.month} thường.</p>}
          {short&&<label>{lunar?"Nếu tháng âm lịch chỉ có 29 ngày":"Nếu tháng 2 chỉ có 28 ngày"}<select value={draft.shortMonth} onChange={e=>patch({shortMonth:e.target.value as Entry["shortMonth"]})}>
            <option value="LAST_DAY">Chọn ngày cuối tháng</option><option value="SKIP">Bỏ qua năm đó</option></select></label>}
          </div>
          <div className="mem-group">
          <strong>Thời điểm nhắc</strong>
          <div className="mem-grid">{offsetChoices.map(n=><label key={n} className="mem-check">
            <input type="checkbox" disabled={draft.offsets.length>=10&&!draft.offsets.includes(n)} checked={draft.offsets.includes(n)} onChange={e=>patch({time:draft.time||"08:00",offsets:e.target.checked?[...draft.offsets,n]:draft.offsets.filter(v=>v!==n)})}/>{n?"Trước "+n+" ngày":"Đúng ngày"}</label>)}</div>
          {draft.offsets.length?<div role="group" aria-label="Giờ nhắc">
            {draft.offsets.length>=10&&<p>Đã chọn đủ 10 mốc. Bỏ chọn một mốc để chọn mốc khác.</p>}
            Giờ nhắc theo giờ Việt Nam (UTC+7)
            <div className="mem-time">
              {["Giờ","Phút"].map((unit,i)=><select key={unit} aria-label={unit} required
                value={draft.time.split(":")[i]} onChange={e=>{
                  const parts=draft.time.split(":");
                  parts[i]=e.target.value;
                  patch({time:parts.join(":")});
                }}>
                {Array.from({length:i===0?24:60},(_,n)=>{
                  const value=String(n).padStart(2,"0");
                  return <option key={value} value={value}>{value}</option>;
                })}
              </select>).flatMap((el,i)=>i?[<span key="colon" aria-hidden="true">:</span>,el]:[el])}
            </div>
            <p role="status">Nhắc lúc {draft.time} · {reminderSummary}.</p>
          </div>:<p role="status">Chỉ lưu ngày giỗ, tắt tất cả lời nhắc.</p>}
          <label>Ghi chú (tùy chọn)<textarea rows={2} maxLength={2000} value={draft.note} onChange={e=>patch({note:e.target.value})}/></label>
          </div>
        </fieldset></div></>}
        {error&&<p role="alert">{error}</p>}
        {confirmDiscard && dirty && (
          <div role="alert" className="mem-discard-confirm">
            <p>Bạn có thay đổi chưa lưu. Bỏ thay đổi và đóng biểu mẫu ngày giỗ?</p>
            <div className="mem-discard-actions">
              <button type="button" onClick={() => setConfirmDiscard(false)}>
                Tiếp tục sửa
              </button>
              <button type="button" className="mem-danger" onClick={forceClose}>
                Bỏ thay đổi &amp; đóng
              </button>
            </div>
          </div>
        )}
        <div className="mem-actions"><button disabled={busy} type="button" onClick={requestClose}>Hủy</button>
        <button className="mem-main" disabled={busy||(!deleting&&!uncertain&&invalidDay)} type="submit">{busy?"Đang xử lý…":uncertain?"Kiểm tra danh sách":deleting?"Xác nhận xóa":"Lưu ngày giỗ"}</button></div>
      </form>
    </dialog>
  </section>
}
