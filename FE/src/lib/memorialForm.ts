export type Entry = {
  fullName:string; relationship:string; note:string; calendar:"SOLAR"|"LUNAR";
  day:number; month:number; preferLeap:boolean; shortMonth:"LAST_DAY"|"SKIP";
  offsets:number[]; time:string;
};
export type Anniversary = Entry & {id:string; upcoming:{date:string;reminders:string[]}|null};
export const blank:Entry={fullName:"",relationship:"",note:"",calendar:"LUNAR",day:1,month:1,
  preferLeap:false,shortMonth:"LAST_DAY",offsets:[1,0],time:"08:00"};
export function maximum(x:Entry){
  return x.calendar==="LUNAR"?30:new Date(Date.UTC(2000,x.month,0)).getUTCDate();
}
export function payload(x:Entry):Entry{
  const {fullName,relationship,note,calendar,day,month,preferLeap,shortMonth,offsets,time}=x;
  return {fullName:fullName.trim(),relationship:relationship.trim(),note:note.trim(),calendar,day,month,
    preferLeap:calendar==="LUNAR" && preferLeap,shortMonth,offsets:[...offsets].sort((a,b)=>b-a),time};
}
export function milestones(rows:Anniversary[],now=Date.now()){
  const today=Math.floor((now+7*3600000)/86400000);
  return rows.flatMap(x=>{
    if(!x.upcoming)return [];
    const day=Date.parse(x.upcoming.date)/86400000;
    const daysAway=day-today;
    if(!(daysAway>=0 && daysAway<60))return [];
    return [{id:"memorial:"+x.id,title:"Ngày giỗ · "+x.fullName,
      date:new Date(x.upcoming.date+"T12:00:00"),daysAway}];
  });
}
