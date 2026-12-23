const test=require("node:test"),assert=require("node:assert/strict");
const ApiError=require("../src/utils/api-error");
const keo=require("../src/services/xin-keo.service");
const xam=require("../src/services/reflection.service");
const kr=require("../src/repositories/xin-keo.repository");
const xr=require("../src/repositories/xin-xam.repository");
const ai=require("../src/services/fortune-interpretation.service");
for(const kind of ["KEO","XAM"]){
 for(const [status,code] of [[503,"READING_BUDGET_DISABLED"],[503,"READING_BUDGET_LIMIT"],[503,"READING_BUDGET_UNAVAILABLE"],[429,"READING_LIMIT"],[409,"IN_PROGRESS"],[409,"ALREADY_SAVED"],[504,"TIMEOUT"],[403,"READING_UNAUTHORIZED"],[502,"INTERNAL"]]){
 test(kind+" preserves "+code,async t=>{
  t.mock.method(kr,"findSession",async()=>({question:"demo",xin_keo_throws:[{id:"t"}]}));
  t.mock.method(xr,"findDraw",async()=>({question:"demo",xin_xam:{}}));
  t.mock.method(ai,kind==="KEO"?"interpretKeo":"interpretFortune",async()=>{
   if(code==="INTERNAL"||code==="READING_UNAUTHORIZED")throw Object.assign(Error("private-db-detail"),{code});
   throw new ApiError(status,"demo",[{code}]);
  });
  await assert.rejects(kind==="KEO"?keo.interpretThrow("u","s","t"):xam.interpretXam("u","d",{topic:"Học tập"}),e=>{
   assert.equal(e.statusCode,status);
   assert(!e.message.includes("private-db-detail"));
   if(!["INTERNAL","READING_UNAUTHORIZED"].includes(code))assert.equal(e.errors[0].code,code);
   return true;
  });
 });
 }
}
