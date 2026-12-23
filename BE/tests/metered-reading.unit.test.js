const test=require("node:test"),assert=require("node:assert/strict");
const {meteredReading}=require("../src/services/metered-reading");
const {interpretKeo,interpretFortune}=require("../src/services/fortune-interpretation.service");
function fixture(state="RESERVED"){
 const calls=[],tx={};
 const ledger={
  async reserve(db,input){assert.match(input.key,/^[a-f0-9]{64}$/);calls.push("reserve");return {state}},
  async release(){calls.push("release")},
  async finish(db,t,status,save){calls.push(status);if(status==="SUCCESS")assert.equal(await save(tx),true)}
 };
 const args={userId:"a",kind:"XAM",key:"internal",produce:async()=>{calls.push("AI");return {status:"SUCCESS"}},save:async(r,t)=>{assert.equal(t,tx);calls.push("save");return true}};
 return {calls,ledger,args};
}
for(const state of ["LIMIT","IN_PROGRESS","ALREADY_SAVED"])test(state+" skips AI",async()=>{
 const f=fixture(state);await assert.rejects(meteredReading(f.args,f.ledger),{statusCode:state==="LIMIT"?429:409});assert.deepEqual(f.calls,["reserve"]);
});
test("save uses settlement transaction",async()=>{
 const f=fixture();await meteredReading(f.args,f.ledger);assert.deepEqual(f.calls,["reserve","AI","SUCCESS","save"]);
});
test("provider failure releases",async()=>{
 const f=fixture();f.args.produce=async()=>{throw Error("offline")};await assert.rejects(meteredReading(f.args,f.ledger),/offline/);assert.deepEqual(f.calls,["reserve","release"]);
});
test("insufficient evidence skips save",async()=>{
 const f=fixture();f.args.produce=async()=>({status:"INSUFFICIENT_EVIDENCE"});await meteredReading(f.args,f.ledger);assert.deepEqual(f.calls,["reserve","INSUFFICIENT_EVIDENCE"]);
});
test("keo cache before quota",async()=>{
 const cached={status:"SUCCESS"};
 assert.equal(await interpretKeo({userId:"a",requestId:"b",question:"?",outcome:"YES",leftSide:"am",rightSide:"duong",cacheValue:async()=>cached,db:{},generate:()=>assert.fail()}),cached);
});
for(const [kind,fn,fields] of [["KEO",interpretKeo,{requestId:"b",outcome:"YES",leftSide:"am",rightSide:"duong"}],["XAM",interpretFortune,{drawId:"c",topic:"Học tập",fortune:{id:"x",verified:true,source:"https://example.org",poem:"Bài thơ"}}]]){
 test(kind+" routes miss through quota before provider",async()=>{
  let calls=0;
  await assert.rejects(fn({...fields,userId:"00000000-0000-4000-8000-000000000001",question:"?",cacheValue:async()=>null,db:{$transaction:async()=>{calls++;throw Error("ledger offline")}},generate:()=>assert.fail()}),/ledger offline/);
  assert.equal(calls,1);
 });
}
test("original Groq response reused before quota",async()=>{
 const data=require("../data/xin-xam/tltl-original-100-v1.json");
 const row=data.records[0];
 const fortune={id:"original-card-1",stick_number:row.id,poem:row.poem,verified:true,
  xam_type:data.systemId+":"+data.datasetVersion,name:row.title,meaning:row.centralMeaning,
  editorial_metadata:{...row,systemId:data.systemId,datasetVersion:data.datasetVersion,reviewStatus:"APPROVED",humanApproved:true}};
 let cached,calls=0;
 const args={userId:"demo-cache",drawId:"draw",fortune,topic:"Học tập",question:"Nên ôn tập thế nào?",
  cacheValue:async()=>cached,saveValue:async v=>{cached=JSON.parse(v)},
  generate:async()=>{calls++;return {status:"SUCCESS",provider:"groq",model:"demo",
   summary:"Một bước nhỏ để nhìn lại.",traditionalMeaning:"Thử nghiệm trong giới hạn vừa sức.",
   symbolicAnalysis:"Hình ảnh trong thơ gợi mở.",contextualInterpretation:"So sánh hai phương pháp học.",
   practicalAdvice:["Ghi lại số lỗi đã sửa."],cautions:[],sourceRefs:["fortune:original-card-1"]}}};
 const first=await interpretFortune(args);
 assert.deepEqual(await interpretFortune({...args,db:{}}),first);
 assert.equal(calls,1);
});

for(const kind of ["KEO","XAM"])for(const reason of ["LIMIT","DISABLED","UNAVAILABLE"]){
 const code="READING_BUDGET_"+reason;
 test(kind+" releases pending ticket on "+code,async()=>{
  const f=fixture();
  f.args.kind=kind;
  f.args.produce=async()=>{throw Object.assign(Error("private"),{code})};
  await assert.rejects(meteredReading(f.args,f.ledger),e=>{
    assert.equal(e.statusCode,503);
    assert.equal(e.errors[0].code,code);
    assert(!e.message.includes("private"));
    return true;
  });
  assert.deepEqual(f.calls,["reserve","release"]);
 });
}
