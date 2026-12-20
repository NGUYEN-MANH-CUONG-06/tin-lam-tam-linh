import {useEffect,useRef,useState} from "react";
import {CalendarDays,Plus,X} from "lucide-react";
import {apiRequest,getSessionGeneration,isSessionCurrent} from "../lib/api";
import {blank,maximum,payload,type Entry,type Anniversary} from "../lib/memorialForm";
import "../styles/MemorialPanel.css";

const base="/memorial-anniversaries";
export function MemorialPanel({rows,onRows,status}:{status:string;rows:Anniversary[];onRows:(rows:Anniversary[])=>void}){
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
  useEffect(()=>{
    let live=true;
    load(true);fail(false);
    apiRequest<Anniversary[]>(base).then(data=>{
      if(!Array.isArray(data))throw Error();
      if(live && isSessionCurrent(generation.current))onRows(data);
    }).catch(()=>{if(live)fail(true)}).finally(()=>{if(live)load(false)});
    return ()=>{live=false};
  },[refresh,onRows]);
  function open(x?:Anniversary,del=false){
    set(x?payload(x):blank);select(x?.id||"");remove(del);warn("");say("");
    modal.current?.showModal();
    modal.current?.querySelector(".mem-scroll")?.scrollTo(0,0);
  }
  async function save(){
    if(submitting.current || !isSessionCurrent(generation.current))return;
    if(!deleting && !draft.fullName.trim())return warn("Hãy nhập họ tên người được tưởng nhớ.");
    if(!deleting && draft.day>maximum(draft))return warn("Ngày không hợp lệ. Hãy chọn lại ngày.");
    submitting.current=true;lock(true);warn("");
    try{
      const result=await apiRequest<Anniversary>(base+(id?"/"+id:""),{
        method:deleting?"DELETE":id?"PUT":"POST",
        body:deleting?undefined:JSON.stringify(payload(draft))
      });
      if(!isSessionCurrent(generation.current)||!modal.current)return;
      onRows(deleting?rows.filter(r=>r.id!==id):id?rows.map(r=>r.id===id?result:r):[result,...rows]);
      say(deleting?"Đã xóa ngày giỗ.":"Đã lưu ngày giỗ vào tài khoản.");
      modal.current.close();
    }catch{warn("Chưa xác nhận được thay đổi. Hãy tải lại danh sách trước khi thử lại.")}
    finally{submitting.current=false;lock(false)}
  }
  const patch=(v:Partial<Entry>)=>{set({...draft,...v});warn("")};
  const lunar=draft.calendar==="LUNAR";
  const short=lunar?draft.day===30:draft.month===2&&draft.day===29;
  return <section id="inbox-memorial" tabIndex={-1} className="mem bg-surface border border-line rounded-3xl text-ink">
    <div className="mem-row">
      <div><h2 className="font-display"><CalendarDays size={20}/>Ngày giỗ gia đình</h2>
      <p>Lưu ngày giỗ theo âm lịch hoặc dương lịch để chuẩn bị cùng gia đình.</p></div>
      {!loading&&!failed&&<button className="mem-main" onClick={()=>open()}><Plus size={17}/>Thêm ngày giỗ</button>}
    </div>
    <div role="status" className={failed?"mem-error":loading?"":"mem-success"}>{loading?"Đang tải ngày giỗ…":failed?"Chưa tải được danh sách.":message}</div>
    {!loading&&!failed&&[...rows].sort((a,b)=>(a.upcoming?.date||"z").localeCompare(b.upcoming?.date||"z")).map(x=>
      <article key={x.id} className="mem-row">
        <div><h3 className="font-display">{x.fullName}</h3>
          <p>{x.relationship && x.relationship+" · "}{x.day}/{x.month} {x.calendar==="LUNAR"?"âm lịch":"dương lịch"}{x.preferLeap?" · Ưu tiên tháng nhuận":""}</p>
          <b>{x.upcoming?"Kỳ tới · "+x.upcoming.date.split("-").reverse().join("/"):"Chưa xác định kỳ tới"}</b>
          <p>{x.offsets.length?x.time+" · "+[...x.offsets].sort((a,b)=>b-a).map(n=>n?"Trước "+n+" ngày":"Đúng ngày").join(", "):"Đã tắt nhắc"}</p>
          {x.note&&<details><summary>Ghi chú</summary>{x.note}</details>}
        </div>
        <div className="mem-actions"><button onClick={()=>open(x)}>Sửa</button><button onClick={()=>open(x,true)}>Xóa</button></div>
      </article>)}
    <div className="mem-row mem-foot"><p>Giờ Việt Nam (UTC+7). {status}</p>
      <button disabled={loading} onClick={()=>{say("");reload(n=>n+1)}}>{failed?"Thử lại":"Tải lại"}</button></div>
    <dialog data-editor={!deleting} className="bg-surface text-ink" ref={modal} aria-labelledby="mem-title" onCancel={e=>{if(busy)e.preventDefault()}}>
      <form onSubmit={e=>{e.preventDefault();void save()}}>
        <div className="mem-row"><h2 id="mem-title" className="font-display">{deleting?"Xóa ngày giỗ?":id?"Sửa ngày giỗ":"Thêm ngày giỗ"}</h2>
          <button type="button" aria-label="Đóng" disabled={busy} onClick={()=>modal.current?.close()}><X size={18}/></button></div>
        {deleting?<p>Bạn muốn xóa lịch giỗ của <strong>{draft.fullName}</strong>? Thao tác này không thể hoàn tác.</p>:
        <>
        <p className="mem-notice">Lịch lặp lại hằng năm. {status}</p>
        <div className="mem-scroll" tabIndex={0}><fieldset disabled={busy}>
          <div className="mem-group">
          <label>Họ và tên<input required maxLength={255} value={draft.fullName} onChange={e=>patch({fullName:e.target.value})}/></label>
          <label>Mối quan hệ (tùy chọn)<input maxLength={100} placeholder="Ví dụ, ông ngoại" value={draft.relationship} onChange={e=>patch({relationship:e.target.value})}/></label>
          <div className="mem-grid">{(["LUNAR","SOLAR"] as const).map(k=><button type="button" key={k} aria-pressed={draft.calendar===k}
            onClick={()=>patch({calendar:k,preferLeap:k==="LUNAR"&&draft.preferLeap})}>{k==="LUNAR"?"Âm lịch":"Dương lịch"}</button>)}</div>
          <div className="mem-grid">{(["day","month"] as const).map(k=><label key={k}>{k==="day"?"Ngày":"Tháng"}
            <select value={draft[k]} onChange={e=>patch({[k]:Number(e.target.value)})}>
              {Array.from({length:k==="day"?Math.max(draft.day,maximum(draft)):12},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}
            </select></label>)}</div>
          {lunar&&<label className="mem-check"><input type="checkbox" checked={draft.preferLeap} onChange={e=>patch({preferLeap:e.target.checked})}/>Ưu tiên tháng nhuận nếu có</label>}
          {short&&<label>Nếu tháng đó thiếu ngày này<select value={draft.shortMonth} onChange={e=>patch({shortMonth:e.target.value as Entry["shortMonth"]})}>
            <option value="LAST_DAY">Chọn ngày cuối tháng</option><option value="SKIP">Bỏ qua năm đó</option></select></label>}
          </div>
          <div className="mem-group">
          <strong>Thời điểm nhắc</strong>
          <div className="mem-grid">{[...new Set([7,3,1,0,...draft.offsets])].map(n=><label key={n} className="mem-check">
            <input type="checkbox" checked={draft.offsets.includes(n)} onChange={e=>patch({time:draft.time||"08:00",offsets:e.target.checked?[...draft.offsets,n]:draft.offsets.filter(v=>v!==n)})}/>{n?"Trước "+n+" ngày":"Đúng ngày"}</label>)}</div>
          {draft.offsets.length?<div role="group" aria-label="Giờ nhắc">
            Giờ nhắc (UTC+7)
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
          </div>:<p>Chỉ lưu ngày giỗ, tắt tất cả lời nhắc.</p>}
          <label>Ghi chú (tùy chọn)<textarea rows={2} maxLength={2000} value={draft.note} onChange={e=>patch({note:e.target.value})}/></label>
          </div>
        </fieldset></div></>}
        {error&&<p role="alert">{error}</p>}
        <div className="mem-actions"><button disabled={busy} type="button" onClick={()=>modal.current?.close()}>Hủy</button>
        <button className="mem-main" disabled={busy} type="submit">{busy?"Đang xử lý…":deleting?"Xác nhận xóa":"Lưu ngày giỗ"}</button></div>
      </form>
    </dialog>
  </section>
}
