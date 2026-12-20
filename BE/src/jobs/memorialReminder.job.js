const {schema,upcoming}=require("../services/memorial-calendar");
const dayVN=now=>new Date(+now+7*3600000).toISOString().slice(0,10);

function plan(row,now){
  const opts=row.reminder_options;
  if(!Array.isArray(opts?.offsets)||!opts.offsets.length||!opts.time)return null;
  const parsed=schema.safeParse({...opts,fullName:"Private",calendar:row.calendar,day:row.day,month:row.month});
  if(!parsed.success)return null;
  const day=dayVN(now);
  const start=new Date(day+"T00:00:00+07:00");
  const next=upcoming(parsed.data,start);
  if(!next?.reminders.some(t=>Date.parse(t)<=+now))return null;
  const days=(Date.parse(next.date)-Date.parse(day))/86400000;
  return {
    title:days===0?"Hôm nay là ngày giỗ gia đình":"Còn "+days+" ngày đến ngày giỗ gia đình",
    key:["mem",row.id,day].join(":"),
    data:{kind:"memorial",anniversaryId:row.id,date:next.date,day}
  };
}

async function run(db,clock=()=>new Date()){
  let cursor=null,created=0;
  const day=dayVN(clock());
  for(;;){
    const rows=await db.$queryRaw`
      SELECT a.id,a.day,a.month,a.calendar::text AS calendar,a.reminder_options,m.user_id
      FROM memorial_anniversaries a JOIN memorials m ON m.id=a.memorial_id
      JOIN users u ON u.id=m.user_id
      WHERE a.repeat_yearly AND a.reminder_options IS NOT NULL AND u.status='ACTIVE'
      AND (${cursor}::uuid IS NULL OR a.id > ${cursor}::uuid)
      ORDER BY a.id LIMIT 100`;
    for(const row of rows){
      const now=clock();
      if(dayVN(now)!==day)return created;
      const event=plan(row,now);
      if(!event)continue;
      // Recheck ownership, settings and date in the same statement as insertion.
      created+=await db.$executeRaw`
        INSERT INTO notifications (user_id,type,title,message,dedupe_key,data)
        SELECT m.user_id,'REMINDER',${event.title},'Xem chi tiết trong mục Nhắc lịch.',${event.key},${JSON.stringify(event.data)}::jsonb
        FROM memorial_anniversaries a JOIN memorials m ON m.id=a.memorial_id
        JOIN users u ON u.id=m.user_id
        WHERE a.id=${row.id}::uuid AND m.user_id=${row.user_id}::uuid AND u.status='ACTIVE'
          AND a.repeat_yearly AND a.day=${row.day} AND a.month=${row.month}
          AND a.calendar::text=${row.calendar} AND a.reminder_options=${JSON.stringify(row.reminder_options)}::jsonb
        ON CONFLICT (dedupe_key) DO NOTHING`;
    }
    if(rows.length<100)return created;
    cursor=rows.at(-1).id;
  }
}
function start(db,logger){
  let active;
  function tick(){
    if(!active)active=run(db).catch(()=>logger.warn("Memorial reminders failed; retrying next minute"))
      .finally(()=>{active=undefined});
  }
  const timer=setInterval(tick,60000);
  timer.unref();
  tick();
  return async()=>{clearInterval(timer);await active};
}
module.exports={plan,run,start};
