const router = require("express").Router();
const prisma = require("../config/prisma");
const {sendSuccess} = require("../utils/response");
const {validateChange, nextDate} = require("./lunar-options");
router.use(require("../middleware/auth.middleware"));
router.use((_req,res,next)=>{ res.set("Cache-Control","no-store"); next(); });

const types = {firstDay:"LUNAR_01",fullMoon:"LUNAR_15"};
function scope(user_id) {
  return {user_id, reference_type:"LUNAR_MONTHLY", reminder_type:{in:Object.values(types)}};
}
async function read(db,id) {
  const rows = await db.reminders.findMany({where:scope(id),select:{reminder_type:true,enabled:true}});
  const data = {account:id};
  for (const [key,type] of Object.entries(types))
    data[key] = rows.find(r=>r.reminder_type===type)?.enabled ?? null;
  return data;
}
router.get("/",async(req,res)=>sendSuccess(res,{data:await read(prisma,req.user.id)}));
router.put("/",async(req,res)=>{
  const id=req.user.id;
  if (!validateChange(req.body,id))
    return res.status(400).json({success:false,message:"Tùy chọn không hợp lệ."});
  const {key,enabled}=req.body;
  const data=await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
    const where={...scope(id),reminder_type:types[key]};
    const values={enabled,updated_at:new Date(),remind_at:nextDate(key)};
    const result=await tx.reminders.updateMany({where,data:values});
    if (!result.count) await tx.reminders.create({data:{
      ...where,...values,title:key==="firstDay"?"Mùng Một":"Ngày Rằm"
    }});
    return read(tx,id);
  });
  return sendSuccess(res,{data});
});
module.exports=router;
