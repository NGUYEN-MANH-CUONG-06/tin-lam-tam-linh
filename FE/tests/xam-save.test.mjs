import {test} from "node:test";
import assert from "node:assert/strict";
import {saveDrawOnce,mergeSavedDraw} from "../src/lib/xamSave.ts";
const item={id:"one",drawId:"one"};
function fixture(){
  const locks=new Set(), rows=[];
  let active=true;
  const run=(load=async()=>item,key="a",id="one")=>saveDrawOnce(locks,key,id,()=>active,load,async x=>{rows.push(x)});
  return {run,rows,end:()=>active=false};
}
test("rapid double save sends once",async()=>{
 const f=fixture();assert.deepEqual(await Promise.all([f.run(),f.run()]),[true,false]);assert.equal(f.rows.length,1);
});
test("late response ignored after session ends",async()=>{
 const f=fixture();const p=f.run();f.end();assert.equal(await p,false);assert.equal(f.rows.length,0);
});
test("retry after failure",async()=>{
 const f=fixture();assert.equal(await f.run(async()=>{throw Error()}),false);assert.ok(await f.run());
});
test("independent account locks",async()=>{
 const f=fixture();assert.deepEqual(await Promise.all([f.run(),f.run(undefined,"b")]),[true,true]);
});
for(const bad of [{id:"other",drawId:"one"},{id:"one",drawId:"other"},null])
 test("invalid confirmation "+JSON.stringify(bad),async()=>{
 const f=fixture();assert.equal(await f.run(async()=>bad),false);assert.equal(f.rows.length,0);
});
test("guest receipt uses server ID",async()=>assert.ok(await fixture().run(undefined,"a","guest:one")));
test("preserve current favorite",()=>{const rows=[{...item,starred:true}];assert.equal(mergeSavedDraw(rows,item),rows)});
test("keep newly added entry",()=>assert.deepEqual(mergeSavedDraw([{id:"two"}],item),[item,{id:"two"}]));
