const {z}=require("zod");
const {convertSolar2Lunar}=require("../../../shared/lunar-calendar.mjs");
const schema=z.object({
  fullName:z.string().trim().min(1).max(255),
  relationship:z.string().trim().max(100).default(""),
  note:z.string().trim().max(2000).default(""),
  calendar:z.enum(["SOLAR","LUNAR"]),
  month:z.number().int().min(1).max(12),
  day:z.number().int().min(1).max(31),
  preferLeap:z.boolean().default(false),
  shortMonth:z.enum(["LAST_DAY","SKIP"]).default("LAST_DAY"),
  offsets:z.array(z.number().int().min(0).max(30)).max(10)
    .refine(a=>new Set(a).size===a.length).default([7,3,1,0]),
  time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("08:00")
}).strict().refine(x=>x.calendar==="LUNAR"?x.day<=30:
  !x.preferLeap && x.day<=new Date(Date.UTC(2000,x.month,0)).getUTCDate(),
  {path:["day"],message:"Ngày hoặc tháng nhuận không hợp lệ."});

const DAY=86400000;
const cache=new Map();
function lunarMonths(year) {
  if(cache.has(year)) return cache.get(year);
  const months=[];
  // Keep only the first day of each month, including the next year's boundary.
  for(let t=Date.UTC(year,0,1);t<Date.UTC(year+1,2,2);t+=DAY){
    const d=new Date(t);
    const [day,month,y,leap]=convertSolar2Lunar(d.getUTCDate(),d.getUTCMonth()+1,d.getUTCFullYear(),7);
    if(day!==1) continue;
    if(y>year){
      months[months.length-1].length=(t-months[months.length-1].t)/DAY;
      break;
    }
    if(y!==year) continue;
    if(months.length) months[months.length-1].length=(t-months[months.length-1].t)/DAY;
    months.push({month,leap:Boolean(leap),t});
  }
  cache.set(year,months);
  return months;
}
function occurrence(x,year) {
  const m=x.calendar==="SOLAR"?
    {t:Date.UTC(year,x.month-1,1),length:new Date(Date.UTC(year,x.month,0)).getUTCDate()}:
    lunarMonths(year).find(m=>m.month===x.month && m.leap===x.preferLeap)
      ?? lunarMonths(year).find(m=>m.month===x.month && !m.leap);
  if(!m || !m.length || (x.day>m.length && x.shortMonth==="SKIP")) return null;
  return new Date(m.t+(Math.min(x.day,m.length)-1)*DAY).toISOString().slice(0,10);
}
function upcoming(x,now=new Date()){
  const today=new Date(+now+7*3600000).toISOString().slice(0,10);
  const y=Number(today.slice(0,4));
  for(let year=y-1;year<=y+12;year++){
    const date=occurrence(x,year);
    if(!date || date<today) continue;
    const at=Date.parse(date+"T"+x.time+":00+07:00");
    const reminders=x.offsets.map(days=>new Date(at-days*DAY)).filter(d=>d>=now)
      .sort((a,b)=>a-b).map(d=>d.toISOString());
    return {date,reminders};
  }
  return null;
}
module.exports={schema,occurrence,upcoming};
