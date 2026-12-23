"use strict";
// Only server-owned identity and usage from a locked transaction may be used here.
function vietnamDay(now) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new TypeError("Invalid time");
  return new Date(now.getTime()+7*3600000).toISOString().slice(0,10);
}
async function readingPlan(tx,userId,now) {
  if (!userId) return {tier:"GUEST",limit:0};
  const subscription = await tx.subscriptions.findFirst({
    where:{user_id:userId,status:"ACTIVE",started_at:{lte:now},expires_at:{gt:now},
      membership_plans:{code:{in:["TAM_AN_MONTHLY","TAM_AN_YEARLY"]}}},
    select:{id:true}
  });
  return subscription ? {tier:"TAM_AN",limit:10} : {tier:"FREE",limit:1};
}
function countsAsReading(status,saved) {
  return status==="SUCCESS" && saved===true;
}
async function decide(tx,userId,now,usage) {
  const day=vietnamDay(now);
  const plan=await readingPlan(tx,userId,now);
  if (!userId) return {...plan,day,remaining:0,allowed:false};
  if (usage?.userId!==userId || usage.day!==day) throw new Error("Usage scope mismatch");
  const {successful,pending}=usage;
  if (![successful,pending].every(n=>Number.isSafeInteger(n)&&n>=0)) throw new Error("Invalid usage");
  const remaining=Math.max(0,plan.limit-successful-pending);
  return {...plan,day,remaining,allowed:remaining>0};
}
module.exports={vietnamDay,countsAsReading,decide};
