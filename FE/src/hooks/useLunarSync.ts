import { useEffect, useRef, useState } from "react";
import { apiRequest, getSessionGeneration, isSessionCurrent } from "../lib/api";
import { getStorageKey, loadSettings, type ReminderSettings } from "../data/reminderData";
import { REMINDERS_CHANGED_EVENT } from "./useReminderOverview";

type Key = keyof ReminderSettings;
type Remote = {account:string; firstDay:boolean|null; fullMoon:boolean|null};

export function useLunarSync(account?:string,email?:string) {
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const [pending,setPending]=useState<Key[]>([]);
  const clock=useRef(0);
  const saving=useRef(false);

  async function sync(change?:{key:Key; enabled:boolean}) {
    if (saving.current) return;
    const token=++clock.current;
    const generation=getSessionGeneration();
    const valid=()=>clock.current===token && isSessionCurrent(generation);
    saving.current=!!change;
    setBusy(true);
    setStatus(change?"Đang lưu…":"");
    let saved=false;
    try {
      let next=loadSettings(email);
      const local:Key[]=[];
      const synced:Key[]=[];
      if (account && email) {
        const data=await apiRequest<Remote>("/lunar-options",change?
          {method:"PUT",body:JSON.stringify({account,...change})}:{method:"GET"});
        if (!valid()) return;
        if (data.account!==account || ![data.firstDay,data.fullMoon].every(v=>v===null||typeof v==="boolean")) throw Error();
        saved=!!change;
        next=loadSettings(email);
        let previous: unknown;
        try { previous=JSON.parse(localStorage.getItem(getStorageKey(email)) || "{}")?.synced; }
        catch { previous=[]; }
        for(const k of ["firstDay","fullMoon"] as const) {
          const v=data[k];
          if(v!==null) { next[k]=v; synced.push(k); }
          else if(Array.isArray(previous) && previous.includes(k)) next[k]=false;
          else if(next[k]) local.push(k);
        }
      } else if(change) next[change.key]=change.enabled;
      else return;
      if(!valid()) return;
      localStorage.setItem(getStorageKey(email),JSON.stringify(account ? {...next,synced} : next));
      setPending(local);
      window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT));
      setStatus((change?(saved?"Đã lưu vào tài khoản. ":"Đã lưu trên thiết bị. "):"")+
        (local.length?"Bạn có lựa chọn cũ chỉ lưu trên thiết bị này.":""));
    } catch {
      if(valid()) setStatus(saved?"Đã lưu vào tài khoản nhưng chưa cập nhật được trình duyệt.":
        "Chưa thể tải hoặc lưu tùy chọn. Hãy thử lại.");
    } finally {
      if(clock.current===token){saving.current=false;setBusy(false);}
    }
  }

  useEffect(()=>{
    const refresh=()=>void sync();
    setPending([]);
    setStatus("");
    refresh();
    window.addEventListener("focus",refresh);
    return ()=>{clock.current++;saving.current=false;window.removeEventListener("focus",refresh);};
  },[account,email]);
  return {busy,status,sync,pending};
}
