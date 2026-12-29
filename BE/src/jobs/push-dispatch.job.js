const {deliver}=require("../services/push-delivery");
const {randomUUID}=require("node:crypto");
const enabled=env=>env.WEB_PUSH_ENABLED==="true" && !!(env.VAPID_PUBLIC_KEY&&env.VAPID_PRIVATE_KEY&&env.VAPID_SUBJECT);
function outcome(previous,result){
  const attempts=(previous?.attempts||0)+1;
  return {attempts,status:result==="retry"&&attempts>=4?"exhausted":result};
}

// Keep one expiring lease per notification. Persist each device before moving on.
async function claim(db){
  const token=randomUUID();
  const [row]=await db.$queryRaw`
    WITH candidate AS (
      SELECT n.id FROM notifications n
      WHERE n.type='REMINDER' AND NOT n.is_read AND n.delivered_at IS NULL
        AND n.created_at >= now()-interval '1 hour'
        AND (n.dedupe_key LIKE 'mem:%' OR n.dedupe_key LIKE 'lunar:%')
        AND jsonb_typeof(n.data)='object'
        AND (n.claimed_until IS NULL OR n.claimed_until<=now())
        AND n.data->'pushV1'->>'done' IS DISTINCT FROM 'true'
      ORDER BY n.created_at,n.id LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE notifications n SET claimed_until=now()+interval '2 minutes',
      data=jsonb_set(n.data,'{pushLease}',to_jsonb(${token}::text))
    FROM candidate c WHERE n.id=c.id
    RETURNING n.id,n.user_id,n.data`;
  return row;
}
async function processOne(db,row,env,send,logger){
  const {id,user_id,data}=row;
  const where={id,user_id,data:{path:["pushLease"],equals:data.pushLease}};
  const devices=data.pushV1?.devices||{};
  const subs=await db.push_subscriptions.findMany({where:{user_id},select:{id:true}});
  const active=new Set(subs.map(x=>x.id));
  for(const sub of subs){
    const last=devices[sub.id];
    if(last && last.status!=="retry")continue;
    const lock=await db.notifications.updateMany({where:{...where,is_read:false,delivered_at:null},
      data:{claimed_until:new Date(Date.now()+120000)}});
    if(!lock.count)return;
    const result=await deliver(db,id,sub.id,env,send);
    if(result==="expired"){
      await db.push_subscriptions.deleteMany?.({where:{id:sub.id,user_id}}).catch(()=>{});
    }
    const nextOutcome=outcome(last,result);
    if(result==="credentials"||nextOutcome.status==="exhausted"){
      logger?.warn?.("Web Push delivery stopped for device",{notificationId:id,subscriptionId:sub.id,status:nextOutcome.status});
    }
    devices[sub.id]=nextOutcome;
    const saved=await db.notifications.updateMany({where,data:{data:{...data,pushV1:{devices}}}});
    if(!saved.count)return;
  }
  const retry=Object.entries(devices).filter(([key,v])=>active.has(key)&&v.status==="retry");
  const accepted=Object.values(devices).some(v=>v.status==="accepted");
  const delay=retry.length?60000*2**(Math.max(...retry.map(([,v])=>v.attempts))-1):0;
  const {pushLease,...original}=data;
  await db.notifications.updateMany({where,data:{
    data:{...original,pushV1:{devices,done:!delay}},
    claimed_until:delay?new Date(Date.now()+delay):null,
    delivered_at:!delay&&accepted?new Date():null
  }});
}
async function run(db,env,send,stopped=()=>false,logger){
  if(!enabled(env))return 0;
  let count=0;
  while(count<25&&!stopped()){
    const row=await claim(db);
    if(!row)break;
    await processOne(db,row,env,send,logger);
    count++;
  }
  return count;
}
function start(db,env,logger){
  if(!enabled(env))return async()=>{};
  let pending,closed=false;
  function tick(){
    if(!pending&&!closed)pending=run(db,env,undefined,()=>closed,logger)
      .catch((error)=>logger.warn("Web Push batch interrupted. Retrying after lease expiry.",{errorMessage:error?.message}))
      .finally(()=>{pending=undefined});
  }
  const timer=setInterval(tick,15000);
  timer.unref();
  tick();
  return async()=>{closed=true;clearInterval(timer);await pending};
}
module.exports={start,run,outcome};
