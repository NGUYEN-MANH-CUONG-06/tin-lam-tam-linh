import test from "node:test";
import assert from "node:assert/strict";
import {createMoodTurn} from "../src/lib/moodTurn.ts";
function fixture(){
 const gate=createMoodTurn(), keys=[], results=[], errors=[];
 const run=(fp,task=async()=>1,current=()=>true,timeout=5000)=>
 gate.run(fp,timeout,current,(key,signal)=>{keys.push(key);return task(signal)},v=>results.push(v),e=>errors.push(e));
 return {gate,keys,results,errors,run};
}
const fail=async()=>{throw Error("offline")};
test("context and refresh cannot race",async()=>{
 const {run,keys,gate}=fixture();
 await Promise.all([run("refresh"),run("context")]);
 assert.equal(keys.length,1);assert.equal(gate.busy(),false);
 await run("refresh");assert.notEqual(keys[0],keys[1]);
});
test("same retry reuses key and preserves result on failure",async()=>{
 const {run,keys,results}=fixture();await run("a",fail);await run("a");
 assert.equal(keys[0],keys[1]);assert.deepEqual(results,[1]);
});
test("different inputs use different keys",async()=>{
 const {run,keys}=fixture();await run("a",fail);await run("b");assert.notEqual(keys[0],keys[1]);
});
for(const task of [async()=>1,fail])test("ignore stale "+(task.name||"success"),async()=>{
 const {run,results,errors}=fixture();let active=true;
 const p=run("a",task,()=>active);active=false;await p;
 assert.deepEqual([results,errors],[[],[]]);
});
test("reset cannot unlock next session",async()=>{
 const {run,gate,keys,results}=fixture();const d=Promise.withResolvers();
 const p=run("a",()=>d.promise);gate.reset();
 const next=run("a",()=>d.promise);await p;assert.ok(gate.busy());
 d.resolve(2);await next;assert.deepEqual(results,[2]);assert.notEqual(keys[0],keys[1]);
});
test("deadline releases a hung request",async()=>{
 const {run,gate,keys,errors}=fixture();await run("a",()=>new Promise(()=>{}),()=>true,5);
 assert.equal(errors.length,1);assert.equal(gate.busy(),false);await run("a");assert.equal(keys[0],keys[1]);
});
