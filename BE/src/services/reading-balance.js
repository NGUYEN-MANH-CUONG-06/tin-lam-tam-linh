"use strict";
const {decide,vietnamDay}=require("./reading-policy");
const ApiError=require("../utils/api-error");
async function balance(db,userId){
  if(!userId) throw new ApiError(401,"Vui lòng đăng nhập.");
  return db.$transaction(async tx=>{
    const [clock]=await tx.$queryRaw`SELECT clock_timestamp() AS instant FROM public.users WHERE id=${userId}::uuid AND status='ACTIVE'`;
    if(!clock)throw new ApiError(403,"Tài khoản chưa hoạt động.");
    const now=clock.instant,day=vietnamDay(now);
    const scope={user_id:userId,usage_day:new Date(day+"T00:00:00Z")};
    const successful=await tx.reading_usage.count({where:{...scope,status:"SUCCESS"}});
    const pending=await tx.reading_usage.count({where:{...scope,status:"PENDING",expires_at:{gt:now}}});
    const {tier,limit,remaining}=await decide(tx,userId,now,{userId,day,successful,pending});
    const reset=Date.parse(day+"T00:00:00+07:00")+86400000;
    return {tier,limit,remaining,pending,resetInMs:reset-now.getTime()};
  },{isolationLevel:"RepeatableRead"});
}
module.exports={balance};
