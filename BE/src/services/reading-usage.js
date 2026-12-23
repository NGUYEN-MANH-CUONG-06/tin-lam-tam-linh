"use strict";
const {vietnamDay,decide,countsAsReading}=require("./reading-policy");
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function fail(code){throw Object.assign(new Error(code),{code});}
function locked(db,userId,work){
  if(!uuid.test(userId))fail("READING_UNAUTHORIZED");
  return db.$transaction(async tx=>{
    const rows=await tx.$queryRaw`SELECT id FROM public.users WHERE id=${userId}::uuid AND status='ACTIVE' FOR UPDATE`;
    if(rows.length!==1)fail("READING_UNAUTHORIZED");
    const [{instant}]=await tx.$queryRaw`SELECT clock_timestamp() AS instant`;
    return work(tx,instant);
  },{isolationLevel:"ReadCommitted",timeout:10000});
}
// Call only after ownership and cache checks. The request key is server-derived.
async function reserve(db,{userId,kind,key}){
  if(!["XAM","KEO"].includes(kind)||typeof key!=="string"||!/^[a-f0-9]{64}$/.test(key))fail("INVALID_READING_KEY");
  return locked(db,userId,async(tx,now)=>{
    const day=vietnamDay(now),scope={user_id:userId,usage_day:new Date(day+"T00:00:00Z")};
    const table=tx.reading_usage;
    await table.deleteMany({where:{user_id:userId,status:"PENDING",expires_at:{lte:now}}});
    const prior=await table.findFirst({where:{...scope,kind,request_key:key},select:{status:true}});
    if(prior)return {state:prior.status==="SUCCESS"?"ALREADY_SAVED":"IN_PROGRESS"};
    const successful=await table.count({where:{...scope,status:"SUCCESS"}});
    const pending=await table.count({where:{...scope,status:"PENDING"}});
    const plan=await decide(tx,userId,now,{day,userId,successful,pending});
    if(!plan.allowed)return {state:"LIMIT"};
    const row=await table.create({data:{...scope,kind,request_key:key,created_at:now,expires_at:new Date(+now+90000)},select:{id:true}});
    return {state:"RESERVED",id:row.id,userId,kind,key};
  });
}
function match(ticket){
  if(!ticket || ticket.state!=="RESERVED" || !uuid.test(ticket.id) || !uuid.test(ticket.userId)
    || !["XAM","KEO"].includes(ticket.kind) || typeof ticket.key!=="string" || !/^[a-f0-9]{64}$/.test(ticket.key))fail("INVALID_READING_TICKET");
  return {id:ticket.id,user_id:ticket.userId,kind:ticket.kind,request_key:ticket.key,status:"PENDING"};
}
async function release(db,ticket){
  return (await db.reading_usage.deleteMany({where:match(ticket)})).count===1;
}
// save(tx) must persist exactly one owned result on this transaction, returning true.
// AI requests must run outside the transaction.
async function finish(db,ticket,status,save){
  const where=match(ticket);
  if(status!=="SUCCESS"){await release(db,ticket);return false;}
  try{
    return await locked(db,ticket.userId,async(tx,now)=>{
      const updated=await tx.reading_usage.updateMany({where:{...where,expires_at:{gt:now}},data:{status:"SUCCESS",completed_at:now}});
      if(updated.count!==1)fail("READING_TICKET_EXPIRED");
      if(!countsAsReading(status,await save(tx)))fail("READING_SAVE_FAILED");
      return true;
    });
  }catch(error){
    await release(db,ticket).catch(()=>{}); // expiry recovers a failed cleanup
    throw error;
  }
}
module.exports={reserve,release,finish};
