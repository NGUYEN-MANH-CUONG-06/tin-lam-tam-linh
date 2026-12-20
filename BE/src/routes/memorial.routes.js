const router=require("express").Router();
const db=require("../config/prisma");
const {z}=require("zod");
const {schema,upcoming}=require("../services/memorial-calendar");
const validate=require("../middleware/validation.middleware");
const {sendSuccess}=require("../utils/response");
const idCheck=validate(z.object({id:z.uuid()}),"params");
router.use(require("../middleware/auth.middleware"));
router.use((_req,res,next)=>{res.set("Cache-Control","no-store");next();});
function split({fullName,relationship,note,calendar,month,day,...reminder_options}) {
  return {person:{full_name:fullName,relationship:relationship||null},
    date:{calendar,month,day,note:note||null,reminder_options}};
}
const select={id:true,calendar:true,month:true,day:true,note:true,reminder_options:true,
  memorials:{select:{full_name:true,relationship:true}}};
function view(row){
  const value={fullName:row.memorials.full_name,relationship:row.memorials.relationship||"",
    calendar:row.calendar,month:row.month,day:row.day,note:row.note||"",...row.reminder_options};
  return {id:row.id,...value,upcoming:upcoming(value)};
}
const scope=user_id=>({memorials:{user_id},reminder_options:{not:require("@prisma/client").Prisma.DbNull}});
router.get("/",async(req,res)=>{
  const rows=await db.memorial_anniversaries.findMany({where:scope(req.user.id),select,orderBy:{id:"asc"}});
  return sendSuccess(res,{data:rows.map(view)});
});
router.post("/",validate(schema),async(req,res)=>{
  const {person,date}=split(req.body);
  const row=await db.memorial_anniversaries.create({data:{...date,
    memorials:{create:{...person,users:{connect:{id:req.user.id}}}}},select});
  return sendSuccess(res,{statusCode:201,data:view(row)});
});
async function modify(req,res){
  const user_id=req.user.id,id=req.params.id;
  const data=await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM users WHERE id=${user_id}::uuid FOR UPDATE`;
    const row=await tx.memorial_anniversaries.findFirst({where:{id,...scope(user_id)}});
    if(!row) return null;
    const parent={id:row.memorial_id,user_id};
    if(req.method==="DELETE"){
      await tx.memorial_anniversaries.delete({where:{id}});
      // Preserve any linked history or other anniversaries.
      await tx.memorials.deleteMany({where:{...parent,incense_sessions:{none:{}},
        memorial_anniversaries:{none:{}},biography:null,avatar_url:null,birth_date:null,
        death_date:null,lunar_death_day:null,lunar_death_month:null,note:null}});
      return {id};
    }
    const {person,date}=split(req.body);
    await tx.memorials.update({where:parent,data:{...person,updated_at:new Date()}});
    return view(await tx.memorial_anniversaries.update({where:{id},data:date,select}));
  });
  if(!data) return res.status(404).json({success:false,message:"Không tìm thấy ngày giỗ."});
  return sendSuccess(res,{data});
}
router.put("/:id",idCheck,validate(schema),modify);
router.delete("/:id",idCheck,modify);
module.exports=router;
