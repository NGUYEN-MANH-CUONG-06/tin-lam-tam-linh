"use strict";
const {createHash}=require("node:crypto");
const ApiError=require("../utils/api-error");
const usage=require("./reading-usage");
async function meteredReading({db,userId,kind,key,produce,save},ledger=usage){
  const ticket=await ledger.reserve(db,{userId,kind,key:createHash("sha256").update(key).digest("hex")});
  if(ticket.state==="LIMIT")throw new ApiError(429,"Bạn đã dùng hết lượt hoặc đang có yêu cầu chờ xử lý.",[{code:"READING_LIMIT"}]);
  if(ticket.state!=="RESERVED")throw new ApiError(409,"Hãy tải lại kết quả trước khi yêu cầu thêm.",[{code:ticket.state}]);
  let result;
  try{
    result=await produce();
    if(!["SUCCESS","INSUFFICIENT_EVIDENCE"].includes(result?.status))throw new ApiError(502,"Phản hồi chưa hợp lệ.");
  }catch(error){
    await ledger.release(db,ticket).catch(()=>{});
    if (error?.code==="READING_BUDGET_DISABLED")
      throw new ApiError(503,"Tính năng luận giải AI đang tạm dừng.",[{code:error.code}]);
    if (error?.code==="READING_BUDGET_LIMIT")
      throw new ApiError(503,"Dịch vụ luận giải AI đã đạt giới hạn trong ngày.",[{code:error.code}]);
    if (error?.code==="READING_BUDGET_UNAVAILABLE")
      throw new ApiError(503,"Dịch vụ luận giải AI tạm thời gián đoạn.",[{code:error.code}]);
    throw error;
  }
  try{
    await ledger.finish(db,ticket,result.status,tx=>save(result,tx));
  }catch(error){
    if(error.code==="READING_SAVE_FAILED")throw new ApiError(409,"Kết quả đã thay đổi. Hãy tải lại.");
    if(error.code==="READING_TICKET_EXPIRED")throw new ApiError(504,"Đã hết thời gian chờ.");
    throw error;
  }
  return result;
}
module.exports={meteredReading};
