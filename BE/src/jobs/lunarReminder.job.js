const {nextDate} = require("../routes/lunar-options");
const keys = {LUNAR_01:"firstDay", LUNAR_15:"fullMoon"};
const dayVN = d => new Date(d.getTime()+7*3600000).toISOString().slice(0,10);

function plan(row,now) {
  const key=keys[row.reminder_type];
  if (!key || !row.enabled || row.remind_at>now) return null;
  const day=dayVN(now);
  // Only catch up today's occurrence, even after a multi-month outage.
  const today=nextDate(key,new Date(day+"T00:00:00+07:00"));
  return {
    next:nextDate(key,now),
    notification:today<=now ? {
      user_id:row.user_id, type:"REMINDER",
      title:key==="firstDay"?"Hôm nay là Mùng Một":"Hôm nay là ngày Rằm",
      message:"Dành một chút thời gian cho nếp nhà hôm nay.",
      dedupe_key:["lunar",row.user_id,key,day].join(":"),
      data:{day,key}
    } : null
  };
}

async function run(db,now=new Date()) {
  let advanced=0, created=0;
  const scope={enabled:true,reference_type:"LUNAR_MONTHLY",
    reminder_type:{in:Object.keys(keys)}, users:{status:"ACTIVE"}};
  const MAX_BATCHES=20;
  const BATCH_SIZE=100;
  for (let batch=0; batch<MAX_BATCHES; batch++) {
    const rows=await db.reminders.findMany({
      where:{...scope,remind_at:{lte:now}},
      orderBy:[{remind_at:"asc"},{id:"asc"}],take:BATCH_SIZE
    });
    if (!rows.length) break;
    let batchAdvanced=0;
    for (const row of rows) {
      const result=plan(row,now);
      if (!result) continue;
      try {
        const counts=await db.$transaction(async tx=>{
          const changed=await tx.reminders.updateMany({
            where:{...scope,id:row.id,user_id:row.user_id,reminder_type:row.reminder_type,remind_at:row.remind_at},
            data:{remind_at:result.next,updated_at:now}
          });
          if (!changed.count || !result.notification) return [changed.count,0];
          const inserted=await tx.notifications.createMany({data:[result.notification],skipDuplicates:true});
          return [1,inserted.count];
        });
        batchAdvanced+=counts[0];
        advanced+=counts[0];
        created+=counts[1];
      } catch {
        // Isolate per-row failure so other due reminders continue.
      }
    }
    if (rows.length<BATCH_SIZE || batchAdvanced===0) break;
  }
  return {advanced,created};
}

function start(db,logger) {
  let active;
  function tick(){
    if (!active) active=run(db).catch((error)=>logger.warn("Lunar reminders failed, retrying next minute",{errorMessage:error?.message}))
      .finally(()=>{active=undefined;});
  }
  const timer=setInterval(tick,60000);
  timer.unref();
  tick();
  return async ()=>{clearInterval(timer);await active;};
}
module.exports={plan,run,start};
