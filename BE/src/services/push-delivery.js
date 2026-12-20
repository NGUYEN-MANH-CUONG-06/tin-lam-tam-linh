const webpush = require("web-push");
const {subscriptionSchema}=require("../validators/push.validator");
const {z}=require("zod");

function classify(code) {
  if (code>=200 && code<300) return "accepted";
  if (code===404 || code===410) return "expired";
  if (code===401 || code===403) return "credentials";
  if (!code || code===408 || code===429 || code>=500) return "retry";
  return "rejected";
}

// Internal transport only. Caller schedules attempts and persists per-device results.
async function deliver(db,notificationId,subscriptionId,env,send=webpush.sendNotification.bind(webpush)){
  if(env.WEB_PUSH_ENABLED!=="true" || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT)
    return "disabled";
  if(!z.uuid().safeParse(notificationId).success || !z.uuid().safeParse(subscriptionId).success)return "invalid";
  const row=await db.push_subscriptions.findFirst({
    where:{id:subscriptionId, users:{status:"ACTIVE",user_settings:{push_notifications:true},
      notifications:{some:{id:notificationId,type:"REMINDER",is_read:false,delivered_at:null,
        created_at:{gte:new Date(Date.now()-3600000)}}}}},
    select:{endpoint:true,p256dh:true,auth:true,created_at:true,user_id:true}
  });
  if(!row)return "skipped";
  const note=await db.notifications.findFirst({where:{id:notificationId,user_id:row.user_id,type:"REMINDER",
    is_read:false,delivered_at:null,created_at:{gte:row.created_at}},select:{created_at:true}});
  if(!note)return "skipped";
  const sub=subscriptionSchema.safeParse({endpoint:row.endpoint,keys:{auth:row.auth,p256dh:row.p256dh}});
  if(!sub.success)return "invalid";
  const ttl=Math.min(900,Math.floor((note.created_at.getTime()+3600000-Date.now())/1000));
  if(ttl<1)return "skipped";
  const tag="tltl-"+notificationId.replaceAll("-","");
  try{
    const response=await send(sub.data,JSON.stringify({tag}),{
      TTL:ttl,timeout:10000,urgency:"normal",
      vapidDetails:{subject:env.VAPID_SUBJECT,publicKey:env.VAPID_PUBLIC_KEY,privateKey:env.VAPID_PRIVATE_KEY}
    });
    return classify(response.statusCode);
  }catch(err){return classify(err?.statusCode)}
}
module.exports={deliver};
