const {convertSolar2Lunar}=require("../../../shared/lunar-calendar.mjs");
function validateChange(body,id) {
  return Boolean(body && Object.keys(body).length===3 && body.account===id &&
    ["firstDay","fullMoon"].includes(body.key) && typeof body.enabled==="boolean");
}
// First future occurrence at 08:00 in Vietnam. Lunar recurrence is not a Gregorian MONTHLY repeat.
function nextDate(key,now=new Date()) {
  const d=new Date(now.getTime()+7*3600000);
  d.setUTCHours(1,0,0,0);
  for(let n=0;n<32;n++,d.setUTCDate(d.getUTCDate()+1)){
    if(d>now && convertSolar2Lunar(d.getUTCDate(),d.getUTCMonth()+1,d.getUTCFullYear(),7)[0]===(key==="firstDay"?1:15)) return d;
  }
  throw new Error("Lunar date unavailable");
}
module.exports={validateChange,nextDate};
