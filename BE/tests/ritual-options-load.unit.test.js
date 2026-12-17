const test=require("node:test");
const assert=require("node:assert/strict");
const repo=require("../src/repositories/content.repository");
const service=require("../src/services/content.service");
test("options keep publication filters and skip relations; public page retains them",async()=>{
 const db={rituals:{findMany:q=>q}};
 const q={region:"NORTH",category:"test",offset:3,limit:100};
 const full=await repo.listRituals(q,db);
 const brief=await repo.listRituals(q,db,true);
 assert.ok(full.include.ritual_steps && full.include.ritual_offerings && full.include.prayers);
 assert.equal(brief.include,undefined);
 const {include,...rest}=full;
 assert.deepEqual(brief,{...rest,include:undefined});
 assert.deepEqual(brief.where,{region:"NORTH",occasion:"test",active:true,verified:true,editorial_status:"PUBLISHED"});
});
test("options retain review, checklist, shape and raw pagination",async t=>{
 const row={title:"QA",region:"NORTH",category:"sample",verified:true,active:true,editorial_status:"PUBLISHED",checklists:[{id:"1",label:"QA"}]};
 t.mock.method(repo,"listRituals",async(q,db,brief)=>{
   assert.equal(brief,true);
   assert.equal(q.offset,4);
   return [{...row,id:"missing"},{...row,id:"blank",checklists:[]},{...row,id:"ok"}];
 });
 t.mock.method(repo,"findPrayerReviewLogs",()=>assert.fail("unexpected prayer query"));
 t.mock.method(repo,"findRitualReviewLogs",async(ids,client,brief)=>{ assert.equal(brief,true); return ["blank","ok"].map(target_id=>({target_id,users:{full_name:"QA"},created_at:new Date(),details:{after:{verified:true},rightsConfirmed:true,usageRights:"confirmed",sourceLocator:"QA"}})); });
 const page=await service.listRitualOptionsPage({limit:1,offset:4});
 assert.deepEqual(page,{items:[{id:"ok",title:"QA",region:"NORTH",category:"sample"}],nextOffset:7});
});

test("option review binds ids and keeps both approval and revocation", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  let calls = 0;
  const client = { $queryRaw: async (parts, targets) => {
    calls++;
    assert.deepEqual(targets.values, [id]);
    assert.match(parts.join("?"), /LEFT JOIN users/);
    return [false,true].map(verified => ({
      target_id:id, created_at:new Date(), full_name:"QA", details:{after:{verified}}
    }));
  }};
  assert.deepEqual(await repo.findRitualReviewLogs([],client,true), []);
  const logs = await repo.findRitualReviewLogs([id],client,true);
  assert.equal(calls,1);
  assert.deepEqual(logs.map(x=>x.details.after.verified),[false,true]);
  assert.equal(logs[0].users.full_name,"QA");
  assert.equal(await repo.findRitualReviewLogs([id],{
    admin_audit_logs:{findMany:()=> "public"}
  }),"public");
});
