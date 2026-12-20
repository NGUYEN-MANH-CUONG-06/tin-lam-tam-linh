const router=require("express").Router();
const db=require("../config/prisma");
const {z}=require("zod");
const {sendSuccess}=require("../utils/response");
router.use(require("../middleware/auth.middleware"));
router.use((_req,res,next)=>{res.set("Cache-Control","private, no-store");next()});
const unread=user_id=>db.notifications.count({where:{user_id,is_read:false}});
router.get("/count",async(req,res)=>sendSuccess(res,{data:{count:await unread(req.user.id)}}));
router.get("/",async(req,res)=>{
  const user_id=req.user.id;
  const cursor=z.object({after:z.uuid().optional()}).strict().safeParse(req.query);
  if(!cursor.success)return res.status(400).json({success:false,message:"Trang không hợp lệ."});
  const after=cursor.data.after;
  if(after&&!await db.notifications.findFirst({where:{user_id,id:after},select:{id:true}}))
    return res.status(400).json({success:false,message:"Hãy tải lại danh sách."});
  const rows=await db.notifications.findMany({where:{user_id},
    orderBy:[{created_at:"desc"},{id:"desc"}],take:11,
    ...(after?{cursor:{id:after},skip:1}:{}),
    select:{id:true,title:true,message:true,created_at:true,is_read:true,type:true,data:true}});
  const items=rows.slice(0,10).map(({data,type,...item})=>({...item,
    target:type==="REMINDER"?(data?.kind==="memorial"?"memorial":"lunar"):null}));
  return sendSuccess(res,{data:{items,next:rows.length>10?items[9].id:null,count:await unread(user_id)}});
});
router.post("/:id/read",async(req,res)=>{
  const user_id=req.user.id,id=req.params.id;
  if(id!=="all"&&!z.uuid().safeParse(id).success)return res.sendStatus(400);
  await db.notifications.updateMany({where:{user_id,is_read:false,...(id==="all"?{}:{id})},
    data:{is_read:true,read_at:new Date()}});
  return sendSuccess(res,{data:{count:await unread(user_id)}});
});
module.exports=router;
